import { useMutation, useQueryClient } from '@tanstack/react-query'
import { NOME_DO_PAPEL, PAPEIS, podeConcederPapel, type Papel } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { router, useLocalSearchParams } from 'expo-router'
import { View } from 'react-native'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import type { ComunidadeDoVinculo, Membro } from '@/servicos/contrato'
import { participacoesAtivas, participacoesGuardadas } from '@/servicos/contratoDasPontas'
import type { MinisterioDaPessoa } from '@/servicos/contratoDosMinisterios'
import { ehErroDaApi } from '@/servicos/erros'
import { Avatar } from '@/ui/Avatar'
import { Aviso } from '@/ui/Aviso'
import { Botao, BotaoIcone } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { AvisoDeFalha, ErroDaTela } from '@/ui/Falha'
import { Interruptor } from '@/ui/Interruptor'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { ListaDeOpcoes } from '@/ui/ListaDeOpcoes'
import { Secao } from '@/ui/Secao'
import { Tela } from '@/ui/Tela'
import { mostrarToast } from '@/ui/Toast'
import { abrirLink, copiarTexto } from '@/utilidades/compartilhar'
import { confirmar } from '@/utilidades/confirmar'
import { voltarOu } from '@/ui/navegacao'

import { FrequenciaNaFicha } from '../frequencia/FrequenciaNaFicha'
import { usePermissoesDaFrequencia } from '../frequencia/permissoes'
import { chamadasDosMinisterios, useInvalidarMinisterios } from '../ministerios/consultas'
import { EXPLICACAO_DO_BLOQUEIO, useBloquear } from '../denuncias/bloqueios'
import { SemComunidade } from '../navegacao/SemComunidade'
import { fotoDoMembro } from '../perfil/imagens'
import { useMembros, usePerfilDaPessoa } from './consultas'
import { fraseDaPessoa, ServeESabe } from './ServeESabe'
import {
  emOrdemDeLideranca,
  mensagemDaDesativacao,
  mensagemDaRemocao,
  ministeriosQueLidera,
  textoDaLiderancaQueFica,
  textoDaVoltaAosMinisterios,
} from './ministeriosDaPessoa'
import { CHIP_DO_ESTADO_DO_VINCULO, DESCRICAO_DO_PAPEL, NOME_DO_ESTADO_DO_VINCULO } from './nomes'
import { usePode, usePodeEmAlgumMinisterio } from './permissoes'

export function TelaMembro() {
  const { t } = useIdioma()
  const { vinculoId } = useLocalSearchParams<{ vinculoId: string }>()
  const { comunidadeAtiva } = useSessao()
  const membros = useMembros(comunidadeAtiva?.id ?? null)
  const membro = membros.data?.find((m) => m.vinculoId === vinculoId)

  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo={t('Pessoa')}>
        <SemComunidade oQue={t('as pessoas')} />
      </Tela>
    )
  }
  if (membros.isPending) {
    return (
      <Tela pilha titulo={t('Pessoa')}>
        <Esqueleto rotulo={t('Carregando a pessoa')}>
          <CartaoDeEsqueleto titulo />
          <CartaoDeEsqueleto />
        </Esqueleto>
      </Tela>
    )
  }
  if (membros.error) {
    return (
      <Tela pilha titulo={t('Pessoa')}>
        <ErroDaTela erro={membros.error} aoTentarDeNovo={() => void membros.refetch()} />
      </Tela>
    )
  }
  if (!membro) {
    return (
      <Tela pilha titulo={t('Pessoa')}>
        <EstadoVazio
          icone="comunidade"
          titulo={t('Pessoa não encontrada')}
          descricao={t('Ela pode ter saído da comunidade.')}
          acao={{
            titulo: t('Voltar para a Comunidade'),
            aoPressionar: () => voltarOu('/comunidade'),
          }}
        />
      </Tela>
    )
  }
  return <EditarMembro membro={membro} todas={membros.data} comunidade={comunidadeAtiva} />
}

interface Alteracao {
  corpo: { papel?: Papel; estado?: Membro['estado']; equipeDeOracao?: boolean }
  /** O que aparece (e é anunciado) quando dá certo. */
  feito: string
}

