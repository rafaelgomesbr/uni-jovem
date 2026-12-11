import { useQuery } from '@tanstack/react-query'
import { NOME_DO_PAPEL, podeCriarComunidade, POLITICAS } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import Constants from 'expo-constants'
import { router, type Href } from 'expo-router'
import { useEffect, useState } from 'react'
import { View } from 'react-native'

import { NOME_DO_APP } from '@/constantes'
import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
import { useIdioma, type Traduzir } from '@/i18n'
import { api } from '@/servicos/api'
import type { Conta } from '@/servicos/contrato'
import { confirmar } from '@/utilidades/confirmar'
import { Acordeao } from '@/ui/Acordeao'
import { Avatar } from '@/ui/Avatar'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { Icone } from '@/ui/Icone'
import { LinhaDeLista, Lista, RECUO_DA_LISTA } from '@/ui/LinhaDeLista'
import { Tela } from '@/ui/Tela'
import { useTema } from '@/ui/tema'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'

import { CabecalhoDeAcordeao } from '../comunidade/CabecalhoDeAcordeao'
import { useDetalheDaComunidade } from '../comunidade/consultas'
import { FolhaDeIdioma, useNomeDaEscolha } from '../idioma/FolhaDeIdioma'
import { useTrocarIdioma } from '../idioma/useTrocarIdioma'
import { MeusMinisterios } from '../ministerios/MeusMinisterios'
import { TelaDoApp } from '../navegacao/TelaDoApp'
import { mensagemDePendencias } from '../offline/avisoAntesDeApagar'
import { useOffline } from '../offline/ProvedorOffline'
import { fotoDaConta } from './imagens'

/**
 * Segurança da conta (Face ID, contas conectadas, código extra ao entrar,
 * aparelhos) é uma tela própria, mantida junto da autenticação.
 */
export const ROTA_DA_SEGURANCA = '/conta/seguranca' satisfies Href

export function versaoDoApp(): string {
  const versao = Constants.expoConfig?.version ?? '0.0.0'
  const variante = (Constants.expoConfig?.extra as { variante?: string } | undefined)?.variante
  return variante && variante !== 'producao' ? `${versao} (${variante})` : versao
}

/**
 * Há transferência de propriedade da plataforma esperando esta pessoa? Mesma
 * chave e rota da tela de transferência; sem resposta (API antiga, sem rede),
 * conta como "não".
 */
function useTransferenciaPendente(ligado: boolean): boolean {
  const consulta = useQuery({
    queryKey: [...CHAVES.eu, 'transferencia'],
    queryFn: () =>
      api
        .get<{ transferencia: unknown }>('/api/v1/eu/transferencia')
        .then((r) => r.transferencia ?? null),
    enabled: ligado,
    retry: false,
  })
  return !!consulta.data
}

/** "Toque de novo para sair" vale por 4 s; depois volta a "Sair" (sem diálogo, sem pressa). */
const SAIR_ARMADO_MS = 4000

/**
 * O que a linha "Comunidades" promete. Desde o acesso por pedido (ADR 0013), a comunidade de cada
 * igreja é criada pela equipe: a linha só diz "criar" a quem de fato pode criar.
 */
function textosDaLinhaComunidades(
  t: Traduzir,
  comunidade: string | undefined,
  criaComunidade: boolean,
): { descricao: string; rotulo: string } {
  if (criaComunidade) {
    return comunidade
      ? {
          descricao: t('{{comunidade}} · trocar, entrar, criar, sair', { comunidade }),
          rotulo: t('Comunidades. Agora em {{comunidade}}. Trocar, entrar, criar ou sair', {
            comunidade,
          }),
        }
      : {
          descricao: t('Entrar ou criar uma comunidade'),
          rotulo: t('Comunidades. Trocar, entrar, criar ou sair'),
        }
  }
  return comunidade
    ? {
        descricao: t('{{comunidade}} · trocar, entrar, sair', { comunidade }),
        rotulo: t('Comunidades. Agora em {{comunidade}}. Trocar, entrar ou sair', { comunidade }),
      }
    : {
        descricao: t('Entrar numa comunidade ou levar para a sua igreja'),
        rotulo: t('Comunidades. Entrar numa comunidade ou levar para a sua igreja'),
      }
}

