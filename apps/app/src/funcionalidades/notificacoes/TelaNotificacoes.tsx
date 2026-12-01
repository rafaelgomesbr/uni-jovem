import type { TipoDeNotificacao } from '@uj/dominio'
import { router } from 'expo-router'
import { useState } from 'react'

import { useSessao } from '@/estado/sessao'
import { paraTraduzir, useIdioma } from '@/i18n'
import { CampoDeEscolha } from '@/ui/CampoDeEscolha'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { AvisoDeFalha } from '@/ui/Falha'
import { Interruptor } from '@/ui/Interruptor'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { Tela } from '@/ui/Tela'

import {
  usePreferenciasDaComunidade,
  usePreferenciasDaConta,
  useSalvarPreferenciasDaComunidade,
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

/**
 * Rota `/notificacoes`, "Quando o app me avisa" (3.6.6, D68): "NESTE APARELHO" (a permissão do sistema),
 * "POR COMUNIDADE" (o seletor com os nomes, quando há mais de uma, e o cartão
 * de interruptores: o principal primeiro e um por tipo) e "VERSÍCULO" (o
 * horário e o atalho para a tela dele).
 */
export function TelaNotificacoes() {
  const { comunidades, comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  // Só a escolha explícita é estado; sem ela, vale a comunidade em uso (derivada a cada render).
  const [escolhaFeita, setEscolhida] = useState<string | null>(null)
  const escolhida =
    (escolhaFeita && comunidades.some((c) => c.id === escolhaFeita) ? escolhaFeita : null) ??
    comunidadeAtiva?.id ??
    comunidades[0]?.id ??
    null
  const conta = usePreferenciasDaConta()
  const versiculo = conta.data?.versiculo

  return (
    <Tela pilha titulo={t('Quando o app me avisa')}>
      <Secao titulo={t('Neste aparelho')}>
        <PermissaoDoSistema ligadoNoApp />
      </Secao>

      <Secao titulo={t('Por comunidade')}>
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
      </Secao>

      <Secao titulo={t('Versículo')}>
        <CartaoDeVidro lista>
          <LinhaDeLista
            icone="versiculo"
            titulo={t('Versículo do dia')}
            descricao={
              versiculo
                ? versiculo.ativo
                  ? t('Ligado. Vale para todas as suas comunidades.')
                  : t('Desligado.')
                : t('Ligar, desligar e escolher o horário.')
            }
            {...(versiculo?.ativo ? { valor: versiculo.hora } : {})}
            rotuloAcessivel={
              versiculo
                ? versiculo.ativo
                  ? t('Versículo do dia. Ligado, às {{hora}}', { hora: versiculo.hora })
                  : t('Versículo do dia. Desligado')
                : t('Versículo do dia.')
            }
            dica={t('Abre o horário e a notificação do versículo.')}
            aoPressionar={() => router.push('/versiculo')}
          />
        </CartaoDeVidro>
      </Secao>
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
      <CartaoDeVidro intervalo={0}>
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
      </CartaoDeVidro>
      {salvar.error ? <AvisoDeFalha erro={salvar.error} /> : null}
    </>
  )
}
