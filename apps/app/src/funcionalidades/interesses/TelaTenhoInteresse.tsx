import {
  AREAS_DE_INTERESSE,
  areasEmOrdem,
  GRUPOS_DE_INTERESSE,
  LIMITE_DO_RECADO_DE_INTERESSE,
  type GrupoDeInteresse,
} from '@uj/dominio'
import { ESPACO, RAIO } from '@uj/tokens'
import { useState } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { mensagemDoErro } from '@/servicos/erros'
import { Aviso } from '@/ui/Aviso'
import { BarraDeAcao } from '@/ui/BarraDeAcao'
import { Botao } from '@/ui/Botao'
import { CaixaDeMarcar } from '@/ui/CaixaDeMarcar'
import { Campo } from '@/ui/Campo'
import { Cartao } from '@/ui/Cartao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Esqueleto, LinhaDeEsqueleto } from '@/ui/Esqueleto'
import { AvisoDeFalha } from '@/ui/Falha'
import { Icone, type NomeDoIcone } from '@/ui/Icone'
import { useConfirmarDescarte, useTravaDeEnvio, voltarOu } from '@/ui/navegacao'
import { Sol } from '@/ui/Sol'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'
import { mostrarToast } from '@/ui/Toast'

import { SemComunidade } from '../navegacao/SemComunidade'
import { useMeusInteresses, useSalvarInteresses, type MeusInteresses } from './consultas'

/** O ícone de cada grupo de áreas: forma ao lado do nome, nunca o único sinal. */
export const ICONE_DO_GRUPO: Record<GrupoDeInteresse, NomeDoIcone> = {
  criancas: 'criancas',
  jovens: 'jovens',
  culto: 'musica',
  ensino: 'ensino',
  cuidado: 'coracao',
  bastidores: 'bastidores',
}

/** "1 área marcada", "3 áreas marcadas". */
export function textoDasMarcadas(n: number): string {
  if (n === 0) return 'Nenhuma área marcada ainda'
  return n === 1 ? '1 área marcada' : `${n} áreas marcadas`
}

/**
 * Rota `/tenho-interesse` (D85): a pessoa marca as áreas da igreja em que gostaria de servir,
 * em grupos (Crianças, Jovens, Louvor e culto, Ensino, Cuidado, Bastidores), e pode deixar um
 * recado. A liderança vê em "Quem quer ajudar". Muda quando quiser; nada marcado tira a pessoa
 * da lista.
 */
export function TelaTenhoInteresse() {
  const { comunidadeAtiva } = useSessao()
  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo="Tenho interesse">
        <SemComunidade oQue="o Tenho interesse" />
      </Tela>
    )
  }
  return <Carregar comunidadeId={comunidadeAtiva.id} nomeDaComunidade={comunidadeAtiva.nome} />
}

function Carregar({
  comunidadeId,
  nomeDaComunidade,
}: {
  comunidadeId: string
  nomeDaComunidade: string
}) {
  const meus = useMeusInteresses(comunidadeId)
  if (meus.isPending) {
    return (
      <Tela pilha titulo="Tenho interesse">
        <Esqueleto rotulo="Carregando as áreas">
          <View style={{ gap: ESPACO.e16 }}>
            <LinhaDeEsqueleto altura={88} />
            <LinhaDeEsqueleto altura={88} />
            <LinhaDeEsqueleto altura={88} />
          </View>
        </Esqueleto>
      </Tela>
    )
  }
  if (!meus.data) {
    return (
      <Tela pilha titulo="Tenho interesse">
        <AvisoDeFalha
          erro={meus.error}
          titulo="Não deu para abrir as áreas."
          mensagem="Confira a internet e tente de novo."
          aoTentarDeNovo={() => void meus.refetch()}
        />
      </Tela>
    )
  }
  return (
    <Formulario
      comunidadeId={comunidadeId}
      nomeDaComunidade={nomeDaComunidade}
      inicial={meus.data}
    />
  )
}