/**
 * Perfil (D70, UX 3.7 e protótipo da direção A): o cartão da pessoa (abre Editar perfil),
 * seis linhas (Ajustes de notificação, Idioma, Segurança, Privacidade e dados, Comunidades,
 * Ajuda),
 * a Plataforma só para o Criador, "Mais opções" dobrado com o resto (uso sem internet,
 * denunciar) e "Sair", que pede um segundo toque no próprio botão em vez de um diálogo. Nada
 * aparece duas vezes: entrar, criar e sair de comunidade moram na folha "Comunidades"; o
 * versículo, em Ajustes de notificação; as pessoas bloqueadas, em Privacidade e dados. Os
 * módulos da comunidade (avisos, oração, relatórios...) moram na aba Comunidade.
 */
export function TelaPerfil({ naPilha = false }: { naPilha?: boolean }) {
  const { conta, sair, comunidadeAtiva } = useSessao()
  const { t, escolha } = useIdioma()
  const trocarIdioma = useTrocarIdioma()
  const nomeDoIdioma = useNomeDaEscolha(escolha)
  const [escolhendoIdioma, setEscolhendoIdioma] = useState(false)
  const offline = useOffline()
  const idPublico = useDetalheDaComunidade(comunidadeAtiva?.id ?? null).data?.idPublico ?? null
  const transferenciaPendente = useTransferenciaPendente(conta !== null)
  const [saindo, setSaindo] = useState(false)
  const [armado, setArmado] = useState(false)
  // O alerta "Desligado" é de quem administra: para o membro, o código extra é opcional e o aviso só incomoda (D62).
  const administra = comunidadeAtiva?.papel === 'admin' || conta?.criador === true
  // ADR 0013: só promete "criar" a quem pode criar (o Criador, ou todos se a política voltar).
  const criaComunidade =
    conta?.criador === true ||
    podeCriarComunidade(POLITICAS.comunidade, { criador: false, emailConfirmado: true })

  useEffect(() => {
    if (!armado) return
    const fim = setTimeout(() => setArmado(false), SAIR_ARMADO_MS)
    return () => clearTimeout(fim)
  }, [armado])

  if (!conta) return null

  async function sairDeVez() {
    // Sair apaga os dados guardados para uso sem internet: antes, mostra o que não foi enviado.
    const naoEnviadas = await offline.naoEnviadas()
    if (naoEnviadas.length) {
      const ok = await confirmar({
        titulo: t('Sair e apagar o que não foi enviado?'),
        mensagem: mensagemDePendencias(naoEnviadas),
        confirmar: t('Sair e apagar'),
        destrutivo: true,
      })
      if (!ok) {
        setArmado(false)
        return
      }
    }
    setSaindo(true)
    await sair()
    mostrarToast({ texto: t('Você saiu. Seus dados neste aparelho foram apagados.') })
  }

  const funcao = comunidadeAtiva
    ? `${t(NOME_DO_PAPEL[comunidadeAtiva.papel])} · ${comunidadeAtiva.nome}`
    : null
  const conteudo = (
    <>
      <Identidade conta={conta} funcao={funcao} />
      <MeusMinisterios />

      <Cartao lista>
        <Lista>
          <LinhaDeLista
            icone="sino"
            titulo={t('Ajustes de notificação')}
            descricao={t('Encontros, convocações, avisos, versículo')}
            aoPressionar={() => router.push('/notificacoes')}
          />
          {/* D102: o idioma é de cada pessoa e troca o app na hora. O nome escolhido aparece
              no próprio idioma, e o globo, para quem caiu num idioma que não lê. */}
          <LinhaDeLista
            icone="idioma"
            titulo={t('Idioma')}
            descricao={nomeDoIdioma}
            rotuloAcessivel={t('Idioma. {{idioma}}', { idioma: nomeDoIdioma })}
            dica={t('Abre a lista de idiomas')}
            aoPressionar={() => setEscolhendoIdioma(true)}
          />
          <LinhaDeLista
            icone="seguranca"
            titulo={t('Segurança')}
            descricao={t('Código extra, Face ID, aparelhos')}
            {...(conta.doisFatores
              ? { extra: <Chip texto={t('Ligado')} tom="sucesso" /> }
              : administra
                ? { extra: <Chip texto={t('Desligado')} tom="alerta" /> }
                : {})}
            rotuloAcessivel={
              conta.doisFatores
                ? t('Segurança. Código extra ao entrar ligado.')
                : administra
                  ? t('Segurança. Código extra ao entrar desligado.')
                  : t('Segurança.')
            }
            aoPressionar={() => router.push(ROTA_DA_SEGURANCA)}
          />
          <LinhaDeLista
            icone="cadeado"
            titulo={t('Privacidade e dados')}
            descricao={t('Exportar dados, pessoas bloqueadas, excluir a conta')}
            aoPressionar={() => router.push('/privacidade')}
          />
          <LinhaDeLista
            icone="pessoas"
            titulo={t('Comunidades')}
            descricao={textosDaLinhaComunidades(t, comunidadeAtiva?.nome, criaComunidade).descricao}
            rotuloAcessivel={
              textosDaLinhaComunidades(t, comunidadeAtiva?.nome, criaComunidade).rotulo
            }
            aoPressionar={() => router.push('/trocar-comunidade')}
          />
          <LinhaDeLista
            icone="ajuda"
            titulo={t('Ajuda')}
            descricao={t('Primeiros passos, termos, versão, falar com a gente')}
            aoPressionar={() => router.push('/ajuda')}
          />
        </Lista>
      </Cartao>

      {conta.criador || transferenciaPendente ? (
        <Cartao lista>
          <Lista>
            {conta.criador ? (
              <LinhaDeLista
                icone="plataforma"
                titulo={t('Plataforma do Criador')}
                descricao={t('Comunidades, saúde e auditoria')}
                aoPressionar={() => router.push('/plataforma')}
              />
            ) : null}
            <LinhaDeLista
              icone="trocar"
              titulo={t('Transferência de propriedade')}
              descricao={
                transferenciaPendente
                  ? t('Há uma transferência esperando a sua resposta.')
                  : t('Passar a plataforma para outra pessoa.')
              }
              {...(transferenciaPendente
                ? { extra: <Chip texto={t('Pendente')} tom="alerta" /> }
                : {})}
              aoPressionar={() => router.push('/plataforma/transferencia')}
            />
          </Lista>
        </Cartao>
      ) : null}

      <MaisOpcoes
        t={t}
        pendentes={offline.pendentes}
        denunciar={comunidadeAtiva && idPublico ? { idPublico, nome: comunidadeAtiva.nome } : null}
      />

      <View style={{ alignItems: 'center' }}>
        <Botao
          titulo={armado ? t('Toque de novo para sair') : t('Sair')}
          icone="sair"
          variante="destrutivo"
          carregando={saindo}
          desabilitado={saindo}
          {...(armado
            ? {}
            : { dica: t('Você vai precisar entrar de novo, do mesmo jeito que entrou.') })}
          aoPressionar={() => {
            if (!armado) {
              setArmado(true)
              return
            }
            void sairDeVez()
          }}
        />
      </View>
      <Texto variante="apoio" tabular selectable style={{ textAlign: 'center' }}>
        {NOME_DO_APP} {versaoDoApp()}
      </Texto>
      <FolhaDeIdioma
        aberta={escolhendoIdioma}
        aoFechar={() => setEscolhendoIdioma(false)}
        escolha={escolha}
        aoEscolher={trocarIdioma}
      />
    </>
  )

  return naPilha ? (
    <Tela pilha titulo={t('Perfil')}>
      {conteudo}
    </Tela>
  ) : (
    <TelaDoApp titulo={t('Perfil')}>{conteudo}</TelaDoApp>
  )
}

