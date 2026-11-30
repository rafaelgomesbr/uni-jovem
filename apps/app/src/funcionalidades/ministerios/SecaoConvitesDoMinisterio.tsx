import { useState } from 'react'

import type { ConviteAbertoDoMinisterio } from '@/servicos/contratoDosConvites'
import { ehErroDaApi } from '@/servicos/erros'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { AvisoDeFalha } from '@/ui/Falha'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { mostrarDesfazer } from '@/ui/ToastComDesfazer'
import { confirmar } from '@/utilidades/confirmar'

import {
  chamadasDosConvites,
  descreverConviteAberto,
  TITULO_DA_FUNCAO_DO_CONVITE,
  useConvitesDoMinisterio,
  useInvalidarConvites,
} from './convites'

/**
 * "Convites abertos" na página do ministério, só para quem pode criar: cada convite com a função,
 * quantas pessoas já usaram, até quando vale e "Cancelar convite" (pergunta antes e ainda dá para
 * desfazer logo depois). Sem convite aberto, a seção não aparece. O link não volta a aparecer: a
 * API guarda só o HMAC do token.
 */
export function SecaoConvitesDoMinisterio({
  comunidadeId,
  ministerio,
}: {
  comunidadeId: string
  ministerio: { id: string; nome: string }
}) {
  const convites = useConvitesDoMinisterio(comunidadeId, ministerio.id, true)
  const invalidar = useInvalidarConvites(comunidadeId, ministerio.id)
  // Cancelados que ainda esperam a contagem do Desfazer: somem da lista na hora.
  const [cancelando, setCancelando] = useState<ReadonlySet<string>>(new Set())

  function devolver(id: string) {
    setCancelando((atual) => new Set([...atual].filter((x) => x !== id)))
  }

  async function pedirCancelamento(c: ConviteAbertoDoMinisterio) {
    const ok = await confirmar({
      titulo: 'Cancelar este convite?',
      mensagem: `O link deixa de funcionar e ninguém mais entra no ministério ${ministerio.nome} por ele. Quem já entrou continua no ministério.`,
      confirmar: 'Cancelar convite',
      destrutivo: true,
    })
    if (!ok) return
    setCancelando((atual) => new Set([...atual, c.id]))
    mostrarDesfazer({
      texto: 'Cancelando o convite.',
      textoDaFalha: 'Não deu para cancelar o convite. Toque em Tentar de novo.',
      aoDesfazer: () => devolver(c.id),
      aoFalhar: () => devolver(c.id),
      aoConfirmar: async () => {
        await chamadasDosConvites.cancelar(comunidadeId, ministerio.id, c.id)
        await invalidar()
        devolver(c.id)
      },
    })
  }

  if (convites.error) {
    // API ainda sem a rota (404): a seção simplesmente não aparece.
    if (ehErroDaApi(convites.error) && convites.error.status === 404) return null
    return (
      <AvisoDeFalha
        erro={convites.error}
        titulo="Os convites do ministério não carregaram"
        aoTentarDeNovo={() => void convites.refetch()}
      />
    )
  }
  const abertos = (convites.data ?? []).filter((c) => !cancelando.has(c.id))
  if (abertos.length === 0) return null

  return (
    <Secao
      titulo="Convites abertos"
      estilo="titulo"
      rodape="Por segurança, o link só aparece quando o convite é criado. Perdeu o link? Cancele e crie outro."
    >
      <Cartao lista>
        <Lista>
          {abertos.map((c) => {
            const titulo = TITULO_DA_FUNCAO_DO_CONVITE[c.funcao]
            const descricao = descreverConviteAberto(c)
            return (
              <LinhaDeLista
                key={c.id}
                icone="link"
                titulo={titulo}
                descricao={descricao}
                linhasDaDescricao={3}
                // Sem rótulo próprio de propósito: na linha sem toque, ele junta tudo num elemento só
                // e esconde o "Cancelar convite" do VoiceOver e do TalkBack. Título, legenda e botão
                // são lidos um a um.
                semSeta
                extra={
                  <Botao
                    titulo="Cancelar convite"
                    tamanho="compacto"
                    variante="secundario"
                    rotuloAcessivel={`Cancelar o ${titulo.toLowerCase()}`}
                    aoPressionar={() => void pedirCancelamento(c)}
                  />
                }
              />
            )
          })}
        </Lista>
      </Cartao>
    </Secao>
  )
}
