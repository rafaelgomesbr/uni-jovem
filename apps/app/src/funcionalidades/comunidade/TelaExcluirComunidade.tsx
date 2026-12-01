import { DIAS_DE_CARENCIA_DA_EXCLUSAO_DA_COMUNIDADE } from '@uj/dominio'
import { ALTURA, ESPACO, RAIO } from '@uj/tokens'
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { paraTraduzir, useIdioma, type Traduzir } from '@/i18n'
import type { ResultadoDoPedidoDeExclusao } from '@/servicos/contratoDaExclusao'
import { Aviso } from '@/ui/Aviso'
import { BarraDeAcao } from '@/ui/BarraDeAcao'
import { Botao } from '@/ui/Botao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { AvisoDeFalha } from '@/ui/Falha'
import { Icone } from '@/ui/Icone'
import { Secao } from '@/ui/Secao'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'
import { mostrarToast } from '@/ui/Toast'
import { voltarOu } from '@/ui/navegacao'

import { SemComunidade } from '../navegacao/SemComunidade'
import { useEstaOnline } from '../offline/ProvedorOffline'
import { useDesfazerExclusao, useDetalheDaComunidade, useExcluirComunidade } from './consultas'
import { dataDoApagamento } from './dataDoApagamento'
import { usePode } from './permissoes'

const TITULO = paraTraduzir('Excluir esta comunidade?')

/** O que some, em palavras de quem nunca viu o sistema (a política de privacidade diz o mesmo). */
function oQueSome(pessoas: number | null, t: Traduzir): readonly string[] {
  return [
    t('Todos os encontros, com convocações, repertório, inscrições e presenças.'),
    pessoas !== null
      ? t('O vínculo de {{n}} pessoa com a comunidade.', {
          n: pessoas,
          plural: 'O vínculo de {{n}} pessoas com a comunidade.',
        })
      : t('O vínculo de todas as pessoas com a comunidade.'),
    t('Avisos, pedidos de oração e sugestões.'),
    t('Músicas, cifras e PDFs da Biblioteca.'),
    t('O logotipo e os arquivos da comunidade.'),
  ]
}

/**
 * Rota `/excluir-comunidade` (D77, ADR 0009): a administração exclui a PRÓPRIA comunidade, em dois
 * passos claros, sem digitar nada (o nome vem escrito na tela): (1) o que some, o que NÃO some (as
 * contas das pessoas) e a carência de 30 dias; (2) a confirmação, com o nome da comunidade e o botão
 * vermelho "Excluir para sempre". Não apaga na hora: a comunidade fica "em exclusão" por 30 dias
 * (some das listas, ninguém a usa) e só a administração desfaz, aqui mesmo ou em Perfil, Comunidades.
 * Depois dos 30 dias a rotina de retenção apaga de vez.
 */
