import type { TipoDeNotificacao } from '@uj/dominio'
import { router } from 'expo-router'
import { useState } from 'react'
import { Platform, View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { paraTraduzir, useIdioma } from '@/i18n'
import type { PreferenciasDaConta } from '@/servicos/contratoDosModulos'
import { Botao } from '@/ui/Botao'
import { CampoDeEscolha } from '@/ui/CampoDeEscolha'
import { Cartao } from '@/ui/Cartao'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { AvisoDeFalha } from '@/ui/Falha'
import { Interruptor } from '@/ui/Interruptor'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { ListaDeOpcoes } from '@/ui/ListaDeOpcoes'
import { Secao } from '@/ui/Secao'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'

import {
  NOME_DO_NIVEL,
  usePreferenciasDaComunidade,
  usePreferenciasDaConta,
  useSalvarPreferenciasDaComunidade,
  useSalvarPreferenciasDaConta,
} from './consultas'
import { PermissaoDoSistema } from './PermissaoDoSistema'

/**
 * Os nomes dos tipos como a pessoa os diz (D68): "escala" e "substituição" saíram da interface.
 * A chave do tipo (`escalas`, `substituicoes`) é da API e não muda.
 */
export const NOME_DO_TIPO_NA_TELA: Readonly<Record<TipoDeNotificacao, string>> = {
  eventos: paraTraduzir('Encontros'),
  escalas: paraTraduzir('Convocações'),
  inscricoes: paraTraduzir('Inscrições'),
  tarefas: paraTraduzir('Tarefas'),
  substituicoes: paraTraduzir('Pedidos de ajuda'),
  alteracoes_importantes: paraTraduzir('Cancelamentos e adiamentos'),
  avisos: paraTraduzir('Avisos'),
  interesses: paraTraduzir('Quem quer ajudar'),
  ministerios: paraTraduzir('Ministérios'),
}

const DESCRICAO_DO_TIPO: Readonly<Record<TipoDeNotificacao, string>> = {
  eventos: paraTraduzir('Encontro novo ou publicado.'),
  escalas: paraTraduzir(
    'Quando convocarem você e, para quem organiza, quando alguém não puder ir.',
  ),
  inscricoes: paraTraduzir('Sua inscrição confirmada ou saindo da lista de espera.'),
  tarefas: paraTraduzir('Tarefas que forem suas.'),
  substituicoes: paraTraduzir('Pedidos de ajuda que você pode assumir.'),
  alteracoes_importantes: paraTraduzir('Encontro cancelado ou adiado.'),
  avisos: paraTraduzir('Aviso novo da organização.'),
  interesses: paraTraduzir(
    'Quando a liderança for falar com você sobre o seu interesse e, para quem organiza, quando alguém quiser ajudar.',
  ),
  ministerios: paraTraduzir(
    'Quando você entrar ou sair de um ministério, ganhar ou perder a liderança e, para quem lidera, quando um encontro passar para o seu ministério.',
  ),
}

type NivelDoCelular = NonNullable<PreferenciasDaConta['nivel']>

/**
 * Rota `/notificacoes`, "Quando o app me avisa" (D68, D139), como no protótipo da versão C: a
 * permissão do aparelho quando falta, "Quanto avisar" (três níveis, para todas as comunidades),
 * "Silêncio à noite", "Durante o encontro" e o "Versículo do dia"; tudo vale na hora do toque.
 * "Escolher um por um" leva aos interruptores por comunidade e por tipo.
 */
export function TelaNotificacoes() {
  const { t } = useIdioma()
  const conta = usePreferenciasDaConta()
  return (
    <Tela pilha titulo={t('Quando o app me avisa')}>
      <PermissaoDoSistema ligadoNoApp />
      {conta.isPending ? (
        <Esqueleto rotulo={t('Carregando as preferências')}>
          <CartaoDeEsqueleto />
        </Esqueleto>
      ) : conta.error ? (
        <AvisoDeFalha
          erro={conta.error}
          titulo={t('Não deu para carregar as preferências')}
          aoTentarDeNovo={() => void conta.refetch()}
        />
      ) : (
        <AjustesDaConta prefs={conta.data} />
      )}
      {/* D144: o widget só existe no celular; na web, a seção não aparece. */}
      {Platform.OS !== 'web' ? (
        <Secao titulo={t('Na tela do celular')}>
          <Cartao lista>
            <Lista>
              <LinhaDeLista
                icone="inicio"
                titulo={t('Pôr o próximo encontro na tela de início')}
                descricao={t('Um quadro que mostra a sua parte sem abrir o app')}
                aoPressionar={() => router.push('/na-tela-de-inicio')}
              />
            </Lista>
          </Cartao>
        </Secao>
      ) : null}
      <View style={{ alignItems: 'center' }}>
        <Botao
          titulo={t('Escolher um por um')}
          variante="terciario"
          dica={t('Liga e desliga cada tipo de aviso, em cada comunidade.')}
          aoPressionar={() => router.push('/notificacoes/um-por-um')}
        />
      </View>
    </Tela>
  )
}

function AjustesDaConta({ prefs }: { prefs: PreferenciasDaConta }) {
  const { t } = useIdioma()
  const salvar = useSalvarPreferenciasDaConta()
  const nivel: NivelDoCelular = prefs.nivel ?? 'tudo'
  const { versiculo } = prefs
  return (
    <>
      {salvar.error ? (
        <AvisoDeFalha erro={salvar.error} titulo={t('Não deu para salvar a escolha')} />
      ) : null}
      <ListaDeOpcoes
        rotulo={t('Quanto avisar')}
        valor={nivel}
        aoMudar={(v) => salvar.mutate({ nivel: v })}
        opcoes={[
          {
            valor: 'resposta',
            rotulo: t(NOME_DO_NIVEL.resposta),
            descricao: t('Convocações, lembretes e pedidos de troca'),
          },
          {
            valor: 'essencial',
            rotulo: t(NOME_DO_NIVEL.essencial),
            descricao: t('Também encontros novos, ministérios e inscrições'),
          },
          {
            valor: 'tudo',
            rotulo: t(NOME_DO_NIVEL.tudo),
            descricao: t('Também os avisos do Mural'),
          },
        ]}
      />
      <Cartao intervalo={0}>
        <Lista>
          <Interruptor
            rotulo={t('Silêncio à noite')}
            descricao={t('Das 22:00 às 7:00, nada toca')}
            ligado={prefs.silencioNoturno ?? true}
            aoMudar={(v) => salvar.mutate({ silencioNoturno: v })}
          />
          <Interruptor
            rotulo={t('Durante o encontro')}
            descricao={t('Sem som enquanto você serve nele')}
            ligado={prefs.silencioNoEncontro ?? true}
            aoMudar={(v) => salvar.mutate({ silencioNoEncontro: v })}
          />
          <Interruptor
            rotulo={t('Versículo do dia')}
            descricao={
              versiculo.ativo ? t('Às {{hora}}', { hora: versiculo.hora }) : t('Desligado')
            }
            ligado={versiculo.ativo}
            aoMudar={(v) => salvar.mutate({ versiculoAtivo: v })}
          />
        </Lista>
      </Cartao>
      <Texto variante="legenda" cor="textoSuave">
        {t('Encontro cancelado ou adiado sempre avisa, em qualquer escolha.')}
      </Texto>
      {versiculo.ativo ? (
        <View style={{ alignItems: 'flex-start' }}>
          <Botao
            titulo={t('Mudar o horário do versículo')}
            variante="terciario"
            aoPressionar={() => router.push('/versiculo')}
          />
        </View>
      ) : null}
    </>
  )
}

/**
 * Rota `/notificacoes/um-por-um` (D139): os interruptores por comunidade (o seletor com os nomes,
 * quando há mais de uma) e por tipo, que antes ficavam na tela principal.
 */
export function TelaAvisosUmPorUm() {
  const { comunidades, comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  // Só a escolha explícita é estado; sem ela, vale a comunidade em uso (derivada a cada render).
  const [escolhaFeita, setEscolhida] = useState<string | null>(null)
  const escolhida =
    (escolhaFeita && comunidades.some((c) => c.id === escolhaFeita) ? escolhaFeita : null) ??
    comunidadeAtiva?.id ??
    comunidades[0]?.id ??
    null
  return (
    <Tela
      pilha
      titulo={t('Escolher um por um')}
      descricao={t('Cada tipo de aviso, em cada comunidade.')}
    >
      {comunidades.length === 0 ? (
        <EstadoVazio
          icone="pessoas"
          titulo={t('Nenhuma comunidade ainda')}
          descricao={t('Quando você entrar numa comunidade, escolha aqui o que ela pode avisar.')}
          acao={{
            titulo: t('Entrar numa comunidade'),
            variante: 'secundario',
            aoPressionar: () => router.push('/comece-por-aqui'),
          }}
        />
      ) : (
        <>
          {comunidades.length > 1 ? (
            // Os nomes das igrejas são longos e a lista pode crescer: o seletor do aparelho, no
            // lugar das pílulas que quebravam em várias linhas.
            <CampoDeEscolha
              rotulo={t('Comunidade')}
              opcoes={comunidades.map((c) => ({ valor: c.id, rotulo: c.nome }))}
              valor={escolhida}
              aoMudar={setEscolhida}
            />
          ) : null}
          {escolhida ? (
            <PreferenciasDaComunidade
              key={escolhida}
              comunidadeId={escolhida}
              nome={comunidades.find((c) => c.id === escolhida)?.nome ?? ''}
            />
          ) : null}
        </>
      )}
    </Tela>
  )
}

/**
 * Interruptores de uma comunidade: o principal ("Receber de Jovens Centro")
 * e, abaixo, um por tipo com a descrição. Com o principal desligado, os
 * tipos ficam desabilitados e dizem por quê.
 */
function PreferenciasDaComunidade({ comunidadeId, nome }: { comunidadeId: string; nome: string }) {
  const { t } = useIdioma()
  const prefs = usePreferenciasDaComunidade(comunidadeId)
  const salvar = useSalvarPreferenciasDaComunidade(comunidadeId)
  if (prefs.isPending) {
    return (
      <Esqueleto rotulo={t('Carregando as preferências')}>
        <CartaoDeEsqueleto />
      </Esqueleto>
    )
  }
  if (prefs.error) {
    return (
      <AvisoDeFalha
        erro={prefs.error}
        titulo={t('Não deu para carregar as preferências')}
        aoTentarDeNovo={() => void prefs.refetch()}
      />
    )
  }
  const { todas, tipos } = prefs.data
  const principal = t('Receber de {{comunidade}}', { comunidade: nome })
  return (
    <>
      <Cartao intervalo={0}>
        <Lista>
          <Interruptor
            rotulo={principal}
            descricao={
              todas ? t('Ligado: escolha os tipos abaixo.') : t('Desligado: nada desta comunidade.')
            }
            ligado={todas}
            desabilitado={salvar.isPending}
            aoMudar={(v) => salvar.mutate({ todas: v })}
          />
          {tipos.map((tipo) => (
            <Interruptor
              key={tipo.tipo}
              rotulo={t(NOME_DO_TIPO_NA_TELA[tipo.tipo])}
              descricao={
                todas
                  ? t(DESCRICAO_DO_TIPO[tipo.tipo])
                  : t('Ligue "{{principal}}" para escolher.', { principal })
              }
              ligado={todas && tipo.ativo}
              desabilitado={!todas || salvar.isPending}
              aoMudar={(v) => salvar.mutate({ tipos: { [tipo.tipo]: v } })}
            />
          ))}
        </Lista>
      </Cartao>
      {salvar.error ? <AvisoDeFalha erro={salvar.error} /> : null}
    </>
  )
}
