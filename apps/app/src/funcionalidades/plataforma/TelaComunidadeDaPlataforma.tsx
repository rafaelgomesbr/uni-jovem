import { useQueryClient } from '@tanstack/react-query'
import { ESPACO } from '@uj/tokens'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { NOME_DO_APP } from '@/constantes'
import { CHAVES } from '@/estado/clienteDeConsulta'
import { useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import type {
  ConviteCriado,
  DenunciaDeComunidade,
  EstadoDaComunidade,
  MotivoDaDenunciaDeComunidade,
  ResolucaoDaDenuncia,
} from '@/servicos/contrato'
import { Avatar } from '@/ui/Avatar'
import { Aviso } from '@/ui/Aviso'
import { Botao, BotaoIcone, ParDeBotoes } from '@/ui/Botao'
import { Campo } from '@/ui/Campo'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { AvisoDeFalha, ErroDaTela } from '@/ui/Falha'
import { depoisDeFechar, FolhaNaTela, MenuDeAcoes } from '@/ui/FolhaNaTela'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'
import { confirmar } from '@/utilidades/confirmar'
import { formatarData } from '@/utilidades/formatos'
import { voltarOu } from '@/ui/navegacao'

import { LinkCompartilhavel } from '../comunidade/LinkCompartilhavel'
import { NOME_DO_MOTIVO_DA_DENUNCIA } from '../entrada/TelaDenunciarComunidade'
import {
  CHIP_DO_ESTADO_DA_COMUNIDADE,
  NOME_CURTO_DO_ESTADO_DA_COMUNIDADE,
  NOME_DO_ESTADO_DA_COMUNIDADE,
} from '../comunidade/nomes'
import { useAcaoDePlataforma } from './acaoDePlataforma'
import {
  atualizarNasListas,
  useComunidadeDaPlataforma,
  useDenunciasDeComunidade,
  type ComunidadeNaPlataforma,
} from './consultas'
import {
  exigeProvaDeSegundoFator,
  PedidoDeCodigo,
  ProvaDeSegundoFator,
} from './ProvaDeSegundoFator'

const MINIMO_DO_MOTIVO = 10
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

interface Mudanca {
  estado: EstadoDaComunidade
  confirmacaoNome?: string
  /** O que aparece quando dá certo. */
  feito: string
}

export function TelaComunidadeDaPlataforma() {
  const { comunidadeId } = useLocalSearchParams<{ comunidadeId: string }>()
  const { lista: comunidades, comunidade } = useComunidadeDaPlataforma(comunidadeId ?? '')
  const { t } = useIdioma()

  if (comunidade) return <CicloDeVida comunidade={comunidade} />
  if (exigeProvaDeSegundoFator(comunidades.error)) {
    return (
      <Tela pilha titulo={t('Comunidade')}>
        <ProvaDeSegundoFator
          motivo={t('Para abrir a comunidade')}
          aoConfirmar={() => void comunidades.refetch()}
        />
      </Tela>
    )
  }
  if (comunidades.isPending) {
    return (
      <Tela pilha titulo={t('Comunidade')}>
        <Esqueleto rotulo={t('Carregando a comunidade')}>
          <CartaoDeEsqueleto titulo />
          <CartaoDeEsqueleto />
        </Esqueleto>
      </Tela>
    )
  }
  if (comunidades.error) {
    return (
      <Tela pilha titulo={t('Comunidade')}>
        <ErroDaTela erro={comunidades.error} aoTentarDeNovo={() => void comunidades.refetch()} />
      </Tela>
    )
  }
  return (
    <Tela pilha titulo={t('Comunidade')}>
      <EstadoVazio
        icone="plataforma"
        titulo={t('Comunidade não encontrada')}
        descricao={t('Ela pode ter sido excluída. Abra pela lista da Plataforma.')}
        acao={{
          titulo: t('Voltar para a Plataforma'),
          aoPressionar: () => voltarOu('/plataforma'),
        }}
      />
    </Tela>
  )
}

/**
 * Comunidade da plataforma (3.6.3 e ADR 0007): a identidade, o selo e
 * "Verificar comunidade" (sem o código do autenticador: não destrói nada e
 * fica na auditoria), os números em cartão lista, as denúncias com
 * "Resolver" e "Mais ações" numa folha (Suspender, Reativar, Nomear
 * administrador, Arquivar e, por último, "Agendar exclusão" em vermelho).
 * Essas ações pedem confirmação e o código do autenticador.
 */
function CicloDeVida({ comunidade }: { comunidade: ComunidadeNaPlataforma }) {
  const { t, idioma } = useIdioma()
  const consultas = useQueryClient()
  const [menu, setMenu] = useState(false)
  const [folha, setFolha] = useState<'exclusao' | 'intervencao' | null>(null)
  const nome = comunidade.nome

  const mudar = useAcaoDePlataforma<unknown, Mudanca>({
    mutationFn: ({ estado, confirmacaoNome }) =>
      api.patch(`/api/v1/plataforma/comunidades/${comunidade.id}/estado`, {
        estado,
        ...(confirmacaoNome ? { confirmacaoNome } : {}),
      }),
    onSuccess: async (_r, m) => {
      mostrarToast({ texto: m.feito })
      atualizarNasListas(consultas, comunidade.id, { estado: m.estado })
      await consultas.invalidateQueries({ queryKey: CHAVES.plataforma })
    },
  })

  async function pedir(m: Mudanca, titulo: string, mensagem: string, rotulo: string) {
    const ok = await confirmar({ titulo, mensagem, confirmar: rotulo, destrutivo: true })
    if (ok) mudar.executar(m)
  }

  const ativa = comunidade.estado === 'ativa'
  const semAdmin = comunidade.adminsAtivos === 0
  const estado = t(NOME_CURTO_DO_ESTADO_DA_COMUNIDADE[comunidade.estado])

  return (
    <Tela
      pilha
      titulo={nome}
      descricao={t('Plataforma')}
      acoes={
        <BotaoIcone
          icone="maisAcoes"
          rotulo={t('Mais ações')}
          circular
          aoPressionar={() => setMenu(true)}
        />
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e16 }}>
        <Avatar nome={nome} cor={comunidade.cor} tamanho="comunidade" decorativo />
        <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: ESPACO.e8 }}>
          <Chip texto={estado} tom={CHIP_DO_ESTADO_DA_COMUNIDADE[comunidade.estado].tom} />
          {semAdmin ? <Chip texto={t('Sem admin')} tom="alerta" /> : null}
        </View>
      </View>

      {comunidade.exclusaoAgendadaPara ? (
        <Aviso tipo="alerta" titulo={t('Exclusão agendada')}>
          {t(
            'Os dados serão apagados em {{data}}. Até lá, dá para cancelar reativando a comunidade, em Mais ações.',
            { data: formatarData(comunidade.exclusaoAgendadaPara, idioma) },
          )}
        </Aviso>
      ) : null}
      {mudar.erro ? <AvisoDeFalha erro={mudar.erro} titulo={t('A situação não mudou')} /> : null}

      <Verificacao comunidade={comunidade} />

      <CartaoDeVidro sobrancelha={t('Em números')} lista>
        <Lista>
          <LinhaDeLista
            icone="pessoas"
            titulo={t('Pessoas ativas')}
            valor={String(comunidade.membrosAtivos)}
          />
          <LinhaDeLista
            icone="chave"
            titulo={t('Na administração')}
            {...(semAdmin
              ? { extra: <Chip texto={t('Sem admin')} tom="alerta" /> }
              : { valor: String(comunidade.adminsAtivos) })}
          />
          <LinhaDeLista
            icone="plataforma"
            titulo={t('Situação')}
            descricao={t(NOME_DO_ESTADO_DA_COMUNIDADE[comunidade.estado])}
          />
          {comunidade.cidade ? (
            <LinhaDeLista icone="local" titulo={t('Cidade')} descricao={comunidade.cidade} />
          ) : null}
          {comunidade.criador ? (
            <LinhaDeLista
              icone="pessoa"
              titulo={t('Quem criou')}
              descricao={`${comunidade.criador.nome}${comunidade.criador.email ? ` (${comunidade.criador.email})` : ''}`}
            />
          ) : null}
          {comunidade.criadoEm ? (
            <LinhaDeLista
              icone="calendario"
              titulo={t('Criada em')}
              valor={formatarData(comunidade.criadoEm, idioma)}
            />
          ) : null}
        </Lista>
      </CartaoDeVidro>

      <DenunciasDaComunidade comunidadeId={comunidade.id} />

      <Intervencao
        comunidade={comunidade}
        aberta={folha === 'intervencao'}
        aoFechar={() => setFolha(null)}
      />

      <FolhaNaTela
        aberta={folha === 'exclusao'}
        titulo={t('Agendar exclusão')}
        aoFechar={() => setFolha(null)}
      >
        <AgendarExclusao
          nome={nome}
          executando={mudar.executando && mudar.variaveis?.estado === 'exclusao_agendada'}
          aoConfirmar={(confirmacaoNome) => {
            // A folha sai antes: a confirmação e o pedido do código abrem por cima da tela.
            setFolha(null)
            depoisDeFechar(
              () =>
                void pedir(
                  {
                    estado: 'exclusao_agendada',
                    confirmacaoNome,
                    feito: t('Exclusão de {{nome}} agendada para daqui a 30 dias.', { nome }),
                  },
                  t('Agendar a exclusão de {{nome}}?', { nome }),
                  t('Os dados serão apagados em 30 dias. Até lá, dá para cancelar reativando.'),
                  t('Agendar exclusão'),
                ),
            )
          }}
        />
      </FolhaNaTela>

      <MenuDeAcoes
        aberto={menu}
        titulo={t('Mais ações')}
        aoFechar={() => setMenu(false)}
        acoes={[
          ativa && {
            titulo: t('Suspender'),
            icone: 'pausar',
            descricao: t('Todo mundo consulta, ninguém altera'),
            aoPressionar: () =>
              void pedir(
                { estado: 'suspensa', feito: t('{{nome}} foi suspensa.', { nome }) },
                t('Suspender {{nome}}?', { nome }),
                t(
                  'A comunidade fica somente leitura e para de enviar notificações. Dá para reativar depois.',
                ),
                t('Suspender'),
              ),
          },
          !ativa && {
            titulo:
              comunidade.estado === 'exclusao_agendada'
                ? t('Cancelar a exclusão e reativar')
                : t('Reativar'),
            icone: 'repetir',
            aoPressionar: () =>
              void pedir(
                { estado: 'ativa', feito: t('{{nome}} está ativa de novo.', { nome }) },
                t('Reativar {{nome}}?', { nome }),
                comunidade.estado === 'exclusao_agendada'
                  ? t('A exclusão é cancelada e a comunidade volta a funcionar normalmente.')
                  : t('A comunidade volta a funcionar normalmente para todos.'),
                t('Reativar'),
              ),
          },
          {
            titulo: t('Nomear administrador'),
            icone: 'convidar',
            descricao: t('Convite de administrador, com motivo na auditoria'),
            aoPressionar: () => setFolha('intervencao'),
          },
          ativa && {
            titulo: t('Arquivar'),
            icone: 'guardadoNoAparelho',
            descricao: t('Some para os membros; só a exportação continua'),
            aoPressionar: () =>
              void pedir(
                { estado: 'arquivada', feito: t('{{nome}} foi arquivada.', { nome }) },
                t('Arquivar {{nome}}?', { nome }),
                t(
                  'A comunidade some para os membros; só a exportação continua disponível. Dá para reativar depois.',
                ),
                t('Arquivar'),
              ),
          },
          comunidade.estado !== 'exclusao_agendada' && {
            titulo: t('Agendar exclusão'),
            icone: 'excluir',
            descricao: t('Os dados são apagados depois de 30 dias'),
            destrutiva: true,
            aoPressionar: () => setFolha('exclusao'),
          },
        ]}
      />

      <PedidoDeCodigo prova={mudar.prova} motivo={t('Para mudar a situação da comunidade')} />
    </Tela>
  )
}

