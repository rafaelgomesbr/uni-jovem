import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ehPapel, NOME_DO_PAPEL, PAPEIS, podeConcederPapel, type Papel } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { NOME_DO_APP } from '@/constantes'
import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
import { paraTraduzir, traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import { api } from '@/servicos/api'
import type { ComunidadeDoVinculo, ConviteCriado } from '@/servicos/contrato'
import { Acordeao } from '@/ui/Acordeao'
import { Botao } from '@/ui/Botao'
import { BotaoDoCabecalho } from '@/ui/BotaoDoCabecalho'
import { Campo } from '@/ui/Campo'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { AvisoDeFalha } from '@/ui/Falha'
import { useFocoAoMudar, type NoDeTexto } from '@/ui/foco'
import { Interruptor } from '@/ui/Interruptor'
import { ListaDeOpcoes } from '@/ui/ListaDeOpcoes'
import { useTravaDeEnvio, voltarOu } from '@/ui/navegacao'
import { Secao } from '@/ui/Secao'
import { Segmentos } from '@/ui/Segmentos'
import { RolarAoTopoQuando, Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'

import { SemComunidade } from '../navegacao/SemComunidade'
import { LinkCompartilhavel } from './LinkCompartilhavel'
import { usePode } from './permissoes'

type Validade = '1' | '3' | '7'

const VALIDADES = ['1', '3', '7'] as const

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Papéis que este papel pode conceder (a API confere de novo). */
export function papeisConcedidosPor(meuPapel: Papel): Papel[] {
  return PAPEIS.filter((p) => podeConcederPapel(meuPapel, p))
}

/** "Convidar como", em palavras comuns: o que cada papel faz na igreja de quem convida. */
const OPCAO_DO_PAPEL: Readonly<Record<Papel, { rotulo: string; descricao: string }>> = {
  membro: {
    rotulo: paraTraduzir('Membro'),
    descricao: paraTraduzir('Participa, vê a agenda e responde quando é chamado para servir.'),
  },
  organizador: {
    rotulo: paraTraduzir('Organizador (coordena a igreja com você)'),
    descricao: paraTraduzir('Monta os encontros, chama as pessoas e cuida das tarefas.'),
  },
  admin: {
    rotulo: paraTraduzir('Administrador (cuida de tudo com você)'),
    descricao: paraTraduzir(
      'Além de coordenar, configura a comunidade, convida pessoas e muda papéis.',
    ),
  },
}

/**
 * O texto que vai junto do link no WhatsApp: quem convidou e o papel, para a pessoa saber de quem
 * é o link e o que aceita.
 */
export function mensagemDoConvite(
  papel: Papel,
  comunidade: string,
  quemConvida?: string | null,
  t: Traduzir = traduzirAgora,
): string {
  // Frase inteira por caso (D102): com e sem o nome de quem convida, para cada papel.
  const nome = quemConvida?.trim()
  const opcoes = { nome: nome ?? '', comunidade, app: NOME_DO_APP }
  if (papel === 'organizador') {
    return nome
      ? t(
          '{{nome}} convidou você para coordenar a igreja {{comunidade}} no app {{app}}. Toque no link para entrar (se ainda não tiver o app, o link mostra como baixar):',
          opcoes,
        )
      : t(
          'Você foi convidado ou convidada para coordenar a igreja {{comunidade}} no app {{app}}. Toque no link para entrar (se ainda não tiver o app, o link mostra como baixar):',
          opcoes,
        )
  }
  if (papel === 'admin') {
    return nome
      ? t(
          '{{nome}} convidou você para administrar a igreja {{comunidade}} no app {{app}}. Toque no link para entrar (se ainda não tiver o app, o link mostra como baixar):',
          opcoes,
        )
      : t(
          'Você foi convidado ou convidada para administrar a igreja {{comunidade}} no app {{app}}. Toque no link para entrar (se ainda não tiver o app, o link mostra como baixar):',
          opcoes,
        )
  }
  return nome
    ? t(
        '{{nome}} convidou você para participar da igreja {{comunidade}} no app {{app}}. Toque no link para entrar (se ainda não tiver o app, o link mostra como baixar):',
        opcoes,
      )
    : t(
        'Você foi convidado ou convidada para participar da igreja {{comunidade}} no app {{app}}. Toque no link para entrar (se ainda não tiver o app, o link mostra como baixar):',
        opcoes,
      )
}

export function TelaConvidar() {
  const { t } = useIdioma()
  const { comunidadeAtiva } = useSessao()
  const pode = usePode()

  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo={t('Convidar')}>
        <SemComunidade oQue={t('os convites')} />
      </Tela>
    )
  }
  if (!pode('convite', 'criar') || papeisConcedidosPor(comunidadeAtiva.papel).length === 0) {
    return (
      <Tela pilha titulo={t('Convidar')}>
        <EstadoVazio
          icone="seguranca"
          titulo={t('Convites são criados pela administração')}
          descricao={t(
            'Só quem administra a comunidade pode convidar pessoas. Fale com uma pessoa administradora.',
          )}
          acao={{
            titulo: t('Voltar para a Comunidade'),
            aoPressionar: () => voltarOu('/comunidade'),
          }}
        />
      </Tela>
    )
  }
  return <FormularioDeConvite comunidade={comunidadeAtiva} />
}