function Formulario({
  comunidadeId,
  nomeDaComunidade,
  inicial,
}: {
  comunidadeId: string
  nomeDaComunidade: string
  inicial: MeusInteresses
}) {
  const [marcadas, setMarcadas] = useState<ReadonlySet<string>>(() => new Set(inicial.areas))
  const [recado, setRecado] = useState(inicial.observacao ?? '')
  const salvar = useSalvarInteresses(comunidadeId)
  const trava = useTravaDeEnvio()
  const areas = areasEmOrdem([...marcadas])
  const mudou =
    areas.join(',') !== areasEmOrdem(inicial.areas).join(',') ||
    recado.trim() !== (inicial.observacao ?? '')
  const liberar = useConfirmarDescarte(mudou)
  const { cores } = useTema()

  function alternar(id: string, marcada: boolean) {
    setMarcadas((atual) => {
      const nova = new Set(atual)
      if (marcada) nova.add(id)
      else nova.delete(id)
      return nova
    })
  }

  function enviar() {
    if (!trava.pegar()) return
    salvar.mutate(
      { areas, observacao: recado.trim() || null },
      {
        onSuccess: () => {
          mostrarToast({
            texto:
              areas.length > 0
                ? 'Pronto! A liderança já sabe onde você quer ajudar.'
                : 'Seus interesses foram apagados.',
          })
          liberar()
          voltarOu('/comunidade')
        },
        onError: trava.soltar,
      },
    )
  }

  return (
    <Tela
      pilha
      titulo="Tenho interesse"
      barraDeAcao={
        <BarraDeAcao>
          <Botao
            titulo="Salvar meus interesses"
            icone="check"
            tamanho="grande"
            carregando={salvar.isPending}
            desabilitado={!mudou}
            motivo="Marque ou desmarque uma área para salvar."
            aoPressionar={enviar}
          />
        </BarraDeAcao>
      }
    >
      <CartaoDeVidro>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e16 }}>
          <Sol pose="nascendo" lado={64} />
          <View style={{ flex: 1, minWidth: 0, gap: ESPACO.e4 }}>
            <Texto variante="tituloCartao" accessibilityRole="header">
              Onde você quer servir?
            </Texto>
            <Texto variante="corpo" cor="textoSuave">
              Marque as áreas em que você gostaria de ajudar em {nomeDaComunidade}. A liderança vê e
              pode chamar você. Dá para mudar quando quiser.
            </Texto>
          </View>
        </View>
        <ContagemDeMarcadas n={areas.length} />
      </CartaoDeVidro>

      {GRUPOS_DE_INTERESSE.map((grupo) => (
        <View key={grupo.id} style={{ gap: ESPACO.e8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e8 }}>
            <Icone nome={ICONE_DO_GRUPO[grupo.id]} cor={cores.destaque} tamanho={22} />
            <Texto variante="secao" accessibilityRole="header">
              {grupo.nome}
            </Texto>
          </View>
          <Cartao>
            <View style={{ gap: ESPACO.e16 }}>
              {AREAS_DE_INTERESSE.filter((a) => a.grupo === grupo.id).map((a) => (
                <CaixaDeMarcar
                  key={a.id}
                  rotulo={a.nome}
                  descricao={a.descricao}
                  marcada={marcadas.has(a.id)}
                  aoMudar={(m) => alternar(a.id, m)}
                />
              ))}
            </View>
          </Cartao>
        </View>
      ))}

      <CartaoDeVidro sobrancelha="Mais alguma coisa?" opaco>
        <Campo
          rotulo="Outra área ou um recado"
          opcional
          value={recado}
          onChangeText={setRecado}
          multiline
          maxLength={LIMITE_DO_RECADO_DE_INTERESSE}
          mostrarContador
          ajuda="Por exemplo: toco flauta, posso ajudar aos domingos."
        />
      </CartaoDeVidro>

      {salvar.error ? (
        <Aviso tipo="erro" titulo="Não deu para salvar" anunciar>
          {mensagemDoErro(salvar.error)}
        </Aviso>
      ) : null}
    </Tela>
  )
}

/** A contagem em pílula, com o check quando há alguma: forma e texto, não só cor. */
function ContagemDeMarcadas({ n }: { n: number }) {
  const { cores } = useTema()
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: ESPACO.e8,
        paddingHorizontal: ESPACO.e12,
        paddingVertical: ESPACO.e8,
        borderRadius: RAIO.pilula,
        backgroundColor: n > 0 ? cores.botaoTonal : cores.superficieElevada,
      }}
    >
      {n > 0 ? <Icone nome="check" cor={cores.destaque} tamanho={16} peso="forte" /> : null}
      <Texto variante="apoio" peso="medio">
        {textoDasMarcadas(n)}
      </Texto>
    </View>
  )
}