/** Folha "Agendar exclusão": digitar o nome libera o destrutivo cheio. */
function AgendarExclusao({
  nome,
  executando,
  aoConfirmar,
}: {
  nome: string
  executando: boolean
  aoConfirmar: (confirmacaoNome: string) => void
}) {
  const { t } = useIdioma()
  const [digitado, setDigitado] = useState('')
  const confere = digitado.trim() === nome
  return (
    <>
      <Aviso tipo="alerta" titulo={t('Depois de 30 dias, não dá para voltar')}>
        {t(
          'Todos os dados de {{nome}} são apagados. Uma exportação é gerada antes para a administração. Até lá, dá para cancelar.',
          { nome },
        )}
      </Aviso>
      <Campo
        rotulo={t('Para confirmar, digite o nome: {{nome}}', { nome })}
        value={digitado}
        onChangeText={setDigitado}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
      />
      <Botao
        titulo={t('Agendar exclusão')}
        rotuloAcessivel={t('Agendar exclusão de {{nome}}', { nome })}
        tamanho="grande"
        variante="destrutivoCheio"
        larguraTotal
        desabilitado={!confere}
        motivo={t('Digite o nome exato da comunidade para liberar.')}
        carregando={executando}
        aoPressionar={() => aoConfirmar(digitado.trim())}
      />
    </>
  )
}