/**
 * Convidar (D70, UX 3.6.2): UM botão, "Criar", com o padrão que serve a quase todo mundo
 * (entra como Membro, o link vale 7 dias, serve a quem abrir primeiro). "Convidar como" fica no
 * topo, à vista, em palavras comuns: convidar um coordenador (Organizador) não pode ficar
 * escondido. Validade e e-mail ficam em "Mais opções", fechado, e a frase de resumo diz o que
 * está valendo (nada escondido muda o convite sem aviso). O resultado é o cartão com o link,
 * Copiar, Compartilhar e o QR; a mensagem do WhatsApp diz o papel.
 */
function FormularioDeConvite({ comunidade }: { comunidade: ComunidadeDoVinculo }) {
  const { t } = useIdioma()
  const consultas = useQueryClient()
  const { conta } = useSessao()
  const parametros = useLocalSearchParams<{ papel?: string; email?: string }>()
  const concedidos = papeisConcedidosPor(comunidade.papel)
  const papelInicial =
    ehPapel(parametros.papel) && concedidos.includes(parametros.papel)
      ? parametros.papel
      : concedidos.includes('membro')
        ? 'membro'
        : (concedidos[0] ?? 'membro')
  const [papel, setPapel] = useState<Papel>(papelInicial)
  const [validade, setValidade] = useState<Validade>('7')
  const [email, setEmail] = useState(typeof parametros.email === 'string' ? parametros.email : '')
  const [enviarPorEmail, setEnviarPorEmail] = useState(true)
  const [erroDoEmail, setErroDoEmail] = useState<string | null>(null)

  const emailLimpo = email.trim().toLowerCase()
  const trava = useTravaDeEnvio()
  const criar = useMutation({
    mutationFn: () =>
      api.post<ConviteCriado>(`/api/v1/c/${comunidade.id}/convites`, {
        papel,
        validadeDias: Number(validade),
        ...(emailLimpo ? { email: emailLimpo, enviarPorEmail } : {}),
      }),
    onSuccess: () => consultas.invalidateQueries({ queryKey: CHAVES.convites(comunidade.id) }),
    // Solta a trava quando a resposta chega: "Criar outro convite" volta a valer.
    onSettled: trava.soltar,
  })

  // Criar e "Criar outro convite" trocam a tela inteira: o foco vai para o título novo.
  const { alvo: tituloRef, pedirFoco } = useFocoAoMudar<NoDeTexto>(
    criar.data ? 'criado' : 'formulario',
  )

  function enviar() {
    if (emailLimpo && !EMAIL.test(emailLimpo)) {
      setErroDoEmail(t('Confira o e-mail: ele precisa ter o formato nome@exemplo.com.'))
      return
    }
    setErroDoEmail(null)
    // Um convite por envio: o segundo toque, antes da resposta, não cria outro link.
    if (!trava.pegar()) return
    pedirFoco()
    criar.mutate()
  }

  if (criar.data) {
    return (
      <Tela
        pilha
        titulo={t('Convite criado')}
        descricao={t('Mande o link agora: por segurança, ele só aparece uma vez.')}
        refDoTitulo={tituloRef}
      >
        <LinkCompartilhavel
          titulo={t('Convite para {{nome}}', { nome: comunidade.nome })}
          papel={t(NOME_DO_PAPEL[papel])}
          link={criar.data.link}
          expiraEm={criar.data.expiraEm}
          emailDestino={emailLimpo || null}
          mostrarQr
          mensagem={mensagemDoConvite(papel, comunidade.nome, conta?.nome, t)}
        />
        <Botao
          titulo={t('Criar outro convite')}
          variante="secundario"
          icone="convidar"
          aoPressionar={() => {
            pedirFoco()
            criar.reset()
            setEmail('')
          }}
        />
      </Tela>
    )
  }

  return (
    <Tela
      pilha
      titulo={t('Convidar')}
      descricao={t('Um link para uma pessoa entrar em {{nome}}.', { nome: comunidade.nome })}
      refDoTitulo={tituloRef}
      acao={
        <BotaoDoCabecalho
          titulo={t('Criar')}
          rotuloAcessivel={t('Criar o convite para {{nome}}', { nome: comunidade.nome })}
          carregando={criar.isPending}
          aoPressionar={enviar}
        />
      }
    >
      <RolarAoTopoQuando pedido={criar.isError ? criar.submittedAt : 0} />
      {criar.error ? (
        <AvisoDeFalha erro={criar.error} titulo={t('O convite não foi criado')} />
      ) : null}
      {concedidos.length > 1 ? (
        <ListaDeOpcoes
          rotulo={t('Convidar como')}
          valor={papel}
          aoMudar={setPapel}
          opcoes={concedidos.map((p) => ({
            valor: p,
            rotulo: t(OPCAO_DO_PAPEL[p].rotulo),
            descricao: t(OPCAO_DO_PAPEL[p].descricao),
          }))}
        />
      ) : null}
      <Texto variante="corpo" cor="textoSuave">
        {resumoDoConvite(papel, validade, emailLimpo, t)}
      </Texto>
      <Acordeao
        chave="convidar-mais-opcoes"
        rotuloRecolhido={t('Mais opções: validade e e-mail. Recolhido, toque para ver.')}
        rotuloAberto={t('Mais opções: validade e e-mail. Aberto, toque para recolher.')}
        cabecalho={() => <Texto variante="tituloItem">{t('Mais opções')}</Texto>}
      >
        <View style={{ gap: ESPACO.e16 }}>
          <Secao titulo={t('Validade')} rodape={t('O máximo são 7 dias.')}>
            <Segmentos
              rotulo={t('Validade do link')}
              segmentos={VALIDADES.map((v) => ({
                valor: v,
                rotulo: t('1 dia', { n: Number(v), plural: '{{n}} dias' }),
              }))}
              valor={validade}
              aoMudar={setValidade}
            />
          </Secao>
          <Secao titulo={t('Para quem (opcional)')}>
            <CartaoDeVidro opaco intervalo={ESPACO.e8}>
              <Campo
                rotulo={t('E-mail')}
                opcional
                ajuda={t('Com e-mail, o convite fica preso a ele: só essa pessoa consegue usar.')}
                value={email}
                onChangeText={setEmail}
                erro={erroDoEmail}
                keyboardType="email-address"
                inputMode="email"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="off"
              />
              {emailLimpo ? (
                <Interruptor
                  rotulo={t('Enviar também por e-mail')}
                  descricao={
                    enviarPorEmail ? t('Ligado: o link vai também para o e-mail') : t('Desligado')
                  }
                  ligado={enviarPorEmail}
                  aoMudar={setEnviarPorEmail}
                />
              ) : (
                <Texto variante="legenda" cor="textoSuave">
                  {t('Sem e-mail, vale para quem abrir o link primeiro.')}
                </Texto>
              )}
            </CartaoDeVidro>
          </Secao>
        </View>
      </Acordeao>
    </Tela>
  )
}

/** O que o botão vai criar, em uma frase: "Entra como Membro. O link vale 7 dias, para quem abrir primeiro." */
export function resumoDoConvite(
  papel: Papel,
  validade: Validade,
  email: string,
  t: Traduzir = traduzirAgora,
): string {
  const dias = t('1 dia', { n: Number(validade), plural: '{{n}} dias' })
  const para = email ? t('só para {{email}}', { email }) : t('para quem abrir primeiro')
  return t('Entra como {{papel}}. O link vale {{dias}}, {{para}}.', {
    papel: t(NOME_DO_PAPEL[papel]),
    dias,
    para,
  })
}