/**
 * "Uma pessoa" (versão C, D135): o nome, o papel e o que lidera numa frase; "Chamar para servir"
 * para quem monta escalas; "Serve em" (os próximos 60 dias) e "Sabe fazer"; para a organização, o
 * contato, "Dias em que não pode" e "O que {nome} pode fazer no app" (muda ao tocar, com
 * confirmação); os ministérios, a frequência, a equipe de oração e a situação, com "Tirar da
 * comunidade". Quem não gerencia pessoas pode bloquear (esconde dela os pedidos e sugestões).
 */
function EditarMembro({
  membro,
  todas,
  comunidade,
}: {
  membro: Membro
  /** Todas as pessoas: para saber se ela é a única líder de algum ministério. */
  todas: readonly Membro[]
  comunidade: ComunidadeDoVinculo
}) {
  const { t, idioma } = useIdioma()
  const pode = usePode()
  const { verFrequenciaDe } = usePermissoesDaFrequencia()
  const { conta } = useSessao()
  const consultas = useQueryClient()
  const invalidarMinisterios = useInvalidarMinisterios(comunidade.id)
  const podeEmAlgum = usePodeEmAlgumMinisterio()
  const perfil = usePerfilDaPessoa(comunidade.id, membro.vinculoId)
  const bloquear = useBloquear(comunidade.id)
  const nome = membro.nome
  const ehVoce = membro.contaId === conta?.id

  const alterar = useMutation({
    mutationFn: (a: Alteracao) =>
      api.patch(`/api/v1/c/${comunidade.id}/membros/${membro.vinculoId}`, a.corpo),
    onSuccess: async (_r, a) => {
      mostrarToast({ texto: a.feito })
      await consultas.invalidateQueries({ queryKey: CHAVES.membros(comunidade.id) })
      // Remover tira dos ministérios; desativar e reativar mudam quem aparece neles.
      if (a.corpo.estado) await invalidarMinisterios()
      // Sem esperar a pergunta: o Salvar já terminou.
      if (a.corpo.papel === 'membro') void oferecerTirarLiderancas()
    },
  })

  // Tirar as lideranças de uma vez, quando ela deixa de organizar (cada ministério é uma chamada).
  const tirarLiderancas = useMutation({
    mutationFn: async (ids: readonly string[]) => {
      for (const id of ids) {
        await chamadasDosMinisterios.tirarLider(comunidade.id, id, membro.vinculoId)
      }
    },
    onSuccess: () =>
      mostrarToast({ texto: t('{{nome}} não lidera mais nenhum ministério.', { nome }) }),
    onSettled: () => invalidarMinisterios(),
  })

  /**
   * Organizador que volta a ser membro continua líder dos ministérios dele (a liderança não é
   * papel) e segue organizando os encontros deles. A pessoa que mudou o papel decide na hora.
   */
  async function oferecerTirarLiderancas() {
    const lidera = ministeriosQueLidera(membro)
    const texto = textoDaLiderancaQueFica(membro, t)
    if (lidera.length === 0 || !texto) return
    const ok = await confirmar({
      titulo: t('Tirar também as lideranças?'),
      mensagem: `${texto} ${t(
        'Quer tirar essa liderança também? {{nome}} continua no ministério como membro.',
        {
          nome,
          n: lidera.length,
          plural:
            'Quer tirar essas lideranças também? {{nome}} continua no ministério como membro.',
        },
      )}`,
      confirmar: lidera.length === 1 ? t('Tirar a liderança') : t('Tirar as lideranças'),
      cancelar: t('Manter líder'),
      destrutivo: true,
    })
    if (ok) tirarLiderancas.mutate(lidera.map((m) => m.id))
  }

  async function pedir(
    a: Alteracao,
    titulo: string,
    mensagem: string,
    rotulo: string,
    destrutivo: boolean,
  ) {
    const ok = await confirmar({ titulo, mensagem, confirmar: rotulo, destrutivo })
    if (ok) alterar.mutate(a)
  }

  // Só os papéis que eu posso conceder; se o papel atual dela está acima, nem mostro.
  const podeMudarPapel =
    pode('vinculo', 'alterar_papel') &&
    !ehVoce &&
    podeConcederPapel(comunidade.papel, membro.papel) &&
    membro.estado === 'ativo'
  const verContato = pode('vinculo', 'ver_contato')
  const ultimoAdmin = ehErroDaApi(alterar.error, 'ultimo_admin')
  const oracao = membro.designacoes.includes('equipe_oracao')
  const whatsapp = membro.whatsapp?.replace(/\D/g, '') ?? ''

  function mudarPapel(papel: Papel) {
    if (papel === membro.papel) return
    const liderancaQueFica = papel === 'membro' ? textoDaLiderancaQueFica(membro, t) : null
    const novo = t(NOME_DO_PAPEL[papel])
    void pedir(
      { corpo: { papel }, feito: t('{{nome}} agora é {{papel}}.', { nome, papel: novo }) },
      t('Mudar o papel de {{nome}}?', { nome }),
      t('{{nome}} passa de {{antes}} para {{depois}} em {{comunidade}}.', {
        nome,
        antes: t(NOME_DO_PAPEL[membro.papel]),
        depois: novo,
        comunidade: comunidade.nome,
      }) + (liderancaQueFica ? ` ${liderancaQueFica}` : ''),
      t('Tornar {{papel}}', { papel: novo }),
      false,
    )
  }

  async function pedirBloqueio() {
    const ok = await confirmar({
      titulo: t('Bloquear {{nome}}?', { nome }),
      mensagem: t(EXPLICACAO_DO_BLOQUEIO),
      confirmar: t('Bloquear'),
      destrutivo: true,
    })
    if (!ok) return
    bloquear.mutate(
      { vinculoId: membro.vinculoId },
      { onSuccess: (r) => mostrarToast({ texto: r.mensagem }) },
    )
  }

  const chamar = podeEmAlgum('escala', 'atribuir') && membro.estado === 'ativo'
  const gerencia = pode('vinculo', 'desativar') || pode('vinculo', 'alterar_papel')
  const primeiro = nome.split(' ')[0] ?? nome

  return (
    <Tela pilha titulo={nome} descricao={fraseDaPessoa(membro, t, idioma)}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e16 }}>
        <Avatar
          nome={nome}
          avatar={membro.avatar ?? null}
          foto={fotoDoMembro(comunidade.id, membro)}
          tamanho="perfil"
          decorativo
        />
        <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: ESPACO.e8 }}>
          {/* O papel já está na linha embaixo do nome (D98): o chip só diz o que é exceção. */}
          {membro.estado !== 'ativo' ? (
            <Chip
              texto={t(NOME_DO_ESTADO_DO_VINCULO[membro.estado])}
              tom={CHIP_DO_ESTADO_DO_VINCULO[membro.estado].tom}
            />
          ) : null}
          {oracao ? <Chip texto={t('Oração')} tom="neutro" /> : null}
        </View>
      </View>
      {chamar && !ehVoce ? (
        <Botao
          titulo={t('Chamar para servir')}
          tamanho="grande"
          larguraTotal
          aoPressionar={() =>
            router.push({ pathname: '/chamar', params: { pessoa: membro.vinculoId } })
          }
        />
      ) : null}
      <ServeESabe perfil={perfil} nome={primeiro} mostrarDias={chamar && !ehVoce} />

      {ultimoAdmin ? (
        <Aviso tipo="alerta" titulo={t('A comunidade precisa de um administrador')} anunciar>
          {t(
            '{{nome}} é a única pessoa administradora ativa de {{comunidade}}. Antes de mudar o papel ou tirar essa pessoa, torne outra pessoa administradora.',
            { nome, comunidade: comunidade.nome },
          )}
        </Aviso>
      ) : alterar.error ? (
        <AvisoDeFalha erro={alterar.error} titulo={t('A mudança não foi salva')} />
      ) : null}

      {verContato && (membro.email || membro.whatsapp) ? (
        <Cartao sobrancelha={t('Contato')} lista>
          <Lista>
            {membro.email ? (
              <LinhaDeLista
                icone="email"
                titulo={membro.email}
                extra={
                  <BotaoIcone
                    icone="copiar"
                    rotulo={t('Copiar o e-mail')}
                    aoPressionar={async () => {
                      const ok = await copiarTexto(membro.email!)
                      mostrarToast(
                        ok
                          ? { texto: t('E-mail copiado.') }
                          : { texto: t('Não foi possível copiar.'), tipo: 'erro' },
                      )
                    }}
                  />
                }
              />
            ) : null}
            {membro.whatsapp ? (
              <LinhaDeLista
                icone="aparelho"
                titulo={membro.whatsapp}
                descricao={t('WhatsApp')}
                extra={
                  <BotaoIcone
                    icone="externo"
                    rotulo={t('Abrir o WhatsApp')}
                    aoPressionar={() => void abrirLink(`https://wa.me/${whatsapp}`)}
                  />
                }
              />
            ) : null}
          </Lista>
        </Cartao>
      ) : null}

      <MinisteriosDaPessoa membro={membro} />

      {/* F23: a organização, quem lidera um ministério dela e a própria pessoa. */}
      {verFrequenciaDe(membro, ehVoce) ? (
        <FrequenciaNaFicha
          comunidadeId={comunidade.id}
          vinculoId={membro.vinculoId}
          ehVoce={ehVoce}
        />
      ) : null}

      {tirarLiderancas.error ? (
        <AvisoDeFalha erro={tirarLiderancas.error} titulo={t('A liderança não foi tirada')} />
      ) : null}

      {podeMudarPapel ? (
        <ListaDeOpcoes
          rotulo={t('O que {{nome}} pode fazer no app', { nome: primeiro })}
          valor={membro.papel}
          aoMudar={mudarPapel}
          opcoes={PAPEIS.map((p) => {
            const permitido = podeConcederPapel(comunidade.papel, p)
            return {
              valor: p,
              rotulo: t(NOME_DO_PAPEL[p]),
              descricao: permitido
                ? t(DESCRICAO_DO_PAPEL[p])
                : t('Acima do seu papel: você só concede papéis até o seu nível.'),
              desabilitada: !permitido || alterar.isPending,
            }
          })}
        />
      ) : null}

      {pode('vinculo', 'designar_equipe_oracao') && membro.estado === 'ativo' ? (
        <Cartao>
          <Interruptor
            rotulo={t('Equipe de oração')}
            descricao={
              oracao
                ? t('Ligado: vê os pedidos enviados para a equipe')
                : t("Desligado. Pedidos de 'Somente eu' nunca aparecem para a equipe")
            }
            ligado={oracao}
            desabilitado={alterar.isPending}
            aoMudar={(ligado) =>
              alterar.mutate({
                corpo: { equipeDeOracao: ligado },
                feito: ligado
                  ? t('{{nome}} entrou na equipe de oração.', { nome })
                  : t('{{nome}} saiu da equipe de oração.', { nome }),
              })
            }
          />
        </Cartao>
      ) : null}

      {pode('vinculo', 'desativar') ? (
        <Secao
          titulo={t('Situação')}
          rodape={t('A comunidade sempre precisa de pelo menos uma pessoa administradora ativa.')}
        >
          <Cartao lista>
            <Lista>
              {membro.estado === 'ativo' ? (
                <LinhaDeLista
                  icone="pausar"
                  titulo={t('Desativar {{nome}}', { nome })}
                  descricao={t('Tira o acesso; dá para reativar depois')}
                  semSeta
                  aoPressionar={() =>
                    void pedir(
                      {
                        corpo: { estado: 'desativado' },
                        feito: t('{{nome}} foi desativado.', { nome }),
                      },
                      t('Desativar {{nome}}?', { nome }),
                      mensagemDaDesativacao(membro, comunidade.nome, t),
                      t('Desativar'),
                      true,
                    )
                  }
                />
              ) : (
                <LinhaDeLista
                  icone="repetir"
                  titulo={t('Reativar {{nome}}', { nome })}
                  descricao={
                    membro.estado === 'desativado'
                      ? (membro.ministerios ?? []).length > 0
                        ? t('Devolve o acesso com o mesmo papel e os mesmos ministérios')
                        : t('Devolve o acesso com o mesmo papel')
                      : t('Se a reativação for recusada, mande um convite novo')
                  }
                  semSeta
                  aoPressionar={() =>
                    void pedir(
                      { corpo: { estado: 'ativo' }, feito: t('{{nome}} foi reativado.', { nome }) },
                      t('Reativar {{nome}}?', { nome }),
                      [
                        t('{{nome}} volta a ter acesso a {{comunidade}} como {{papel}}.', {
                          nome,
                          comunidade: comunidade.nome,
                          papel: t(NOME_DO_PAPEL[membro.papel]),
                        }),
                        textoDaVoltaAosMinisterios(membro, t),
                      ]
                        .filter(Boolean)
                        .join(' '),
                      t('Reativar'),
                      false,
                    )
                  }
                />
              )}
              {pode('vinculo', 'remover') && membro.estado !== 'removido' ? (
                <LinhaDeLista
                  icone="excluir"
                  titulo={t('Tirar da comunidade')}
                  destrutivo
                  dica={t('Para voltar, a pessoa vai precisar de um convite novo.')}
                  aoPressionar={() =>
                    void pedir(
                      {
                        corpo: { estado: 'removido' },
                        feito: t('{{nome}} foi removido.', { nome }),
                      },
                      t('Remover {{nome}} de {{comunidade}}?', {
                        nome,
                        comunidade: comunidade.nome,
                      }),
                      mensagemDaRemocao(membro, todas, t),
                      t('Remover'),
                      true,
                    )
                  }
                />
              ) : null}
            </Lista>
          </Cartao>
        </Secao>
      ) : null}
      {!gerencia && !ehVoce && !membro.criador ? (
        <Botao
          titulo={t('Bloquear esta pessoa')}
          variante="terciario"
          alinhado
          carregando={bloquear.isPending}
          dica={t('Ela não é avisada.')}
          aoPressionar={() => void pedirBloqueio()}
        />
      ) : null}
      {bloquear.error ? (
        <AvisoDeFalha erro={bloquear.error} titulo={t('Não deu para bloquear')} />
      ) : null}
    </Tela>
  )
}