interface PedidoDeIntervencao {
  email: string | null
  motivo: string
}

/**
 * Intervenção: convite de administrador numa comunidade (ex.: ficou sem
 * admin), numa folha. Motivo obrigatório; fica na auditoria da comunidade.
 * O link aparece no cartão de destaque da tela.
 */
function Intervencao({
  comunidade,
  aberta,
  aoFechar,
}: {
  comunidade: ComunidadeNaPlataforma
  aberta: boolean
  aoFechar: () => void
}) {
  const { t } = useIdioma()
  const [motivo, setMotivo] = useState('')
  const [email, setEmail] = useState('')
  const [erroDoMotivo, setErroDoMotivo] = useState<string | null>(null)
  const [erroDoEmail, setErroDoEmail] = useState<string | null>(null)

  const convidar = useAcaoDePlataforma<ConviteCriado, PedidoDeIntervencao>({
    mutationFn: (p) =>
      api.post<ConviteCriado>(`/api/v1/plataforma/comunidades/${comunidade.id}/convites`, {
        motivo: p.motivo,
        ...(p.email ? { email: p.email } : {}),
      }),
  })

  function enviar() {
    const m = motivo.trim()
    const e = email.trim().toLowerCase()
    const motivoOk = m.length >= MINIMO_DO_MOTIVO
    const emailOk = !e || EMAIL.test(e)
    setErroDoMotivo(
      motivoOk
        ? null
        : t('Explique o motivo (pelo menos {{n}} caracteres).', { n: MINIMO_DO_MOTIVO }),
    )
    setErroDoEmail(
      emailOk ? null : t('Confira o e-mail: ele precisa ter o formato nome@exemplo.com.'),
    )
    if (!motivoOk || !emailOk) return
    // A folha sai antes: o pedido do código e o link aparecem por cima da tela.
    aoFechar()
    depoisDeFechar(() => convidar.executar({ motivo: m, email: e || null }))
  }

  return (
    <>
      {convidar.erro ? (
        <AvisoDeFalha erro={convidar.erro} titulo={t('O convite não foi gerado')} />
      ) : null}
      {convidar.dados ? (
        <>
          <LinkCompartilhavel
            titulo={t('Convite de administrador de {{comunidade}}', {
              comunidade: comunidade.nome,
            })}
            papel={t('Administrador')}
            link={convidar.dados.link}
            expiraEm={convidar.dados.expiraEm}
            emailDestino={convidar.variaveis?.email ?? null}
            mostrarQr
            mensagem={t(
              'Você foi convidado para administrar {{comunidade}} no {{app}}. Abra o link para aceitar:',
              { comunidade: comunidade.nome, app: NOME_DO_APP },
            )}
          />
          <Botao
            titulo={t('Fazer outra intervenção')}
            variante="terciario"
            alinhado
            aoPressionar={() => {
              convidar.reiniciar()
              setMotivo('')
              setEmail('')
            }}
          />
        </>
      ) : null}
      <FolhaNaTela aberta={aberta} titulo={t('Nomear administrador')} aoFechar={aoFechar}>
        <Campo
          rotulo={t('Motivo da intervenção')}
          ajuda={t('Fica registrado na auditoria da comunidade.')}
          value={motivo}
          onChangeText={setMotivo}
          erro={erroDoMotivo}
          multiline
          maxLength={500}
        />
        <Campo
          rotulo={t('E-mail de quem vai administrar')}
          opcional
          ajuda={t('Com e-mail, só essa pessoa consegue usar o convite.')}
          value={email}
          onChangeText={setEmail}
          erro={erroDoEmail}
          keyboardType="email-address"
          inputMode="email"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
        />
        <Botao
          titulo={t('Gerar convite')}
          rotuloAcessivel={t('Gerar convite de administrador')}
          tamanho="grande"
          larguraTotal
          carregando={convidar.executando}
          aoPressionar={enviar}
        />
      </FolhaNaTela>
      <PedidoDeCodigo prova={convidar.prova} motivo={t('Para intervir na comunidade')} />
    </>
  )
}