export function TelaExcluirComunidade() {
  const { t } = useIdioma()
  const { comunidadeAtiva } = useSessao()
  const pode = usePode()
  const online = useEstaOnline()
  const detalhe = useDetalheDaComunidade(comunidadeAtiva?.id ?? null)
  const excluir = useExcluirComunidade(comunidadeAtiva?.id ?? '')
  const [etapa, setEtapa] = useState<'entender' | 'confirmar'>('entender')
  // Guardado: depois do pedido a comunidade sai da sessão e a tela precisa continuar a mostrar o resultado.
  const [feito, setFeito] = useState<{
    id: string
    nome: string
    resultado: ResultadoDoPedidoDeExclusao
  } | null>(null)

  if (feito) return <Resultado feito={feito} />
  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo={t(TITULO)}>
        <SemComunidade oQue={t('a comunidade')} />
      </Tela>
    )
  }
  if (!pode('comunidade', 'excluir')) {
    return (
      <Tela pilha titulo={t(TITULO)} descricao={comunidadeAtiva.nome}>
        <EstadoVazio
          icone="seguranca"
          titulo={t('Só a administração exclui a comunidade')}
          descricao={t('Se esta comunidade precisa acabar, fale com uma pessoa administradora.')}
          acao={{ titulo: t('Voltar'), aoPressionar: () => voltarOu('/comunidade') }}
        />
      </Tela>
    )
  }
  if (comunidadeAtiva.estado !== 'ativa') {
    return (
      <Tela pilha titulo={t(TITULO)} descricao={comunidadeAtiva.nome}>
        <Aviso tipo="info" titulo={t('Esta comunidade não está ativa')}>
          {t('Só uma comunidade ativa pode ser excluída por aqui.')}
        </Aviso>
      </Tela>
    )
  }

  const pessoas = detalhe.data?.uso?.membrosAtivos ?? null
  const nome = comunidadeAtiva.nome
  const semInternet = online ? {} : { motivo: t('Precisa de internet para excluir a comunidade.') }

  function pedir() {
    excluir.mutate(nome, {
      // Sem toast: a tela "Comunidade em exclusão" que vem logo depois já diz o mesmo (pedido do
      // dono, 30/11/2026, sem redundância).
      onSuccess: (resultado) => setFeito({ id: comunidadeAtiva!.id, nome, resultado }),
    })
  }

  if (etapa === 'confirmar') {
    return (
      // Sem o nome no subtítulo: o cartão "Comunidade que será excluída" já o mostra, grande (pedido
      // do dono, 30/11/2026, sem redundância).
      <Tela
        pilha
        titulo={t('Confirme a exclusão')}
        barraDeAcao={
          <BarraDeAcao>
            <Botao
              titulo={t('Não excluir')}
              variante="secundario"
              tamanho="grande"
              desabilitado={excluir.isPending}
              aoPressionar={() => voltarOu('/configurar-comunidade')}
            />
            <Botao
              titulo={t('Excluir para sempre')}
              variante="destrutivoCheio"
              tamanho="grande"
              carregando={excluir.isPending}
              desabilitado={!online}
              {...semInternet}
              aoPressionar={pedir}
            />
          </BarraDeAcao>
        }
      >
        <Aviso tipo="erro" titulo={t('Você vai excluir esta comunidade')} anunciar>
          {t('Depois de {{n}} dias ela é apagada de vez e não volta.', {
            n: DIAS_DE_CARENCIA_DA_EXCLUSAO_DA_COMUNIDADE,
          })}
        </Aviso>
        <CartaoDeVidro opaco intervalo={ESPACO.e8} sobrancelha={t('Comunidade que será excluída')}>
          <Texto variante="tituloCartao">{nome}</Texto>
          <Texto variante="corpo" cor="textoSuave">
            {pessoas !== null
              ? t('{{n}} pessoa participa dela. Todas recebem um aviso e perdem o acesso agora.', {
                  n: pessoas,
                  plural:
                    '{{n}} pessoas participam dela. Todas recebem um aviso e perdem o acesso agora.',
                })
              : t('Todas as pessoas recebem um aviso e perdem o acesso agora.')}
          </Texto>
        </CartaoDeVidro>
        {excluir.error ? (
          <AvisoDeFalha erro={excluir.error} titulo={t('A comunidade não foi excluída')} />
        ) : null}
      </Tela>
    )
  }

  return (
    <Tela
      pilha
      titulo={t(TITULO)}
      descricao={nome}
      barraDeAcao={
        <BarraDeAcao>
          <Botao
            titulo={t('Cancelar')}
            variante="secundario"
            tamanho="grande"
            aoPressionar={() => voltarOu('/configurar-comunidade')}
          />
          <Botao
            titulo={t('Continuar')}
            tamanho="grande"
            aoPressionar={() => setEtapa('confirmar')}
          />
        </BarraDeAcao>
      }
    >
      <Secao titulo={t('O que some')}>
        <CartaoDeVidro opaco>
          {oQueSome(pessoas, t).map((texto) => (
            <Linha key={texto} texto={texto} tom="erro" />
          ))}
        </CartaoDeVidro>
      </Secao>
      <Secao titulo={t('O que continua')}>
        <CartaoDeVidro opaco>
          <Linha
            texto={t(
              'As contas das pessoas não são apagadas: só o vínculo com esta comunidade. Cada pessoa continua podendo usar as outras comunidades.',
            )}
            tom="sucesso"
          />
        </CartaoDeVidro>
      </Secao>
      <Secao titulo={t('Quanto tempo leva')}>
        <CartaoDeVidro opaco intervalo={ESPACO.e8}>
          <Texto variante="corpo">
            {t(
              'Por {{n}} dias a comunidade fica "em exclusão": some das listas e ninguém consegue usá-la. Neste prazo só a administração pode desfazer, em Perfil, Comunidades. Depois, ela é apagada de vez e não volta.',
              { n: DIAS_DE_CARENCIA_DA_EXCLUSAO_DA_COMUNIDADE },
            )}
          </Texto>
          <Texto variante="corpo">
            {t('As outras pessoas recebem um aviso de que a comunidade foi marcada para exclusão.')}
          </Texto>
        </CartaoDeVidro>
      </Secao>
    </Tela>
  )
}

