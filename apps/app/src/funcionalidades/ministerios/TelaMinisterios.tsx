import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import type { ResumoDoMinisterio } from '@/servicos/contratoDosMinisterios'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { Esqueleto, LinhaDeEsqueleto } from '@/ui/Esqueleto'
import { AvisoDeFalha } from '@/ui/Falha'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'

import { usePode } from '../comunidade/permissoes'
import { SemComunidade } from '../navegacao/SemComunidade'
import { useMinisterios } from './consultas'
import { seloDaMinhaFuncao, textoDasPessoas, textoDosLideres } from './textos'

const TITULO = 'Ministérios'

/**
 * Rota `/ministerios` (ADR 0010): os ministérios da igreja (Música, Recepção, Desbravadores), cada
 * um com quem lidera, quantas pessoas e o selo "Você lidera" ou "Você participa". Todo membro vê;
 * a organização cria. Vazio: quem organiza ganha "Criar o primeiro ministério"; o membro, quem cria
 * e o caminho de volta ao Início.
 */
export function TelaMinisterios() {
  const { comunidadeAtiva } = useSessao()
  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo={TITULO}>
        <SemComunidade oQue="os ministérios" />
      </Tela>
    )
  }
  return <ListaDosMinisterios comunidadeId={comunidadeAtiva.id} />
}

function ListaDosMinisterios({ comunidadeId }: { comunidadeId: string }) {
  const pode = usePode()
  const cria = pode('ministerio', 'gerenciar')
  const lista = useMinisterios(comunidadeId)
  const [verArquivados, setVerArquivados] = useState(false)
  const arquivados = useMinisterios(comunidadeId, {
    arquivados: true,
    ativo: cria && verArquivados,
  })

  if (lista.isPending) {
    return (
      <Tela pilha titulo={TITULO}>
        <Esqueleto rotulo="Carregando os ministérios">
          <View style={{ gap: ESPACO.e12 }}>
            <LinhaDeEsqueleto altura={72} />
            <LinhaDeEsqueleto altura={72} />
            <LinhaDeEsqueleto altura={72} />
          </View>
        </Esqueleto>
      </Tela>
    )
  }
  if (!lista.data) {
    return (
      <Tela pilha titulo={TITULO}>
        <AvisoDeFalha
          erro={lista.error}
          titulo="Não deu para abrir os ministérios."
          mensagem="Confira a internet e tente de novo."
          aoTentarDeNovo={() => void lista.refetch()}
        />
      </Tela>
    )
  }

  const ministerios = lista.data.ministerios
  const novo = () => router.push('/ministerios/novo')

  return (
    <Tela pilha titulo={TITULO}>
      {ministerios.length === 0 ? (
        cria ? (
          <EstadoVazio
            icone="comunidade"
            titulo="Nenhum ministério ainda."
            descricao="Ministérios são os grupos da igreja, como Música, Recepção e Desbravadores. Cada um tem líderes, que organizam os encontros dele."
            acao={{ titulo: 'Criar o primeiro ministério', icone: 'adicionar', aoPressionar: novo }}
          />
        ) : (
          <EstadoVazio
            icone="comunidade"
            titulo="Nenhum ministério ainda."
            descricao="Quem cria os ministérios, como Música e Recepção, é a organização da igreja (organizadores e administradores). Quando ela criar, eles aparecem aqui."
            acao={{ titulo: 'Voltar ao início', aoPressionar: () => router.replace('/') }}
          />
        )
      ) : (
        <>
          <Texto variante="corpo" cor="textoSuave">
            Os grupos da igreja. Toque num ministério para ver quem participa, os próximos encontros
            e, se quiser, pedir para participar.
          </Texto>
          <Cartao lista>
            <Lista>
              {ministerios.map((m) => (
                <LinhaDoMinisterio key={m.id} ministerio={m} />
              ))}
            </Lista>
          </Cartao>
          {cria ? (
            <Botao
              titulo="Novo ministério"
              icone="adicionar"
              variante="secundario"
              aoPressionar={novo}
            />
          ) : null}
        </>
      )}

      {cria ? (
        <View style={{ gap: ESPACO.e12 }}>
          <Botao
            titulo={verArquivados ? 'Esconder os arquivados' : 'Ver os arquivados'}
            icone="documento"
            variante="terciario"
            alinhado
            expandido={verArquivados}
            aoPressionar={() => setVerArquivados((v) => !v)}
          />
          {verArquivados ? (
            arquivados.isPending ? (
              <Esqueleto rotulo="Carregando os arquivados">
                <LinhaDeEsqueleto altura={64} />
              </Esqueleto>
            ) : !arquivados.data ? (
              <AvisoDeFalha
                erro={arquivados.error}
                titulo="Não deu para abrir os arquivados."
                aoTentarDeNovo={() => void arquivados.refetch()}
              />
            ) : arquivados.data.ministerios.length === 0 ? (
              <Texto variante="corpo" cor="textoSuave">
                Nenhum ministério arquivado.
              </Texto>
            ) : (
              <Cartao lista>
                <Lista>
                  {arquivados.data.ministerios.map((m) => (
                    <LinhaDoMinisterio key={m.id} ministerio={m} />
                  ))}
                </Lista>
              </Cartao>
            )
          ) : null}
        </View>
      ) : null}
    </Tela>
  )
}

function LinhaDoMinisterio({ ministerio: m }: { ministerio: ResumoDoMinisterio }) {
  const selo = seloDaMinhaFuncao(m.minhaFuncao)
  const descricao = `${textoDosLideres(m.lideres)}. ${textoDasPessoas(m.pessoas)}.`
  return (
    <LinhaDeLista
      icone="comunidade"
      titulo={m.nome}
      descricao={descricao}
      linhasDaDescricao={3}
      {...(selo || m.arquivado
        ? {
            extra: m.arquivado ? (
              <Chip texto="Arquivado" tom="neutro" icone="documento" />
            ) : selo ? (
              <Chip texto={selo.texto} tom={selo.tom} icone={selo.icone} />
            ) : undefined,
          }
        : {})}
      rotuloAcessivel={[m.nome, m.arquivado ? 'Arquivado' : selo?.texto, descricao]
        .filter(Boolean)
        .join('. ')}
      dica={
        m.minhaFuncao === null && !m.arquivado
          ? 'Abre o ministério. Lá dá para pedir para participar.'
          : 'Abre o ministério'
      }
      aoPressionar={() =>
        router.push({ pathname: '/ministerios/[ministerioId]', params: { ministerioId: m.id } })
      }
    />
  )
}