/**
 * Selo da comunidade (ADR 0007). Verificar tira os limites da comunidade
 * nova; remover a verificação volta os limites sem apagar nada. Nenhum dos
 * dois pede o código do autenticador (se a API pedir, a folha do código abre).
 */
function Verificacao({ comunidade }: { comunidade: ComunidadeNaPlataforma }) {
  const { t } = useIdioma()
  const consultas = useQueryClient()
  const verificada = comunidade.verificacao === 'verificada'
  const nome = comunidade.nome
  const mudar = useAcaoDePlataforma<unknown, 'verificar' | 'desverificar'>({
    mutationFn: (acao) => api.post(`/api/v1/plataforma/comunidades/${comunidade.id}/${acao}`),
    onSuccess: async (_r, acao) => {
      mostrarToast({
        texto:
          acao === 'verificar'
            ? t('{{nome}} foi verificada.', { nome })
            : t('{{nome}} voltou a ser nova.', { nome }),
      })
      atualizarNasListas(consultas, comunidade.id, {
        verificacao: acao === 'verificar' ? 'verificada' : 'nova',
      })
      await consultas.invalidateQueries({ queryKey: CHAVES.plataforma })
    },
  })

  async function remover() {
    const ok = await confirmar({
      titulo: t('Remover a verificação de {{nome}}?', { nome }),
      mensagem: t(
        'O selo some e os limites de comunidade nova voltam (até 30 pessoas). Nada é apagado.',
      ),
      confirmar: t('Remover verificação'),
      destrutivo: true,
    })
    if (ok) mudar.executar('desverificar')
  }

  if (comunidade.verificacao === undefined) return null
  return (
    <CartaoDeVidro
      sobrancelha={t('Verificação')}
      extra={
        verificada ? (
          <Chip texto={t('Verificada')} tom="sucesso" icone="confirmado" />
        ) : (
          <Chip texto={t('Nova')} tom="neutro" />
        )
      }
      acoes={
        <View style={{ alignItems: 'flex-start' }}>
          {verificada ? (
            <Botao
              titulo={t('Remover verificação')}
              variante="destrutivo"
              carregando={mudar.executando}
              aoPressionar={() => void remover()}
            />
          ) : (
            <Botao
              titulo={t('Verificar comunidade')}
              icone="confirmado"
              carregando={mudar.executando}
              aoPressionar={() => mudar.executar('verificar')}
            />
          )}
        </View>
      }
    >
      <Texto variante="corpo" cor="textoSuave">
        {verificada
          ? t('Tem o selo "Verificada" na busca e não tem os limites de comunidade nova.')
          : t(
              'Comunidade nova: até 30 pessoas e sem página pública de inscrição. Verifique depois de conferir que ela existe.',
            )}
      </Texto>
      {mudar.erro ? <AvisoDeFalha erro={mudar.erro} titulo={t('A verificação não mudou')} /> : null}
      <PedidoDeCodigo prova={mudar.prova} motivo={t('Para mudar a verificação')} />
    </CartaoDeVidro>
  )
}

