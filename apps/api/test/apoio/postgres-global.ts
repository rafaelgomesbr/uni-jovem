import { rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import EmbeddedPostgres from 'embedded-postgres'
import type { TestProject } from 'vitest/node'
import { migrar } from '../../src/banco/migrar.ts'

/**
 * Sobe UM Postgres 17 real para a execução inteira dos testes de banco, cria
 * os três papéis (mesmos nomes e atributos de infra/banco/papeis.sql) e um
 * banco-modelo já migrado. Cada arquivo de teste clona o modelo (`novoBanco`).
 * Senhas aqui são só de teste, num cluster efêmero que só escuta em localhost.
 */

export const SENHAS_TESTE = {
  su: 'su-teste',
  dono: 'dono-teste',
  api: 'api-teste',
  auth: 'auth-teste',
}

declare module 'vitest' {
  export interface ProvidedContext {
    pgPorta: number
  }
}

/**
 * Sobe o cluster com até 3 tentativas, cada uma com porta e pasta novas. No Windows, a porta
 * sorteada às vezes cai numa faixa reservada pelo sistema (Hyper-V, WSL): o Postgres registra
 * "could not bind IPv4 address 127.0.0.1: Permission denied" e o `start` falha sem mensagem
 * ("Unknown Error: undefined"), o que derrubava a execução inteira como "No test files found"
 * (29/11/2026). Outra porta resolve.
 */
/**
 * Uma porta que este processo consegue abrir em 127.0.0.1 AGORA. No Windows, faixas inteiras de
 * 55000 a 59000 ficam reservadas (Hyper-V, WSL; `netsh int ipv4 show excludedportrange`) e o
 * sorteio caía nelas uma vez em cinco; testar antes evita gastar a tentativa do Postgres.
 */
async function portaLivre(): Promise<number> {
  for (let i = 0; i < 50; i++) {
    const porta = 55000 + Math.floor(Math.random() * 4000)
    const ok = await new Promise<boolean>((resolver) => {
      const s = createServer()
      s.once('error', () => resolver(false))
      s.listen(porta, '127.0.0.1', () => s.close(() => resolver(true)))
    })
    if (ok) return porta
  }
  throw new Error('nenhuma porta livre entre 55000 e 59000')
}

/**
 * `stop()` de um cluster que não chegou a subir pode esperar para sempre o fim de um processo que
 * já morreu (30/11/2026: a suíte ficou 57 minutos parada, sem nenhuma conexão no banco). Depois
 * de uma falha, a parada tem prazo.
 */
async function pararComPrazo(servidor: EmbeddedPostgres, ms = 15_000): Promise<void> {
  let relogio: ReturnType<typeof setTimeout> | undefined
  await Promise.race([
    servidor.stop().catch(() => undefined),
    new Promise<void>((resolver) => {
      relogio = setTimeout(resolver, ms)
    }),
  ])
  clearTimeout(relogio)
}

async function subirCluster(): Promise<{
  servidor: EmbeddedPostgres
  porta: number
  pasta: string
}> {
  let ultimo: unknown
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    const porta = await portaLivre()
    const pasta = join(tmpdir(), `uj-pg-${process.pid}-${porta}`)
    const log: string[] = []
    const servidor = new EmbeddedPostgres({
      databaseDir: pasta,
      user: 'postgres',
      password: SENHAS_TESTE.su,
      port: porta,
      // A pasta é apagada por nós no fim (com novas tentativas: no Windows o
      // arquivo pode continuar travado alguns instantes depois do stop).
      persistent: true,
      onLog: (m) => void log.push(String(m)),
      onError: (m) => void log.push(String(m)),
      // Vários arquivos de teste em paralelo, cada um com seus pools: o padrão
      // de 100 conexões esgotava e o pool esperava para sempre.
      postgresFlags: ['-c', 'max_connections=400'],
    })
    try {
      await servidor.initialise()
      await servidor.start()
      return { servidor, porta, pasta }
    } catch (e) {
      ultimo = e
      console.warn(
        `Postgres de teste não subiu (tentativa ${tentativa} de 3): ${String(e)}\n${log.slice(-15).join('\n')}`,
      )
      await pararComPrazo(servidor)
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }).catch(
        () => undefined,
      )
    }
  }
  throw ultimo
}

export default async function setup(projeto: TestProject) {
  const { servidor, porta, pasta } = await subirCluster()

  const su = servidor.getPgClient()
  await su.connect()
  for (const [papel, senha] of [
    ['uj_dono', SENHAS_TESTE.dono],
    ['uj_api', SENHAS_TESTE.api],
    ['uj_auth', SENHAS_TESTE.auth],
  ] as const) {
    await su.query(
      `create role ${papel} login password '${senha}' nosuperuser nocreatedb nocreaterole nobypassrls`,
    )
  }
  // Mesmos limites de infra/banco/papeis.sql.
  for (const papel of ['uj_api', 'uj_auth']) {
    await su.query(`alter role ${papel} set statement_timeout = '15s'`)
    await su.query(`alter role ${papel} set idle_in_transaction_session_timeout = '30s'`)
    await su.query(`alter role ${papel} set lock_timeout = '5s'`)
  }
  await su.query('create database uj_modelo owner uj_dono')
  await su.end()

  await migrar(`postgres://uj_dono:${SENHAS_TESTE.dono}@localhost:${porta}/uj_modelo`)

  projeto.provide('pgPorta', porta)

  return async () => {
    await servidor.stop()
    await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }).catch(
      () => undefined,
    )
  }
}