/** Depois do pedido: quando será apagada e o "Desfazer a exclusão" ali mesmo, à mão. */
function Resultado({
  feito,
}: {
  feito: { id: string; nome: string; resultado: ResultadoDoPedidoDeExclusao }
}) {
  const { t } = useIdioma()
  const online = useEstaOnline()
  const desfazer = useDesfazerExclusao()
  const quando = dataDoApagamento(feito.resultado.apagadaEm)
  return (
    <Tela pilha semVoltar titulo={t('Comunidade em exclusão')} descricao={feito.nome}>
      <Aviso tipo="sucesso" titulo={t('Será apagada em {{quando}}', { quando })} anunciar>
        {t(
          '{{nome}} já não aparece para ninguém. Até {{quando}} você pode desfazer. Depois dessa data ela é apagada de vez.',
          { nome: feito.nome, quando },
        )}
      </Aviso>
      {desfazer.error ? (
        <AvisoDeFalha erro={desfazer.error} titulo={t('A exclusão não foi desfeita')} />
      ) : null}
      <Botao
        titulo={t('Desfazer a exclusão')}
        variante="secundario"
        tamanho="grande"
        carregando={desfazer.isPending}
        desabilitado={!online}
        {...(online ? {} : { motivo: t('Precisa de internet para desfazer.') })}
        aoPressionar={() =>
          desfazer.mutate(feito.id, {
            onSuccess: () => {
              mostrarToast({ texto: t('{{nome}} voltou ao normal.', { nome: feito.nome }) })
              router.replace('/')
            },
          })
        }
      />
      <Botao
        titulo={t('Ir para o Início')}
        tamanho="grande"
        aoPressionar={() => router.replace('/')}
      />
    </Tela>
  )
}

/** Uma linha com o ladrilho de 32 (forma e ícone, nunca só cor) e o texto em `corpo`. */
function Linha({ texto, tom }: { texto: string; tom: 'erro' | 'sucesso' }) {
  const { cores, solido } = useTema()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: ESPACO.e12 }}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          width: ALTURA.ladrilho,
          height: ALTURA.ladrilho,
          borderRadius: RAIO.celula,
          backgroundColor: solido(tom === 'erro' ? cores.erroFundo : cores.sucessoFundo),
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icone
          nome={tom === 'erro' ? 'cancelar' : 'confirmado'}
          cor={tom === 'erro' ? cores.erro : cores.sucesso}
          tamanho={18}
        />
      </View>
      <Texto variante="corpo" style={{ flex: 1 }}>
        {texto}
      </Texto>
    </View>
  )
}
