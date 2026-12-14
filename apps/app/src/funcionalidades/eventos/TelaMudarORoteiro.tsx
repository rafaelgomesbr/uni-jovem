import { useMutation, useQueryClient } from '@tanstack/react-query'
import { duracaoTotal } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { Pressable, View } from 'react-native'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import type { DetalheDoEvento } from '@/servicos/contratoDosEventos'
import { anunciar } from '@/ui/anunciar'
import { Botao } from '@/ui/Botao'
import { BotoesDeOrdem, mover } from '@/ui/BotoesDeOrdem'
import { Cartao } from '@/ui/Cartao'
import { Aviso } from '@/ui/Aviso'
import { AvisoDeFalha } from '@/ui/Falha'
import { RECUO_DA_LISTA } from '@/ui/LinhaDeLista'
import { PilulasDeFiltro } from '@/ui/PilulasDeFiltro'
import { Secao } from '@/ui/Secao'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'
import { mostrarToast } from '@/ui/Toast'
import { formatarDuracao, formatarHora } from '@/utilidades/datas'

import { naComunidade, useInvalidarEventos } from './consultas'
import { primeiroNome } from './listaDeQuemVai'
import { reordenarEtapas } from './regras'
import { CompartilharORoteiro, useApagarORoteiro } from './SecaoEtapas'
import { juntarNomes } from './respostas'
import { useUsarModelo } from './UsarModelo'

/** Os minutos do aviso da vez que o roteiro oferece (D131); a API aceita só estes. */
export const MINUTOS_DO_AVISO = [1, 2, 5] as const
const AVISO_PADRAO = 2

/** Coluna da hora: "16:23" cabe na fonte padrão e não empurra o nome. */
const COLUNA_DA_HORA = 52
const ALTURA_DA_LINHA = 64

/** Subir e descer uma etapa, com o roteiro na tela já na ordem nova (e de volta se falhar). */
export function useReordenarEtapas(evento: DetalheDoEvento, comunidadeId: string) {
  const { t } = useIdioma()
  const consultas = useQueryClient()
  const invalidar = useInvalidarEventos(comunidadeId)
  const chave = CHAVES.evento(comunidadeId, evento.id)
  const reordenar = useMutation({
    mutationFn: (ids: string[]) =>
      api.put(`${naComunidade(comunidadeId)}/eventos/${evento.id}/etapas/ordem`, { ids }),
    onMutate: async (ids) => {
      await consultas.cancelQueries({ queryKey: chave })
      const anterior = consultas.getQueryData<DetalheDoEvento>(chave)
      if (anterior) consultas.setQueryData(chave, reordenarEtapas(anterior, ids))
      return { anterior }
    },
    onError: (_erro, _ids, contexto) => {
      if (contexto?.anterior) consultas.setQueryData(chave, contexto.anterior)
    },
    onSettled: () => invalidar(evento.id),
  })
  function moverEtapa(de: number, para: number) {
    const etapa = evento.etapas[de]
    if (!etapa) return
    const ids = mover(
      evento.etapas.map((e) => e.id),
      de,
      para,
    )
    reordenar.mutate(ids)
    anunciar(
      t('{{etapa}} agora é a etapa {{n}} de {{total}}.', {
        etapa: etapa.titulo,
        n: para + 1,
        total: ids.length,
      }),
    )
  }
  return { moverEtapa, erro: reordenar.error }
}

/** "6 etapas, 1 hora. Termina às 17:00." (o resumo do alto de "Mudar o roteiro"). */
export function resumoDoRoteiro(evento: DetalheDoEvento, t: ReturnType<typeof useIdioma>['t']) {
  const ultima = evento.etapas.at(-1)
  const total = duracaoTotal(evento.etapas)
  const etapas = t('{{n}} etapa', { n: evento.etapas.length, plural: '{{n}} etapas' })
  return ultima
    ? t('{{etapas}}, {{duracao}}. Termina às {{hora}}.', {
        etapas,
        duracao: formatarDuracao(total),
        hora: formatarHora(ultima.fimPrevisto, evento.fuso),
      })
    : etapas
}

/**
 * "Mudar o roteiro" da versão C (D131): uma linha por etapa com a hora, o nome e quem conduz (tocar
 * abre a etapa) e os botões de subir e descer; "Pôr mais uma etapa"; e "Durante o encontro", com
 * quantos minutos antes quem conduz a próxima etapa recebe o aviso da vez. Tudo é guardado no
 * toque: não há "Guardar" no fim, porque não há nada esperando para ser guardado.
 */