/**
 * "Mais opções", dobrado: o que se usa pouco. O número de itens a enviar fica visível no
 * cabeçalho mesmo fechado, em texto (nada se perde sem a pessoa saber).
 */
function MaisOpcoes({
  t,
  pendentes,
  denunciar,
}: {
  t: Traduzir
  pendentes: number
  denunciar: { idPublico: string; nome: string } | null
}) {
  const aEnviar = t('{{n}} a enviar', { n: pendentes })
  return (
    <Cartao lista>
      <Acordeao
        chave="perfil-mais-opcoes"
        recuo={RECUO_DA_LISTA.texto}
        rotuloRecolhido={
          pendentes
            ? t('Mais opções, {{n}} a enviar. Recolhido, toque para ver.', { n: pendentes })
            : t('Mais opções. Recolhido, toque para ver.')
        }
        rotuloAberto={t('Mais opções. Aberto, toque para recolher.')}
        cabecalho={() => (
          <CabecalhoDeAcordeao
            icone="mais"
            titulo={t('Mais opções')}
            {...(pendentes > 0 ? { extra: <Chip texto={aEnviar} tom="alerta" /> } : {})}
          />
        )}
      >
        {/* Versículo do dia mora em Ajustes de notificação; Pessoas bloqueadas, em Privacidade e
            dados (pedido do dono, 30/11/2026, sem redundância). */}
        <Lista>
          <LinhaDeLista
            icone="sincronizar"
            titulo={t('Uso sem internet')}
            descricao={t('O que está neste aparelho e o que falta enviar')}
            {...(pendentes ? { extra: <Chip texto={aEnviar} tom="alerta" /> } : {})}
            aoPressionar={() => router.push('/pendencias')}
          />
          {denunciar ? (
            <LinhaDeLista
              icone="denuncia"
              titulo={t('Denunciar comunidade')}
              descricao={t('Algo errado em {{comunidade}}? A equipe do app olha', {
                comunidade: denunciar.nome,
              })}
              aoPressionar={() =>
                router.push({
                  pathname: '/denunciar-comunidade',
                  params: { idPublico: denunciar.idPublico, nome: denunciar.nome },
                })
              }
            />
          ) : null}
        </Lista>
      </Acordeao>
    </Cartao>
  )
}

