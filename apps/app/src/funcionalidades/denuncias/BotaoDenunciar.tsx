import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { paraTraduzir, useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import type { MotivoDaDenuncia, RecursoDenunciavel } from '@/servicos/contratoDosModulos'
import { AvisoDeFalha } from '@/ui/Falha'
import { confirmar } from '@/utilidades/confirmar'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { Campo } from '@/ui/Campo'
import { Expansivel } from '@/ui/Expansivel'
import { ListaDeOpcoes, type Opcao } from '@/ui/ListaDeOpcoes'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'

import { naComunidade } from '../eventos/consultas'
import { desbloquearPessoa, EXPLICACAO_DO_BLOQUEIO, useBloquear } from './bloqueios'

export const NOME_DO_MOTIVO: Readonly<Record<MotivoDaDenuncia, string>> = {
  ofensivo: paraTraduzir('Ofensivo ou desrespeitoso'),
  dados_de_terceiros: paraTraduzir('Expõe dados de outra pessoa'),
  spam: paraTraduzir('Propaganda ou repetido'),
  risco: paraTraduzir('Alguém pode estar em risco'),
  outro: paraTraduzir('Outro motivo'),
}

const MOTIVOS = Object.keys(NOME_DO_MOTIVO) as MotivoDaDenuncia[]

interface Props {
  comunidadeId: string
  recursoTipo: RecursoDenunciavel
  recursoId: string
  /** Para o leitor de tela saber o que está sendo denunciado (ex.: "o aviso Reunião"). */
  descricao: string
  /**
   * Oferece "Bloquear esta pessoa" junto da denúncia (padrão). Falso quando
   * não há pessoa a identificar, como numa sugestão anônima: a API recusaria.
   */
  podeBloquear?: boolean
  /**
   * Depois de bloquear. Útil na tela de detalhe de um pedido ou de uma
   * sugestão, que some para quem bloqueou: a tela pode voltar à lista.
   */
  aoBloquear?: () => void
}

/**
 * Denunciar conteúdo (Apple 1.2): motivo e detalhe opcional. Quem denunciou
 * não aparece para a administração; a API confere se a pessoa vê o conteúdo.
 * Ao lado, "Bloquear esta pessoa": esconde dela, só para quem bloqueia, os
 * pedidos de oração e as sugestões de quem escreveu.
 */
export function BotaoDenunciar({
  comunidadeId,
  recursoTipo,
  recursoId,
  descricao,
  podeBloquear = true,
  aoBloquear,
}: Props) {
  const { t } = useIdioma()
  const opcoes: readonly Opcao<MotivoDaDenuncia>[] = MOTIVOS.map((valor) => ({
    valor,
    rotulo: t(NOME_DO_MOTIVO[valor]),
  }))
  const [motivo, setMotivo] = useState<MotivoDaDenuncia | null>(null)
  const [detalhe, setDetalhe] = useState('')
  const enviar = useMutation({
    mutationFn: () =>
      api.post<{ id: string; mensagem: string }>(`${naComunidade(comunidadeId)}/denuncias`, {
        recursoTipo,
        recursoId,
        motivo,
        ...(detalhe.trim() ? { detalhe: detalhe.trim() } : {}),
      }),
    // O detalhe pode citar o conteúdo: não fica guardado depois do envio.
    gcTime: 0,
  })

  const bloquear = podeBloquear ? (
    <BloquearPessoa
      comunidadeId={comunidadeId}
      recursoTipo={recursoTipo}
      recursoId={recursoId}
      descricao={descricao}
      {...(aoBloquear ? { aoBloquear } : {})}
    />
  ) : null

  if (enviar.isSuccess) {
    return (
      <>
        <Aviso tipo="sucesso" anunciar>
          {t(enviar.data.mensagem)}
        </Aviso>
        {bloquear}
      </>
    )
  }

  return (
    <>
      <Expansivel titulo={t('Denunciar')} icone="denuncia">
        {() => (
          <>
            <Texto variante="legenda" cor="textoSuave">
              {t(
                'A administração da comunidade vai analisar {{descricao}}. Ela não vê quem denunciou.',
                { descricao },
              )}
            </Texto>
            <ListaDeOpcoes
              rotulo={t('Qual é o problema?')}
              opcoes={opcoes}
              valor={motivo}
              aoMudar={setMotivo}
            />
            <Campo
              rotulo={t('Quer explicar? (opcional)')}
              value={detalhe}
              onChangeText={setDetalhe}
              multiline
              maxLength={500}
            />
            {enviar.error ? <AvisoDeFalha erro={enviar.error} /> : null}
            <Botao
              titulo={t('Enviar denúncia')}
              variante="destrutivo"
              desabilitado={motivo === null}
              motivo={t('Escolha o motivo para enviar.')}
              carregando={enviar.isPending}
              aoPressionar={() => enviar.mutate()}
            />
          </>
        )}
      </Expansivel>
      {bloquear}
    </>
  )
}

interface PropsDoBloqueio {
  comunidadeId: string
  recursoTipo: RecursoDenunciavel
  recursoId: string
  descricao: string
  aoBloquear?: () => void
}

/**
 * "Bloquear esta pessoa", com confirmação que diz o que muda e como desfazer.
 * Depois, um toast com "Desfazer" (o cartão do pedido some na hora, então o
 * desfazer não depende deste componente continuar montado).
 */
function BloquearPessoa({
  comunidadeId,
  recursoTipo,
  recursoId,
  descricao,
  aoBloquear,
}: PropsDoBloqueio) {
  const { t } = useIdioma()
  const consultas = useQueryClient()
  const bloquear = useBloquear(comunidadeId)

  async function desfazer(bloqueioId: string) {
    try {
      await desbloquearPessoa(consultas, comunidadeId, bloqueioId)
      mostrarToast({ texto: t('Bloqueio desfeito.'), tipo: 'info' })
    } catch {
      mostrarToast({
        texto: t(
          'Não deu para desfazer agora. Tente em Perfil, Privacidade e dados, Pessoas bloqueadas.',
        ),
        tipo: 'erro',
      })
    }
  }

  async function pedir() {
    const certeza = await confirmar({
      titulo: t('Bloquear esta pessoa?'),
      mensagem: t(EXPLICACAO_DO_BLOQUEIO),
      confirmar: t('Bloquear'),
      destrutivo: true,
    })
    if (!certeza) return
    bloquear.mutate(
      { recursoTipo, recursoId },
      {
        onSuccess: (r) => {
          mostrarToast({
            texto: t('Pessoa bloqueada. Ela não é avisada.'),
            acao: { titulo: t('Desfazer'), aoPressionar: () => void desfazer(r.id) },
          })
          aoBloquear?.()
        },
      },
    )
  }

  return (
    <>
      {bloquear.error ? (
        <AvisoDeFalha erro={bloquear.error} titulo={t('Não deu para bloquear')} />
      ) : null}
      <Botao
        titulo={t('Bloquear esta pessoa')}
        icone="ocultar"
        variante="terciario"
        alinhado
        carregando={bloquear.isPending}
        // Começa pelo texto visível (quem usa comando de voz diz o que vê).
        rotuloAcessivel={t('Bloquear esta pessoa, quem escreveu {{descricao}}', { descricao })}
        dica={t(
          'Esconde, só para você, os pedidos de oração e as sugestões dessa pessoa nesta comunidade.',
        )}
        aoPressionar={() => void pedir()}
      />
    </>
  )
}
