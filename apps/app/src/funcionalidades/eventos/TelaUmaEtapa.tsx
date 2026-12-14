import { useMutation } from '@tanstack/react-query'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import type { DetalheDoEvento, Etapa } from '@/servicos/contratoDosEventos'
import { chamadasV3 } from '@/servicos/contratoV3'
import { BarraDeAcao } from '@/ui/BarraDeAcao'
import { Botao } from '@/ui/Botao'
import { Campo } from '@/ui/Campo'
import { CampoDeDuracao } from '@/ui/CampoDeDuracao'
import { Cartao } from '@/ui/Cartao'
import { DURACOES_DA_ETAPA } from '@/ui/duracoes'
import { AvisoDeFalha } from '@/ui/Falha'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'
import { confirmar } from '@/utilidades/confirmar'
import { formatarHora } from '@/utilidades/datas'

import { usePessoasAtivas } from '../comunidade/consultas'
import { usePode } from '../comunidade/permissoes'
import { naComunidade, useInvalidarEventos } from './consultas'
import { useTirarDaConvocacao } from './Convocacao'
import { useConvocadosEmEspera, useRemovidasEmEspera } from './convocadosOtimistas'
import { montarListaUnica } from './listaDeQuemVai'
import { LinhaDaPessoaNaEquipe } from './QuemVai'

/** Até quantas pessoas a busca mostra de uma vez (o resto aparece digitando mais letras). */
const RESULTADOS_DA_BUSCA = 5
/** A função de quem é chamado pela etapa: o convite diz "para conduzir" (D122). */
const FUNCAO_DE_QUEM_CONDUZ = 'responsável'
const DURACAO_DA_NOVA = '10'

function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/**
 * "Uma etapa" da versão C (D131): o nome, quanto tempo e quem conduz. Em "Quem conduz" a pessoa
 * escreve o nome: quem é da comunidade aparece para escolher e recebe a convocação e o aviso da
 * vez; "Só o nome" guarda alguém de fora do app (D122), e ninguém é avisado. Quem já conduz aparece
 * em cima, com "Tirar". "Guardar etapa" salva tudo e chama quem foi escolhido; "Tirar esta etapa"
 * pergunta antes. Com `etapa` nula, a tela põe uma etapa nova no fim do roteiro.
 */
