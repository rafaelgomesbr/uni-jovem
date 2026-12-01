import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ESPACO } from '@uj/tokens'

import { useState } from 'react'
import { View } from 'react-native'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import { AvisoDeFalha, ErroDaTela } from '@/ui/Falha'
import { confirmar } from '@/utilidades/confirmar'
import { formatarDataEHora } from '@/utilidades/formatos'
import { Botao } from '@/ui/Botao'
import { Campo } from '@/ui/Campo'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'
import { voltarOu } from '@/ui/navegacao'

import { useAcaoDePlataforma } from './acaoDePlataforma'
import { PedidoDeCodigo } from './ProvaDeSegundoFator'

/** Resposta de `GET /api/v1/eu/transferencia` (a API ainda não está no contrato comum). */
interface Transferencia {
  id: string
  deConta: string
  paraConta: string
  paraNome: string
  criadoEm: string
  efetivaApos: string
  aceitaEm: string | null
}

type Acao = 'aceitar' | 'cancelar' | 'concluir'

const CHAVE = [...CHAVES.eu, 'transferencia'] as const
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Transferência da propriedade da plataforma: o Criador inicia, o destino
 * aceita com o código do autenticador, há 72 h de espera (cancelável pelos
 * dois) e o Criador conclui. Cada passo vai para a auditoria.
 */
