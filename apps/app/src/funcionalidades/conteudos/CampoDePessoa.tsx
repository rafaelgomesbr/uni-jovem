import { FUNCOES_DA_BANDA } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { useId } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { BlocoDoCampo, Campo } from '@/ui/Campo'
import { ListaDeOpcoes } from '@/ui/ListaDeOpcoes'
import { PilulasDeFiltro } from '@/ui/PilulasDeFiltro'

import { usePessoasAtivas } from '../comunidade/consultas'
import { SeletorDePessoa } from '../comunidade/SeletorDePessoa'
import {
  CAMPO_DE_QUEM,
  CAMPO_DO_OUTRO_INSTRUMENTO,
  CAMPO_DO_VINCULO,
  escreverPilulas,
  INSTRUMENTO_OUTRO,
  lerPilulas,
  quemE,
  type DefinicaoDeCampo,
  type DefinicaoDoTipo,
  type QuemE,
} from './tipos'

type Valores = Record<string, string>

interface PropsDoCampo {
  def: DefinicaoDoTipo
  campo: DefinicaoDeCampo
  valores: Valores
  aoMudar: (v: Valores) => void
  erros: Record<string, string>
}

/**
 * Quem é o músico ou o palestrante (D100). Primeiro a escolha, em palavras: "Alguém da
 * comunidade" (escolhe na lista; o nome acompanha o perfil da pessoa, e a lista e o detalhe mostram
 * o nome atual) ou "Pessoa de fora" (escreve o nome). Uma decisão por vez: o
 * campo que vem depois depende da escolha.
 */
export function CampoDePessoa({ def, campo, valores, aoMudar, erros }: PropsDoCampo) {
  const { comunidadeAtiva } = useSessao()
  const quem = quemE(valores)
  const deFora = def.pessoa?.deFora ?? 'Pessoa de fora'
  return (
    <View style={{ gap: ESPACO.e12 }}>
      <ListaDeOpcoes<QuemE>
        rotulo={`Quem é ${def.artigo} ${def.singular}?`}
        valor={quem}
        aoMudar={(v) => aoMudar({ ...valores, [CAMPO_DE_QUEM]: v })}
        opcoes={[
          {
            valor: 'comunidade',
            rotulo: 'Alguém da comunidade',
            descricao: 'Escolha na lista de pessoas.',
          },
          { valor: 'fora', rotulo: deFora, descricao: 'Escreva o nome.' },
        ]}
      />
      {quem === 'comunidade' && comunidadeAtiva ? (
        <PessoaDaComunidade
          comunidadeId={comunidadeAtiva.id}
          rotulo={`Escolha ${def.artigo} ${def.singular}`}
          vinculoId={valores[CAMPO_DO_VINCULO] || null}
          erro={erros[campo.campo] ?? null}
          aoEscolher={(vinculoId, nome) =>
            aoMudar({ ...valores, [CAMPO_DO_VINCULO]: vinculoId, [campo.campo]: nome })
          }
        />
      ) : (
        <Campo
          rotulo={campo.rotulo}
          value={valores[campo.campo] ?? ''}
          onChangeText={(t) => aoMudar({ ...valores, [campo.campo]: t })}
          erro={erros[campo.campo] ?? null}
          autoCapitalize="words"
          maxLength={campo.max}
        />
      )}
    </View>
  )
}

function PessoaDaComunidade({
  comunidadeId,
  rotulo,
  vinculoId,
  erro,
  aoEscolher,
}: {
  comunidadeId: string
  rotulo: string
  vinculoId: string | null
  erro: string | null
  aoEscolher: (vinculoId: string, nome: string) => void
}) {
  const { pessoas } = usePessoasAtivas(comunidadeId)
  const id = useId()
  return (
    // O rótulo visível é o da própria lista de pessoas; o bloco só põe o erro embaixo dela.
    <BlocoDoCampo
      rotulo={rotulo}
      rotuloOculto
      idDoRotulo={`${id}-rotulo`}
      idDaAjuda={`${id}-ajuda`}
      idDoErro={`${id}-erro`}
      erro={erro}
    >
      <SeletorDePessoa
        comunidadeId={comunidadeId}
        rotulo={rotulo}
        valor={vinculoId}
        aoMudar={(escolhido) => {
          const p = escolhido ? pessoas.find((x) => x.vinculoId === escolhido) : undefined
          if (p) aoEscolher(p.vinculoId, p.nome)
        }}
      />
    </BlocoDoCampo>
  )
}

/**
 * Instrumentos em pílulas, várias ao mesmo tempo, da lista da banda (`FUNCOES_DA_BANDA`). "Outro"
 * abre um campo de texto (separado por vírgula). Tudo continua gravado como a lista de textos de
 * sempre (`instrumentos text[]`).
 */
export function CampoDeInstrumentos({ campo, valores, aoMudar, erros }: PropsDoCampo) {
  const marcadas = lerPilulas(valores[campo.campo])
  const id = useId()
  return (
    <View style={{ gap: ESPACO.e12 }}>
      <BlocoDoCampo
        rotulo={campo.rotulo}
        opcional
        idDoRotulo={`${id}-rotulo`}
        idDaAjuda={`${id}-ajuda`}
        idDoErro={`${id}-erro`}
        ajuda={campo.ajuda}
      >
        <PilulasDeFiltro
          rotulo={campo.rotulo}
          multipla
          sangrar={false}
          quebrar
          pilulas={FUNCOES_DA_BANDA.map((f) => ({ valor: f, rotulo: f }))}
          selecionadas={marcadas}
          aoMudar={(novas) => aoMudar({ ...valores, [campo.campo]: escreverPilulas(novas) })}
        />
      </BlocoDoCampo>
      {marcadas.includes(INSTRUMENTO_OUTRO) ? (
        <Campo
          rotulo="Qual instrumento?"
          ajuda="Se forem vários, separe por vírgula."
          value={valores[CAMPO_DO_OUTRO_INSTRUMENTO] ?? ''}
          onChangeText={(t) => aoMudar({ ...valores, [CAMPO_DO_OUTRO_INSTRUMENTO]: t })}
          erro={erros[CAMPO_DO_OUTRO_INSTRUMENTO] ?? null}
          maxLength={400}
        />
      ) : null}
    </View>
  )
}
