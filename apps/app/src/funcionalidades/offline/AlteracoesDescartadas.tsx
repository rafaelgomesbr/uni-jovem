import { ESPACO } from '@uj/tokens'
import { View } from 'react-native'

import { paraTraduzir, useIdioma } from '@/i18n'
import { copiarTexto } from '@/utilidades/compartilhar'
import { formatarDataEHora } from '@/utilidades/formatos'
import { Aviso } from '@/ui/Aviso'
import { Botao, ParDeBotoes } from '@/ui/Botao'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'

import { dispensarDescarte, useDescarte, type MotivoDoDescarte } from './descartadas'

const TITULO: Readonly<Record<MotivoDoDescarte, string>> = {
  sessao: paraTraduzir('Alterações apagadas ao sair da conta'),
  revogado: paraTraduzir('Seu acesso a uma comunidade terminou'),
  vencido: paraTraduzir('O prazo de uso sem internet venceu'),
  saiu: paraTraduzir('Você saiu de uma comunidade'),
}

/**
 * Mostra o que não chegou ao servidor e saiu do aparelho junto com os dados
 * locais. A lista só existe na memória: some ao tocar "Entendi" ou ao fechar o app.
 */
export function AlteracoesDescartadas() {
  const { t, idioma } = useIdioma()
  const descarte = useDescarte()
  if (!descarte) return null

  const linhas = descarte.itens.map((i) => ({
    // Lista fixa (não reordena): hora + texto identificam a alteração.
    chave: `${i.criadaEm}|${i.descricao}`,
    texto: i.mensagem
      ? t('{{alteracao}} (feita em {{quando}}): {{mensagem}}', {
          alteracao: i.descricao,
          quando: formatarDataEHora(i.criadaEm, idioma),
          // A mensagem guardada é a da API (ou a do app), em português: a tradução vem do catálogo.
          mensagem: t(i.mensagem),
        })
      : t('{{alteracao}} (feita em {{quando}})', {
          alteracao: i.descricao,
          quando: formatarDataEHora(i.criadaEm, idioma),
        }),
  }))

  // Um aviso de alerta só (nada de caixa dentro de cartão): o texto, a lista e as duas ações.
  return (
    <Aviso tipo="alerta" titulo={t(TITULO[descarte.motivo])} anunciar>
      <View style={{ gap: ESPACO.e8 }}>
        <Texto variante="legenda">
          {descarte.itens.length === 1
            ? t(
                'Esta alteração não chegou ao servidor e foi apagada deste aparelho. Copie se precisar refazer.',
              )
            : t(
                'Estas {{n}} alterações não chegaram ao servidor e foram apagadas deste aparelho. Copie se precisar refazer.',
                { n: descarte.itens.length },
              )}
        </Texto>
        <View style={{ gap: ESPACO.e4 }}>
          {linhas.map((l) => (
            <Texto key={l.chave} variante="legenda">
              • {l.texto}
            </Texto>
          ))}
        </View>
        <ParDeBotoes>
          <Botao
            titulo={t('Copiar a lista')}
            variante="secundario"
            aoPressionar={() =>
              void copiarTexto(linhas.map((l) => l.texto).join('\n')).then((ok) => {
                if (ok) mostrarToast({ texto: t('Lista copiada') })
              })
            }
          />
          <Botao
            titulo={t('Entendi')}
            variante="terciario"
            rotuloAcessivel={t('Entendi, fechar este aviso')}
            aoPressionar={dispensarDescarte}
          />
        </ParDeBotoes>
      </View>
    </Aviso>
  )
}
