import pg from 'pg'
import { carregarConfig, ConfigInvalida, type Config } from './config.ts'
import { criarCorreio } from './correio/do-ambiente.ts'
import { criarServidor } from './servidor.ts'
import { conferirPaginasPublicas } from './publico/documentos.ts'
import { criarTransporteDePush } from './notificacoes/configurar.ts'
import { aoNotificar } from './notificacoes/ganchos.ts'
import { RelogioDaVez } from './notificacoes/relogioDaVez.ts'
import { TrabalhadorDePush } from './notificacoes/trabalhador.ts'

let config: Config
try {
  config = carregarConfig(process.env)
} catch (erro) {
  if (erro instanceof ConfigInvalida) {
    console.error(erro.message)
    process.exit(1)
  }
  throw erro
}

const api = new pg.Pool({
  connectionString: config.DATABASE_URL_API,
  max: 10,
  connectionTimeoutMillis: 5_000,
})
const auth = new pg.Pool({
  connectionString: config.DATABASE_URL_AUTH,
  max: 5,
  connectionTimeoutMillis: 5_000,
})
const app = criarServidor(config, { api, auth, correio: criarCorreio(config) })

// Fila de push no próprio processo (papel uj_auth, só pelas funções push_*).
const transporte = await criarTransporteDePush(config)
const trabalhador = transporte
  ? new TrabalhadorDePush(auth, transporte, {
      aoRegistrar: (evento, detalhes) => app.log.warn(detalhes, evento),
    })
  : null
aoNotificar('aviso_publicado', () => trabalhador?.acordar())
// Aviso da vez no ao vivo (D131): roda mesmo sem push, porque o aviso também vai para a caixa.
const relogioDaVez = new RelogioDaVez(auth, () => trabalhador?.acordar(), {
  aoRegistrar: (evento, detalhes) => app.log.warn(detalhes, evento),
})

const encerrar = async () => {
  await app.close()
  await app.emAndamento()
  await relogioDaVez.parar()
  await trabalhador?.parar()
  await Promise.all([api.end(), auth.end()])
  process.exit(0)
}
process.once('SIGTERM', () => void encerrar())
process.once('SIGINT', () => void encerrar())

// Páginas legais e de suporte com [PREENCHER]: em produção a API não sobe;
// nos outros ambientes, fica o aviso no log da partida.
try {
  const aviso = await conferirPaginasPublicas(app, config.UJ_AMBIENTE)
  if (aviso) app.log.warn(aviso)
} catch (erro) {
  console.error((erro as Error).message)
  await Promise.all([api.end(), auth.end()])
  process.exit(1)
}

await app.listen({ port: config.PORTA, host: config.HOST })
trabalhador?.iniciar()
relogioDaVez.iniciar()
