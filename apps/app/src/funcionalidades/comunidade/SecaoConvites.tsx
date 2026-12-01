import { useMutation, useQueryClient } from '@tanstack/react-query'
import { NOME_DO_PAPEL, type Idioma } from '@uj/dominio'
import { router } from 'expo-router'
import { useState } from 'react'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import { api } from '@/servicos/api'
import type { ComunidadeDoVinculo, ConviteDaComunidade } from '@/servicos/contrato'
import { Botao } from '@/ui/Botao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { AvisoDeFalha, ErroDaTela } from '@/ui/Falha'
import { MenuDeAcoes } from '@/ui/FolhaNaTela'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'
import { confirmar } from '@/utilidades/confirmar'
import { formatarData } from '@/utilidades/formatos'

import { useConvites } from './consultas'
import { CHIP_DA_SITUACAO_DO_CONVITE, NOME_DA_SITUACAO_DO_CONVITE } from './nomes'

/** Quantos convites já encerrados (usados, vencidos, cancelados) aparecem. */
const ENCERRADOS_VISIVEIS = 10

const DIA_MS = 24 * 60 * 60 * 1000

function convidarDeNovo(convite: ConviteDaComunidade) {
  router.push({
    pathname: '/convidar',
    params: {
      papel: convite.papel,
      ...(convite.emailDestino ? { email: convite.emailDestino } : {}),
    },
  })
}

/** "vence amanhã", "vence em 3 dias" (quadro 08b). */
function quandoVence(expiraEm: string, agora: number, t: Traduzir): string {
  const dias = Math.ceil((Date.parse(expiraEm) - agora) / DIA_MS)
  if (dias <= 0) return t('vence hoje')
  if (dias === 1) return t('vence amanhã')
  return t('vence em {{n}} dias', { n: dias })
}

/** "Para gabi@email.com · vence em 3 dias", "Link aberto · venceu em 12/11/2026". */
export function descreverConvite(
  c: ConviteDaComunidade,
  agora = Date.now(),
  t: Traduzir = traduzirAgora,
  idioma?: Idioma,
): string {
  const para = c.emailDestino ? t('Para {{email}}', { email: c.emailDestino }) : t('Link aberto')
  const quando =
    c.situacao === 'valido'
      ? quandoVence(c.expiraEm, agora, t)
      : c.situacao === 'expirado'
        ? t('venceu em {{data}}', { data: formatarData(c.expiraEm, idioma) })
        : t('criado em {{data}}', { data: formatarData(c.criadoEm, idioma) })
  return `${para} · ${quando}`
}

/**
 * Convites (3.6.1, item 5, e quadro 08b): cartão lista com o ladrilho de
 * link, o papel no título, para quem e até quando na legenda e a situação em
 * chip. Tocar abre a folha com "Convidar de novo" e "Cancelar convite". O
 * link não volta a aparecer: a API guarda só o HMAC do token.
 */
