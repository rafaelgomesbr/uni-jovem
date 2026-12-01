import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useState } from 'react'

import { useIdioma, type Traduzir } from '@/i18n'
import type { ComunidadeEncontrada } from '@/servicos/contrato'
import { Botao } from '@/ui/Botao'
import { Campo, CampoDeBusca } from '@/ui/Campo'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { ErroDaTela } from '@/ui/Falha'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'

import { logoDaEncontrada, MINIMO_DA_BUSCA, useBuscaDeComunidades } from './consultas'
import { VazioComSol } from './VazioComSol'

/** Selo "Verificada": ícone e texto, nunca só a cor. */
export function SeloVerificada() {
  const { t } = useIdioma()
  return <Chip texto={t('Verificada')} tom="sucesso" icone="confirmado" />
}

/**
 * "Procurar minha comunidade" (ADR 0007): nome (mínimo de 3 letras) e cidade
 * opcional; a busca roda quando a pessoa toca em "Procurar" ou no teclado.
 * Só aparecem comunidades que escolheram aparecer na busca. Resultado: logo,
 * nome, cidade e o selo "Verificada"; tocar abre a comunidade.
 */
export function TelaProcurarComunidade() {
  const { t } = useIdioma()
  const [nome, setNome] = useState('')
  const [cidade, setCidade] = useState('')
  const [pedida, setPedida] = useState<{ q: string; cidade: string } | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const busca = useBuscaDeComunidades(pedida?.q ?? '', pedida?.cidade ?? '')

  function procurar() {
    const q = nome.trim()
    if (q.length < MINIMO_DA_BUSCA) {
      setErro(t('Digite pelo menos {{n}} letras do nome.', { n: MINIMO_DA_BUSCA }))
      return
    }
    setErro(null)
    setPedida({ q, cidade: cidade.trim() })
  }

  return (
    <Tela
      pilha
      titulo={t('Procurar comunidade')}
      descricao={t(
        'Busque pelo nome da igreja ou do grupo. A cidade ajuda quando há nomes parecidos.',
      )}
    >
      <CartaoDeVidro opaco intervalo={ESPACO.e16}>
        <CampoDeBusca
          rotulo={t('Nome da comunidade')}
          rotuloVisivel
          valor={nome}
          aoMudar={(v) => {
            setNome(v)
            if (erro) setErro(null)
          }}
          erro={erro}
          autoCapitalize="words"
          onSubmitEditing={procurar}
        />
        <Campo
          rotulo={t('Cidade')}
          opcional
          exemplo="Campinas"
          value={cidade}
          onChangeText={setCidade}
          autoCapitalize="words"
          returnKeyType="search"
          onSubmitEditing={procurar}
        />
        <Botao
          titulo={t('Procurar')}
          icone="buscar"
          larguraTotal
          carregando={busca.isFetching}
          aoPressionar={procurar}
        />
      </CartaoDeVidro>
      <Resultados
        pedida={pedida !== null}
        busca={busca}
        aoTentarDeNovo={() => void busca.refetch()}
      />
    </Tela>
  )
}

function Resultados({
  pedida,
  busca,
  aoTentarDeNovo,
}: {
  pedida: boolean
  busca: ReturnType<typeof useBuscaDeComunidades>
  aoTentarDeNovo: () => void
}) {
  const { t } = useIdioma()
  if (!pedida) {
    return (
      <Texto variante="corpo" cor="textoSuave">
        {t(
          'Só aparecem as comunidades que escolheram aparecer na busca. Se a sua não aparecer, peça o código para alguém da liderança.',
        )}
      </Texto>
    )
  }
  if (busca.isPending) {
    return (
      <Esqueleto rotulo={t('Procurando comunidades')}>
        <CartaoDeEsqueleto />
      </Esqueleto>
    )
  }
  if (busca.error) {
    return (
      <ErroDaTela
        erro={busca.error}
        titulo={t('A busca não funcionou')}
        aoTentarDeNovo={aoTentarDeNovo}
      />
    )
  }
  if (busca.data.length === 0) {
    return (
      <VazioComSol
        anunciar
        titulo={t('Nenhuma comunidade com esse nome')}
        descricao={t(
          'Confira a grafia ou tire a cidade. Algumas comunidades preferem não aparecer na busca: peça o código para a liderança.',
        )}
        acao={{
          titulo: t('Tenho um código'),
          variante: 'secundario',
          aoPressionar: () => router.replace('/tenho-um-codigo'),
        }}
      />
    )
  }
  return (
    <CartaoDeVidro
      sobrancelha={t('1 encontrada', { n: busca.data.length, plural: '{{n}} encontradas' })}
      lista
    >
      <Lista>{busca.data.map((c) => linha(c, t))}</Lista>
    </CartaoDeVidro>
  )
}

function linha(c: ComunidadeEncontrada, t: Traduzir) {
  const logo = logoDaEncontrada(c)
  return (
    <LinhaDeLista
      key={c.idPublico}
      avatar={{ nome: c.nome, cor: c.cor, dados: { foto: logo } }}
      titulo={c.nome}
      {...(c.cidade ? { descricao: c.cidade } : {})}
      {...(c.verificada ? { extra: <SeloVerificada /> } : {})}
      rotuloAcessivel={
        c.verificada
          ? t('{{nome}}, verificada. Abrir', { nome: c.cidade ? `${c.nome}, ${c.cidade}` : c.nome })
          : t('{{nome}}. Abrir', { nome: c.cidade ? `${c.nome}, ${c.cidade}` : c.nome })
      }
      aoPressionar={() =>
        router.push({
          pathname: '/comunidade-encontrada/[idPublico]',
          params: { idPublico: c.idPublico },
        })
      }
    />
  )
}