export function UmaEtapa({
  evento,
  etapa,
  comunidadeId,
}: {
  evento: DetalheDoEvento
  etapa: Etapa | null
  comunidadeId: string
}) {
  const { t, idioma } = useIdioma()
  const pode = usePode()
  const atribuir = pode('escala', 'atribuir')
  const invalidar = useInvalidarEventos(comunidadeId)
  const pessoasAtivas = usePessoasAtivas(comunidadeId)
  const tirar = useTirarDaConvocacao(evento, comunidadeId)
  const emEspera = useConvocadosEmEspera(evento.id)
  const removidas = useRemovidasEmEspera()
  const [titulo, setTitulo] = useState(etapa?.titulo ?? '')
  const [duracao, setDuracao] = useState(String(etapa?.duracaoMin ?? DURACAO_DA_NOVA))
  const [descricao, setDescricao] = useState(etapa?.descricao ?? '')
  const [deFora, setDeFora] = useState(etapa?.responsavelDeFora?.trim() ?? '')
  const [busca, setBusca] = useState('')
  const [escolhidas, setEscolhidas] = useState<{ vinculoId: string; nome: string }[]>([])
  const [erro, setErro] = useState<string | null>(null)
  const base = `${naComunidade(comunidadeId)}/eventos/${evento.id}/etapas`
  const posicao = etapa ? evento.etapas.findIndex((e) => e.id === etapa.id) : evento.etapas.length

  const daEtapa = etapa
    ? [
        ...evento.atribuicoes
          .filter((a) => !removidas.has(a.id))
          .map((a) => ({ ...a, emEspera: false })),
        ...emEspera.map((c) => ({
          id: c.chave,
          etapaId: c.etapaId,
          vinculoId: c.vinculoId,
          funcao: c.funcao,
          estado: 'pendente' as const,
          nome: c.nome,
          emEspera: true,
        })),
      ].filter((a) => a.etapaId === etapa.id)
    : []
  const naEquipe = montarListaUnica(daEtapa, evento.etapas, idioma)
  const jaEstao = new Set([
    ...naEquipe.map((p) => p.vinculoId),
    ...escolhidas.map((p) => p.vinculoId),
  ])
  const termo = semAcento(busca.trim())
  const achadas = termo
    ? (pessoasAtivas.pessoas ?? [])
        .filter((p) => !jaEstao.has(p.vinculoId) && semAcento(p.nome).includes(termo))
        .slice(0, RESULTADOS_DA_BUSCA)
    : []

  const guardar = useMutation({
    mutationFn: async () => {
      const corpo = {
        titulo: titulo.trim(),
        duracaoMin: Number(duracao),
        descricao: descricao.trim() || null,
        responsavelDeFora: deFora.trim() || null,
      }
      const etapaId = etapa
        ? (await api.patch(`${base}/${etapa.id}`, { versao: etapa.versao, ...corpo }), etapa.id)
        : (await api.post<{ id: string }>(base, corpo)).id
      if (escolhidas.length) {
        await chamadasV3.convocarEmLote(comunidadeId, evento.id, {
          funcao: FUNCAO_DE_QUEM_CONDUZ,
          etapaId,
          vinculoIds: escolhidas.map((p) => p.vinculoId),
        })
      }
    },
    onSuccess: async () => {
      mostrarToast({
        texto: escolhidas.length
          ? t('Etapa guardada. {{n}} pessoa foi chamada.', {
              n: escolhidas.length,
              plural: 'Etapa guardada. {{n}} pessoas foram chamadas.',
            })
          : t('Etapa guardada.'),
      })
      await invalidar(evento.id)
      router.back()
    },
  })

  const remover = useMutation({
    mutationFn: () => api.delete(`${base}/${etapa!.id}`),
    onSuccess: async () => {
      mostrarToast({ texto: t('Etapa tirada do roteiro.') })
      await invalidar(evento.id)
      router.back()
    },
  })

  async function pedirParaTirar() {
    if (!etapa) return
    const ok = await confirmar({
      titulo: t('Tirar a etapa {{etapa}}?', { etapa: etapa.titulo }),
      mensagem: t('As etapas seguintes sobem de posição e os horários são recalculados.'),
      confirmar: t('Tirar esta etapa'),
      destrutivo: true,
    })
    if (ok) remover.mutate()
  }

  function enviar() {
    const falta = titulo.trim() ? null : t('Dê um nome à etapa.')
    setErro(falta)
    if (!falta) guardar.mutate()
  }

  const hora = etapa ? formatarHora(etapa.inicioPrevisto, evento.fuso) : null
  return (
    <Tela
      pilha
      titulo={etapa ? etapa.titulo : t('Nova etapa')}
      descricao={
        hora
          ? t('Etapa {{n}} de {{total}}, às {{hora}}.', {
              n: posicao + 1,
              total: evento.etapas.length,
              hora,
            })
          : t('Entra no fim do roteiro. Depois você muda a ordem.')
      }
      barraDeAcao={
        <BarraDeAcao>
          <Botao
            titulo={t('Guardar etapa')}
            tamanho="grande"
            carregando={guardar.isPending}
            aoPressionar={enviar}
          />
        </BarraDeAcao>
      }
    >
      {guardar.error ? (
        <AvisoDeFalha erro={guardar.error} titulo={t('A etapa não foi guardada')} />
      ) : null}
      {remover.error ? (
        <AvisoDeFalha erro={remover.error} titulo={t('A etapa não foi tirada')} />
      ) : null}

      <Campo
        rotulo={t('Nome da etapa')}
        value={titulo}
        onChangeText={setTitulo}
        erro={erro}
        exemplo={t('Louvor')}
        maxLength={120}
      />
      <CampoDeDuracao
        rotulo={t('Quanto tempo')}
        duracoes={DURACOES_DA_ETAPA}
        valor={duracao}
        aoMudar={setDuracao}
      />

      <Secao titulo={t('Quem conduz')}>
        <View style={{ gap: ESPACO.e12 }}>
          {naEquipe.length || escolhidas.length || deFora ? (
            <Cartao lista>
              <Lista>
                {naEquipe.map((p) => (
                  <LinhaDaPessoaNaEquipe
                    key={p.vinculoId}
                    pessoa={p}
                    aoTirar={atribuir ? (papeis) => tirar(p, papeis) : undefined}
                  />
                ))}
                {escolhidas.map((p) => (
                  <LinhaDeLista
                    key={p.vinculoId}
                    titulo={p.nome}
                    descricao={t('Vai ser chamado ao guardar. Recebe o aviso da vez.')}
                    avatar={{ nome: p.nome }}
                    semSeta
                    extra={
                      <Botao
                        titulo={t('Tirar')}
                        variante="terciario"
                        tamanho="compacto"
                        rotuloAcessivel={t('Tirar {{nome}}', { nome: p.nome })}
                        aoPressionar={() =>
                          setEscolhidas((lista) => lista.filter((x) => x.vinculoId !== p.vinculoId))
                        }
                      />
                    }
                  />
                ))}
                {deFora ? (
                  <LinhaDeLista
                    titulo={deFora}
                    descricao={t('De fora do app. Ninguém é avisado.')}
                    icone="pessoa"
                    semSeta
                    extra={
                      <Botao
                        titulo={t('Tirar')}
                        variante="terciario"
                        tamanho="compacto"
                        rotuloAcessivel={t('Tirar {{nome}}', { nome: deFora })}
                        aoPressionar={() => setDeFora('')}
                      />
                    }
                  />
                ) : null}
              </Lista>
            </Cartao>
          ) : (
            <Texto variante="apoio" cor="textoSuave">
              {t('Ninguém ainda.')}
            </Texto>
          )}

          {atribuir ? (
            <Campo
              rotulo={t('Pôr alguém')}
              value={busca}
              onChangeText={setBusca}
              exemplo={t('Comece a escrever o nome')}
              autoCorrect={false}
              maxLength={80}
            />
          ) : null}
          {termo ? (
            <Cartao lista>
              <Lista>
                {achadas.map((p) => (
                  <LinhaDeLista
                    key={p.vinculoId}
                    titulo={p.nome}
                    descricao={t('Da comunidade. Recebe o aviso da vez.')}
                    avatar={{ nome: p.nome }}
                    semSeta
                    aoPressionar={() => {
                      setEscolhidas((lista) => [...lista, { vinculoId: p.vinculoId, nome: p.nome }])
                      setBusca('')
                    }}
                  />
                ))}
                <LinhaDeLista
                  titulo={t('Só o nome: {{nome}}', { nome: busca.trim() })}
                  descricao={t('Alguém de fora do app. Ninguém é avisado.')}
                  icone="pessoa"
                  semSeta
                  aoPressionar={() => {
                    setDeFora(busca.trim())
                    setBusca('')
                  }}
                />
              </Lista>
            </Cartao>
          ) : null}
        </View>
      </Secao>

      <Campo
        rotulo={t('Descrição')}
        opcional
        value={descricao}
        onChangeText={setDescricao}
        multiline
        maxLength={2000}
      />

      {etapa ? (
        <View style={{ alignItems: 'center' }}>
          <Botao
            titulo={t('Tirar esta etapa')}
            variante="destrutivo"
            tamanho="compacto"
            carregando={remover.isPending}
            aoPressionar={() => void pedirParaTirar()}
          />
        </View>
      ) : null}
    </Tela>
  )
}
