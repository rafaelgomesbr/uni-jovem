import { ESPACO } from '@uj/tokens'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'

import { useSessao } from '@/estado/sessao'
import { paraTraduzir, useIdioma } from '@/i18n'
import { mensagemDoErro } from '@/servicos/erros'
import { Aviso } from '@/ui/Aviso'
import { BotaoDoCabecalho, MotivoDoCabecalho } from '@/ui/BotaoDoCabecalho'
import { Campo } from '@/ui/Campo'
import { Cartao } from '@/ui/Cartao'
import { Interruptor } from '@/ui/Interruptor'
import { useConfirmarDescarte, useTravaDeEnvio, voltarOu } from '@/ui/navegacao'
import { RolarAoTopoQuando, Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'
import { parametro } from '@/utilidades/parametros'

import { useTravaDeGravacao } from '../comunidade/permissoes'
import { SemComunidade } from '../navegacao/SemComunidade'
import { useCriarSugestao } from './consultas'

/** TC-08.v1: o que o anonimato garante e o que não garante. */
export const TEXTO_DO_ANONIMATO = paraTraduzir(
  'Ninguém da comunidade, nem organizadores e administradores, verá quem enviou. O sistema guarda a autoria para segurança (por exemplo, em caso de abuso), sem mostrar em nenhuma tela; quem administra o servidor tem capacidade técnica de consultá-la.',
)

/**
 * Rota `/sugestoes/nova` (3.7.2): Título, a ideia (multilinha) e o
 * interruptor de anonimato com o TC-08 por extenso; "Enviar sugestão" na
 * barra de ação. Com `?sobre=musica` (o "Sugerir uma música" do botão Novo, D126), pede o nome
 * da música e o porquê fica opcional.
 */
export function TelaNovaSugestao() {
  const { comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  const musica = parametro(useLocalSearchParams<{ sobre?: string }>().sobre) === 'musica'
  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo={musica ? t('Sugerir uma música') : t('Sugerir uma ideia')}>
        <SemComunidade oQue={t('a nova sugestão')} />
      </Tela>
    )
  }
  return <Formulario comunidadeId={comunidadeAtiva.id} musica={musica} />
}

function Formulario({ comunidadeId, musica }: { comunidadeId: string; musica: boolean }) {
  const { t } = useIdioma()
  const [titulo, setTitulo] = useState('')
  const [texto, setTexto] = useState('')
  const [anonima, setAnonima] = useState(false)
  const [erros, setErros] = useState<{ titulo?: string; texto?: string }>({})
  const criar = useCriarSugestao(comunidadeId)
  const trava = useTravaDeEnvio()
  // ADR 0011: só para consulta, "Enviar" trava com o motivo (antes de escrever, não depois).
  const consulta = useTravaDeGravacao()
  const liberar = useConfirmarDescarte(!!titulo.trim() || !!texto.trim())

  function enviar() {
    const novos: typeof erros = {}
    if (titulo.trim().length < 2)
      novos.titulo = musica ? t('Escreva o nome da música.') : t('Dê um título à sugestão.')
    if (!musica && !texto.trim()) novos.texto = t('Escreva a sua sugestão.')
    setErros(novos)
    if (novos.titulo || novos.texto) return
    if (!trava.pegar()) return
    criar.mutate(
      {
        titulo: musica ? t('Música: {{nome}}', { nome: titulo.trim() }) : titulo.trim(),
        texto: texto.trim() || t('Sugiro esta música para os próximos encontros.'),
        anonima,
      },
      {
        onSuccess: () => {
          mostrarToast({ texto: t('Sugestão enviada') })
          liberar()
          voltarOu('/sugestoes')
        },
        onError: trava.soltar,
      },
    )
  }

  return (
    <Tela
      pilha
      titulo={musica ? t('Sugerir uma música') : t('Sugerir uma ideia')}
      acao={
        <BotaoDoCabecalho
          titulo={t('Enviar')}
          carregando={criar.isPending}
          desabilitado={consulta.travado}
          {...(consulta.motivo ? { motivo: consulta.motivo } : {})}
          aoPressionar={enviar}
        />
      }
    >
      {consulta.motivo ? <MotivoDoCabecalho>{consulta.motivo}</MotivoDoCabecalho> : null}
      <RolarAoTopoQuando pedido={criar.isError ? criar.submittedAt : 0} />
      {criar.error ? (
        <Aviso tipo="erro" titulo={t('Não deu para enviar a sugestão')} anunciar>
          {mensagemDoErro(criar.error)}
        </Aviso>
      ) : null}
      <Cartao intervalo={ESPACO.e16}>
        <Campo
          rotulo={musica ? t('Nome da música') : t('Título')}
          value={titulo}
          onChangeText={setTitulo}
          erro={erros.titulo ?? null}
          maxLength={120}
        />
        <Campo
          rotulo={musica ? t('Por que esta música? (se quiser)') : t('Sua sugestão')}
          value={texto}
          onChangeText={setTexto}
          erro={erros.texto ?? null}
          multiline
          maxLength={4000}
          mostrarContador
        />
      </Cartao>
      <Cartao sobrancelha={t('Quem vê que foi você')} comecaComTitulo>
        <Interruptor
          rotulo={t('Enviar como anônima')}
          ligado={anonima}
          aoMudar={setAnonima}
          descricao={
            anonima
              ? t(
                  'A sugestão vai aparecer como "Anônima" para todos, inclusive para a liderança. Só você a vê como sua.',
                )
              : t('Seu nome aparece para quem organiza a comunidade.')
          }
        />
        <Texto variante="legenda" cor="textoSuave">
          {t(TEXTO_DO_ANONIMATO)}
        </Texto>
      </Cartao>
    </Tela>
  )
}