/**
 * Os ministérios da pessoa (ADR 0010), o que ela lidera primeiro, com "Líder" escrito (cor nunca é
 * o único sinal). Tocar abre a página do ministério. Os guardados de quem está desativado (C3) vão
 * à parte, com "Guardado" escrito: não são participação ativa. Sem nenhum, a seção não aparece.
 */
function MinisteriosDaPessoa({ membro }: { membro: Membro }) {
  const { t } = useIdioma()
  const ativos = emOrdemDeLideranca(participacoesAtivas(membro.ministerios))
  const guardados = emOrdemDeLideranca(participacoesGuardadas(membro.ministerios))
  return (
    <>
      {ativos.length > 0 ? (
        <Secao titulo={t('Ministérios')}>
          <Cartao lista>
            <Lista>
              {ativos.map((m) => (
                <LinhaDoMinisterioDaPessoa key={m.id} ministerio={m} />
              ))}
            </Lista>
          </Cartao>
        </Secao>
      ) : null}
      {guardados.length > 0 ? (
        <Secao
          titulo={t('Ministérios guardados')}
          rodape={t('A pessoa está desativada. Se for reativada, volta a estes ministérios.')}
        >
          <Cartao lista>
            <Lista>
              {guardados.map((m) => (
                <LinhaDoMinisterioDaPessoa key={m.id} ministerio={m} guardado />
              ))}
            </Lista>
          </Cartao>
        </Secao>
      ) : null}
    </>
  )
}

function LinhaDoMinisterioDaPessoa({
  ministerio: m,
  guardado = false,
}: {
  ministerio: MinisterioDaPessoa
  guardado?: boolean
}) {
  const { t } = useIdioma()
  const funcao = m.funcao === 'lider' ? t('Líder') : t('Membro')
  return (
    <LinhaDeLista
      icone="comunidade"
      titulo={m.nome}
      {...(guardado ? { descricao: t('{{funcao}}, guardado até a reativação', { funcao }) } : {})}
      {...(m.funcao === 'lider' && !guardado
        ? { extra: <Chip texto={t('Líder')} tom="neutro" icone="missao" /> }
        : {})}
      rotuloAcessivel={
        guardado
          ? `${m.nome}. ${t('{{funcao}}, guardado até a reativação', { funcao })}`
          : `${m.nome}. ${funcao}`
      }
      dica={t('Abre o ministério')}
      aoPressionar={() =>
        router.push({
          pathname: '/ministerios/[ministerioId]',
          params: { ministerioId: m.id },
        })
      }
    />
  )
}