export function SecaoConvites({
  comunidade,
  podeAlterar,
}: {
  comunidade: ComunidadeDoVinculo
  /** Comunidade suspensa: só consulta. */
  podeAlterar: boolean
}) {
  const { t, idioma } = useIdioma()
  const convites = useConvites(comunidade.id, true)
  const consultas = useQueryClient()
  const [verTodos, setVerTodos] = useState(false)
  const [escolhido, setEscolhido] = useState<ConviteDaComunidade | null>(null)
  // Momento em que a lista abriu: basta para dizer quantos dias faltam.
  const [agora] = useState(Date.now)
  const revogar = useMutation({
    mutationFn: (convite: ConviteDaComunidade) =>
      api.post(`/api/v1/c/${comunidade.id}/convites/${convite.id}/revogar`),
    onSuccess: async () => {
      mostrarToast({ texto: t('Convite cancelado. O link deixou de funcionar.') })
      await consultas.invalidateQueries({ queryKey: CHAVES.convites(comunidade.id) })
    },
  })

  async function pedirCancelamento(convite: ConviteDaComunidade) {
    const ok = await confirmar({
      titulo: t('Cancelar este convite?'),
      mensagem: t(
        'O link deixa de funcionar e ninguém mais entra em {{nome}} por ele. Dá para criar outro depois.',
        { nome: comunidade.nome },
      ),
      confirmar: t('Cancelar convite'),
      destrutivo: true,
    })
    if (ok) revogar.mutate(convite)
  }

  if (convites.isPending) {
    return (
      <Esqueleto rotulo={t('Carregando os convites')}>
        <CartaoDeEsqueleto />
      </Esqueleto>
    )
  }
  if (convites.error) {
    return (
      <ErroDaTela
        erro={convites.error}
        titulo={t('Os convites não carregaram')}
        aoTentarDeNovo={() => void convites.refetch()}
      />
    )
  }
  if (convites.data.length === 0) {
    return (
      <EstadoVazio
        icone="convidar"
        titulo={t('Ainda não há convites')}
        descricao={
          podeAlterar
            ? t('Convide a primeira pessoa. Cada convite gera um link que vale para uma pessoa.')
            : t('Com a comunidade sem alterações, não dá para convidar agora.')
        }
        {...(podeAlterar
          ? {
              acao: {
                titulo: t('Convidar a primeira pessoa'),
                icone: 'link' as const,
                variante: 'secundario' as const,
                aoPressionar: () => router.push('/convidar'),
              },
            }
          : {})}
      />
    )
  }

  const validos = convites.data.filter((c) => c.situacao === 'valido')
  const encerrados = convites.data.filter((c) => c.situacao !== 'valido')
  const encerradosVisiveis = verTodos ? encerrados : encerrados.slice(0, ENCERRADOS_VISIVEIS)

  return (
    <>
      {revogar.error ? (
        <AvisoDeFalha erro={revogar.error} titulo={t('O convite não foi cancelado')} />
      ) : null}
      <CartaoDeVidro
        lista
        {...(!verTodos && encerrados.length > ENCERRADOS_VISIVEIS
          ? {
              acoes: (
                <Botao
                  titulo={t('Ver os {{n}} mais antigos', {
                    n: encerrados.length - ENCERRADOS_VISIVEIS,
                  })}
                  variante="secundario"
                  aoPressionar={() => setVerTodos(true)}
                />
              ),
            }
          : {})}
      >
        <Lista>
          {[...validos, ...encerradosVisiveis].map((c) => {
            const papel = t(NOME_DO_PAPEL[c.papel])
            const situacao = t(NOME_DA_SITUACAO_DO_CONVITE[c.situacao])
            const descricao = descreverConvite(c, agora, t, idioma)
            const temAcoes = podeAlterar && c.situacao !== 'usado'
            return (
              <LinhaDeLista
                key={c.id}
                icone="link"
                titulo={papel}
                descricao={descricao}
                extra={<Chip texto={situacao} tom={CHIP_DA_SITUACAO_DO_CONVITE[c.situacao].tom} />}
                rotuloAcessivel={
                  temAcoes
                    ? t('Convite de {{papel}}. {{situacao}}. {{descricao}}. Abrir opções', {
                        papel,
                        situacao,
                        descricao,
                      })
                    : t('Convite de {{papel}}. {{situacao}}. {{descricao}}', {
                        papel,
                        situacao,
                        descricao,
                      })
                }
                {...(temAcoes ? { semSeta: true, aoPressionar: () => setEscolhido(c) } : {})}
              />
            )
          })}
        </Lista>
      </CartaoDeVidro>
      <Texto variante="legenda" cor="textoSuave">
        {t(
          'Por segurança, o link só aparece quando o convite é criado. Perdeu o link? Cancele e convide de novo.',
        )}
      </Texto>
      <MenuDeAcoes
        aberto={escolhido !== null}
        titulo={
          escolhido
            ? t('Convite de {{papel}}', { papel: t(NOME_DO_PAPEL[escolhido.papel]) })
            : t('Convite')
        }
        aoFechar={() => setEscolhido(null)}
        acoes={
          escolhido
            ? [
                {
                  titulo: t('Convidar de novo'),
                  icone: 'repetir',
                  descricao: t('Um link novo, com o mesmo papel e e-mail'),
                  navega: true,
                  aoPressionar: () => convidarDeNovo(escolhido),
                },
                escolhido.situacao === 'valido' && {
                  titulo: t('Cancelar convite'),
                  icone: 'cancelar',
                  descricao: t('O link deixa de funcionar'),
                  destrutiva: true,
                  aoPressionar: () => void pedirCancelamento(escolhido),
                },
              ]
            : []
        }
      />
    </>
  )
}