/**
 * O cartão da pessoa (protótipo): avatar, nome, função e comunidade, e e-mail. O cartão
 * inteiro abre "Editar perfil" (foto, nome, e-mail e WhatsApp), e dali se escolhe o avatar:
 * uma porta só para os dados (D62).
 */
function Identidade({ conta, funcao }: { conta: Conta; funcao: string | null }) {
  const { cores } = useTema()
  const { t } = useIdioma()
  return (
    <Cartao
      aoPressionar={() => router.push('/editar-perfil')}
      rotuloAcessivel={
        funcao
          ? t('Editar perfil. {{nome}}, {{funcao}}', { nome: conta.nome, funcao })
          : t('Editar perfil. {{nome}}', { nome: conta.nome })
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e12 }}>
        <Avatar
          nome={conta.nome}
          avatar={conta.avatar ?? null}
          foto={fotoDaConta(conta)}
          proprio
          lado={52}
          decorativo
        />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Texto variante="tituloCartao" accessibilityRole="header" nivel={2}>
            {conta.nome}
          </Texto>
          {funcao ? <Texto variante="apoio">{funcao}</Texto> : null}
        </View>
        <Icone nome="avancar" cor={cores.textoSuave} tamanho={18} />
      </View>
      {/* O e-mail ganha a largura toda do cartão, numa linha só, sem corte (D79): na coluna ao lado
          do avatar ele perdia o fim ("...unijovem.i..."). */}
      <Texto variante="apoio" selectable style={{ marginTop: ESPACO.e8 }}>
        {conta.email}
      </Texto>
    </Cartao>
  )
}