export function MudarORoteiro({
  evento,
  comunidadeId,
}: {
  evento: DetalheDoEvento
  comunidadeId: string
}) {
  const { t, idioma } = useIdioma()
  const { cores } = useTema()
  const invalidar = useInvalidarEventos(comunidadeId)
  const ordem = useReordenarEtapas(evento, comunidadeId)
  const modelo = useUsarModelo(evento, comunidadeId)
  const apagar = useApagarORoteiro(evento, comunidadeId)
  const total = duracaoTotal(evento.etapas)
  const aviso = useMutation({
    mutationFn: (avisoDaVezMin: number) =>
      api.patch(`${naComunidade(comunidadeId)}/eventos/${evento.id}`, {
        versao: evento.versao,
        avisoDaVezMin,
      }),
    onSuccess: async (_r, minutos) => {
      mostrarToast({
        texto: t('Quem conduz recebe o aviso {{n}} min antes.', { n: minutos }),
      })
      await invalidar(evento.id)
    },
  })
  const minutos = String(evento.avisoDaVezMin ?? AVISO_PADRAO)

  function abrir(etapaId: string) {
    router.push({
      pathname: '/evento/[eventoId]/etapa/[etapaId]',
      params: { eventoId: evento.id, etapaId },
    })
  }

  return (
    <View style={{ gap: ESPACO.e16 }}>
      {ordem.erro ? <AvisoDeFalha erro={ordem.erro} titulo={t('A ordem não mudou')} /> : null}
      <Cartao lista>
        {evento.etapas.map((e, i) => {
          const nomes = [
            ...evento.atribuicoes
              .filter((a) => a.etapaId === e.id && a.estado !== 'recusada')
              .map((a) => primeiroNome(a.nome)),
            ...(e.responsavelDeFora?.trim() ? [e.responsavelDeFora.trim()] : []),
          ]
          const duracao = formatarDuracao(e.duracaoMin)
          const descricao = nomes.length
            ? t('{{duracao}}, com {{nomes}}', { duracao, nomes: juntarNomes(nomes, idioma) })
            : t('{{duracao}}, ninguém ainda', { duracao })
          const hora = formatarHora(e.inicioPrevisto, evento.fuso)
          return (
            <View
              key={e.id}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                minHeight: ALTURA_DA_LINHA,
                paddingLeft: RECUO_DA_LISTA.texto,
                paddingRight: ESPACO.e12,
                gap: ESPACO.e8,
                borderTopWidth: i ? 1 : 0,
                borderTopColor: cores.separador,
              }}
            >
              <Texto variante="apoio" cor="textoSuave" tabular style={{ width: COLUNA_DA_HORA }}>
                {hora}
              </Texto>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('{{etapa}}, às {{hora}}. {{descricao}}. Abrir a etapa.', {
                  etapa: e.titulo,
                  hora,
                  descricao,
                })}
                onPress={() => abrir(e.id)}
                style={{ flex: 1, minHeight: ALTURA_DA_LINHA, justifyContent: 'center' }}
              >
                <Texto variante="corpo" peso="forte">
                  {e.titulo}
                </Texto>
                <Texto variante="apoio" cor="textoSuave">
                  {descricao}
                </Texto>
              </Pressable>
              <BotoesDeOrdem
                nome={e.titulo}
                posicao={i}
                total={evento.etapas.length}
                aoSubir={() => ordem.moverEtapa(i, i - 1)}
                aoDescer={() => ordem.moverEtapa(i, i + 1)}
              />
            </View>
          )
        })}
      </Cartao>
      {total > evento.duracaoMin ? (
        <Aviso tipo="alerta" titulo={t('As etapas passam da duração')}>
          {t(
            'Somam {{total}}, mais que os {{previsto}} previstos. Ajuste as etapas ou a duração do encontro.',
            { total: formatarDuracao(total), previsto: formatarDuracao(evento.duracaoMin) },
          )}
        </Aviso>
      ) : null}
      <View style={{ alignItems: 'center' }}>
        <Botao
          titulo={t('Pôr mais uma etapa')}
          variante="terciario"
          aoPressionar={() => abrir(NOVA_ETAPA)}
        />
      </View>

      <Secao titulo={t('Durante o encontro')}>
        <View style={{ gap: ESPACO.e8 }}>
          {/* O nome do grupo também à vista: só as pílulas não dizem do que é o aviso. */}
          <Texto variante="corpo" peso="forte">
            {t('Avisar quem conduz a próxima etapa')}
          </Texto>
          <PilulasDeFiltro
            rotulo={t('Avisar quem conduz a próxima etapa')}
            pilulas={MINUTOS_DO_AVISO.map((n) => ({
              valor: String(n),
              rotulo: n === 1 ? t('1 minuto antes') : t('{{n}} minutos antes', { n }),
            }))}
            selecionadas={[minutos]}
            aoMudar={([v]) => {
              if (v && v !== minutos) aviso.mutate(Number(v))
            }}
            quebrar
          />
          <Texto variante="apoio" cor="textoSuave">
            {t('A pessoa recebe o aviso no celular e vê o cronômetro no ao vivo.')}
          </Texto>
          {aviso.error ? <AvisoDeFalha erro={aviso.error} titulo={t('O aviso não mudou')} /> : null}
        </View>
      </Secao>

      <View style={{ alignItems: 'center' }}>
        <Botao
          titulo={t('Usar um modelo pronto')}
          variante="terciario"
          aoPressionar={modelo.abrir}
        />
      </View>
      {modelo.folha}
      <CompartilharORoteiro evento={evento} comunidadeId={comunidadeId} />
      {apagar.erro ? (
        <AvisoDeFalha erro={apagar.erro} titulo={t('O roteiro não foi apagado')} />
      ) : null}
      <View style={{ alignItems: 'flex-start' }}>
        <Botao
          titulo={t('Apagar o roteiro inteiro')}
          variante="destrutivo"
          tamanho="compacto"
          carregando={apagar.apagando}
          aoPressionar={apagar.pedir}
        />
      </View>
    </View>
  )
}

/** O `etapaId` da rota da etapa para pôr uma etapa nova no roteiro. */
export const NOVA_ETAPA = 'nova'