/** Denúncias abertas desta comunidade, da mais nova para a mais antiga, com "Resolver". */
function DenunciasDaComunidade({ comunidadeId }: { comunidadeId: string }) {
  const { t, idioma } = useIdioma()
  const consultas = useQueryClient()
  const denuncias = useDenunciasDeComunidade()
  const resolver = useAcaoDePlataforma<unknown, { id: string; estado: ResolucaoDaDenuncia }>({
    mutationFn: ({ id, estado }) =>
      api.post(`/api/v1/plataforma/denuncias-de-comunidade/${id}/resolver`, { estado }),
    onSuccess: async (_r, { estado }) => {
      mostrarToast({
        texto:
          estado === 'procedente'
            ? t('Denúncia resolvida: procede.')
            : t('Denúncia resolvida: não procede.'),
      })
      await Promise.all([
        consultas.invalidateQueries({ queryKey: CHAVES.denunciasDeComunidade }),
        consultas.invalidateQueries({ queryKey: CHAVES.plataforma }),
      ])
    },
  })

  if (denuncias.isPending) {
    return (
      <Esqueleto rotulo={t('Carregando as denúncias')}>
        <CartaoDeEsqueleto />
      </Esqueleto>
    )
  }
  if (denuncias.error) {
    return (
      <AvisoDeFalha
        erro={denuncias.error}
        titulo={t('As denúncias não carregaram')}
        aoTentarDeNovo={() => void denuncias.refetch()}
      />
    )
  }
  const abertas = denuncias.data
    .filter((d) => d.comunidade.id === comunidadeId && d.estado === 'aberta')
    .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))
  return (
    <Secao titulo={t('Denúncias')}>
      {abertas.length === 0 ? (
        <Texto variante="corpo" cor="textoSuave">
          {t('Nenhuma denúncia aberta.')}
        </Texto>
      ) : (
        <View style={{ gap: ESPACO.e12 }}>
          {resolver.erro ? (
            <AvisoDeFalha erro={resolver.erro} titulo={t('A denúncia não foi resolvida')} />
          ) : null}
          {abertas.map((d: DenunciaDeComunidade) => (
            <CartaoDeVidro
              key={d.id}
              opaco
              titulo={
                d.motivo in NOME_DO_MOTIVO_DA_DENUNCIA
                  ? t(NOME_DO_MOTIVO_DA_DENUNCIA[d.motivo as MotivoDaDenunciaDeComunidade])
                  : t('Denúncia')
              }
              acoes={
                <View style={{ gap: ESPACO.e8 }}>
                  <Texto variante="rotulo" cor="textoSuave">
                    {t('Resolver:')}
                  </Texto>
                  <ParDeBotoes>
                    <Botao
                      titulo={t('Não procede')}
                      rotuloAcessivel={t('Resolver a denúncia de {{data}}: não procede', {
                        data: formatarData(d.criadoEm, idioma),
                      })}
                      variante="secundario"
                      carregando={
                        resolver.executando &&
                        resolver.variaveis?.id === d.id &&
                        resolver.variaveis.estado === 'improcedente'
                      }
                      desabilitado={resolver.executando}
                      aoPressionar={() => resolver.executar({ id: d.id, estado: 'improcedente' })}
                    />
                    <Botao
                      titulo={t('Procede')}
                      rotuloAcessivel={t('Resolver a denúncia de {{data}}: procede', {
                        data: formatarData(d.criadoEm, idioma),
                      })}
                      variante="secundario"
                      carregando={
                        resolver.executando &&
                        resolver.variaveis?.id === d.id &&
                        resolver.variaveis.estado === 'procedente'
                      }
                      desabilitado={resolver.executando}
                      aoPressionar={() => resolver.executar({ id: d.id, estado: 'procedente' })}
                    />
                  </ParDeBotoes>
                </View>
              }
            >
              <Texto variante="meta" cor="textoSuave">
                {t('Recebida em {{data}}', { data: formatarData(d.criadoEm, idioma) })}
              </Texto>
              {d.detalhe ? <Texto variante="corpo">{d.detalhe}</Texto> : null}
            </CartaoDeVidro>
          ))}
        </View>
      )}
      <PedidoDeCodigo prova={resolver.prova} motivo={t('Para resolver a denúncia')} />
    </Secao>
  )
}