export function TelaTransferencia() {
  const { conta } = useSessao()
  const { t, idioma } = useIdioma()
  const consultas = useQueryClient()
  const [email, setEmail] = useState('')
  const [erroDoEmail, setErroDoEmail] = useState<string | null>(null)
  // Momento em que a tela abriu: basta para saber se a espera de 72 h já passou.
  const [agora] = useState(Date.now)

  const aberta = useQuery({
    queryKey: CHAVE,
    queryFn: () =>
      api
        .get<{ transferencia: Transferencia | null }>('/api/v1/eu/transferencia')
        .then((r) => r.transferencia),
  })

  const atualizar = () => consultas.invalidateQueries({ queryKey: CHAVE })

  const iniciar = useAcaoDePlataforma<unknown, string>({
    mutationFn: (destino) => api.post('/api/v1/plataforma/transferencia', { email: destino }),
    onSuccess: async () => {
      setEmail('')
      mostrarToast({ texto: t('Transferência iniciada. Agora a outra conta precisa aceitar.') })
      await atualizar()
    },
  })

  const agir = useAcaoDePlataforma<unknown, Acao>({
    mutationFn: (acao) => api.post(`/api/v1/eu/transferencia/${acao}`),
    onSuccess: async (_r, acao) => {
      mostrarToast({
        texto:
          acao === 'aceitar'
            ? t('Você aceitou. A transferência pode ser concluída depois das 72 horas de espera.')
            : acao === 'cancelar'
              ? t('Transferência cancelada.')
              : t('Transferência concluída. A outra conta agora é a Criadora da plataforma.'),
      })
      await Promise.all([atualizar(), consultas.invalidateQueries({ queryKey: CHAVES.eu })])
    },
  })

  async function pedir(acao: Acao, titulo: string, mensagem: string, rotulo: string) {
    const ok = await confirmar({
      titulo,
      mensagem,
      confirmar: rotulo,
      destrutivo: acao !== 'aceitar',
    })
    if (ok) agir.executar(acao)
  }

  async function comecar() {
    const destino = email.trim().toLowerCase()
    if (!EMAIL.test(destino)) {
      setErroDoEmail(t('Confira o e-mail: ele precisa ter o formato nome@exemplo.com.'))
      return
    }
    setErroDoEmail(null)
    const ok = await confirmar({
      titulo: t('Iniciar a transferência?'),
      mensagem: t(
        'A conta {{email}} vai poder aceitar ser a Criadora da plataforma. Depois do aceite, há 72 horas de espera antes de concluir.',
        { email: destino },
      ),
      confirmar: t('Iniciar transferência'),
      destrutivo: true,
    })
    if (ok) iniciar.executar(destino)
  }

  const aberto = aberta.data ?? null
  const souDestino = aberto !== null && aberto.paraConta === conta?.id
  const prazoPassou = aberto !== null && Date.parse(aberto.efetivaApos) <= agora

  return (
    <Tela
      pilha
      titulo={t('Transferir propriedade')}
      descricao={t(
        'O papel de Criador é único: aceite com o código do autenticador e 72 horas de espera, que qualquer um dos dois pode cancelar.',
      )}
    >
      {iniciar.erro ? (
        <AvisoDeFalha erro={iniciar.erro} titulo={t('A transferência não começou')} />
      ) : null}
      {agir.erro ? <AvisoDeFalha erro={agir.erro} titulo={t('A transferência não mudou')} /> : null}

      {aberta.isPending ? (
        <Esqueleto rotulo={t('Procurando transferência em aberto')}>
          <CartaoDeEsqueleto />
        </Esqueleto>
      ) : aberta.error ? (
        <ErroDaTela erro={aberta.error} aoTentarDeNovo={() => void aberta.refetch()} />
      ) : aberto ? (
        <CartaoDeVidro
          sobrancelha={
            souDestino
              ? t('Transferência para você')
              : t('Para {{nome}}', { nome: aberto.paraNome })
          }
          acoes={
            <View style={{ gap: ESPACO.e8 }}>
              {souDestino && !aberto.aceitaEm ? (
                <Botao
                  titulo={t('Aceitar')}
                  rotuloAcessivel={t('Aceitar ser a Criadora da plataforma')}
                  larguraTotal
                  carregando={agir.executando && agir.variaveis === 'aceitar'}
                  aoPressionar={() =>
                    void pedir(
                      'aceitar',
                      t('Aceitar a transferência?'),
                      t(
                        'Você passa a ter o poder de plataforma depois das 72 horas de espera, quando a transferência for concluída.',
                      ),
                      t('Aceitar'),
                    )
                  }
                />
              ) : null}
              {!souDestino && conta?.criador ? (
                <Botao
                  titulo={t('Concluir a transferência')}
                  larguraTotal
                  desabilitado={!aberto.aceitaEm || !prazoPassou}
                  motivo={
                    !aberto.aceitaEm
                      ? t('A outra conta ainda não aceitou.')
                      : t('Disponível a partir de {{quando}}.', {
                          quando: formatarDataEHora(aberto.efetivaApos, idioma),
                        })
                  }
                  carregando={agir.executando && agir.variaveis === 'concluir'}
                  aoPressionar={() =>
                    void pedir(
                      'concluir',
                      t('Concluir a transferência?'),
                      t(
                        '{{nome}} passa a ser a Criadora da plataforma e você deixa de ter o poder de plataforma.',
                        { nome: aberto.paraNome },
                      ),
                      t('Concluir'),
                    )
                  }
                />
              ) : null}
              <Botao
                titulo={souDestino ? t('Recusar') : t('Cancelar a transferência')}
                variante="destrutivo"
                larguraTotal
                carregando={agir.executando && agir.variaveis === 'cancelar'}
                aoPressionar={() =>
                  void pedir(
                    'cancelar',
                    souDestino ? t('Recusar a transferência?') : t('Cancelar a transferência?'),
                    t('Nada muda: o papel de Criador continua com quem tem hoje.'),
                    souDestino ? t('Recusar') : t('Cancelar transferência'),
                  )
                }
              />
            </View>
          }
        >
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: ESPACO.e8 }}>
            <Chip
              texto={aberto.aceitaEm ? t('Aceita') : t('Sem aceite')}
              tom={aberto.aceitaEm ? 'sucesso' : 'alerta'}
            />
            <Chip
              texto={prazoPassou ? t('Espera cumprida') : t('Em espera')}
              tom={prazoPassou ? 'sucesso' : 'neutro'}
            />
          </View>
          <Texto variante="meta" cor="textoSuave">
            {aberto.aceitaEm
              ? t(
                  'Iniciada em {{inicio}}. Pode ser concluída a partir de {{prazo}}; aceita em {{aceite}}.',
                  {
                    inicio: formatarDataEHora(aberto.criadoEm, idioma),
                    prazo: formatarDataEHora(aberto.efetivaApos, idioma),
                    aceite: formatarDataEHora(aberto.aceitaEm, idioma),
                  },
                )
              : t(
                  'Iniciada em {{inicio}}. Pode ser concluída a partir de {{prazo}}, depois do aceite.',
                  {
                    inicio: formatarDataEHora(aberto.criadoEm, idioma),
                    prazo: formatarDataEHora(aberto.efetivaApos, idioma),
                  },
                )}
          </Texto>
        </CartaoDeVidro>
      ) : conta?.criador ? (
        <CartaoDeVidro
          sobrancelha={t('Iniciar transferência')}
          opaco
          acoes={
            <Botao
              titulo={t('Iniciar transferência')}
              variante="destrutivo"
              larguraTotal
              carregando={iniciar.executando}
              aoPressionar={() => void comecar()}
            />
          }
        >
          <Texto variante="corpo" cor="textoSuave">
            {t(
              'A conta de destino precisa existir, estar ativa e ter o código extra ao entrar ligado.',
            )}
          </Texto>
          <Campo
            rotulo={t('E-mail da conta de destino')}
            value={email}
            onChangeText={setEmail}
            erro={erroDoEmail}
            keyboardType="email-address"
            inputMode="email"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
          />
        </CartaoDeVidro>
      ) : (
        <EstadoVazio
          icone="chave"
          titulo={t('Nenhuma transferência para você')}
          descricao={t(
            'Quando o Criador iniciar uma transferência para a sua conta, ela aparece aqui.',
          )}
          acao={{
            titulo: t('Voltar'),
            variante: 'secundario',
            aoPressionar: () => voltarOu('/perfil'),
          }}
        />
      )}

      <PedidoDeCodigo prova={iniciar.prova} motivo={t('Para iniciar a transferência')} />
      <PedidoDeCodigo prova={agir.prova} motivo={t('Para continuar a transferência')} />
    </Tela>
  )
}
