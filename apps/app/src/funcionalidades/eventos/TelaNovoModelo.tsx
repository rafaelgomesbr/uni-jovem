import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CATEGORIAS_SUGERIDAS } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { useRef, useState } from 'react'
import { View } from 'react-native'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import { anunciar } from '@/ui/anunciar'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { BotaoDoCabecalho } from '@/ui/BotaoDoCabecalho'
import { BotoesDeOrdem, mover } from '@/ui/BotoesDeOrdem'
import { Campo } from '@/ui/Campo'
import { CampoDeDuracao } from '@/ui/CampoDeDuracao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { DURACOES_DA_ETAPA } from '@/ui/duracoes'
import { AvisoDeFalha } from '@/ui/Falha'
import { useConfirmarDescarte, useTravaDeEnvio, voltarOu } from '@/ui/navegacao'
import { Secao } from '@/ui/Secao'
import { RolarAoTopoQuando, Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'

import { usePode } from '../comunidade/permissoes'
import { SemComunidade } from '../navegacao/SemComunidade'
import { naComunidade } from './consultas'
import { resumoDoModelo } from './PreviaDoModelo'

interface EtapaDoRascunho {
  chave: number
  titulo: string
  duracao: string
}

/** O limite da API para as etapas de um modelo. */
const MAXIMO_DE_ETAPAS = 50

/** A categoria não aparece aqui: quem cria o encontro a escolhe em "Mais opções". */
const CATEGORIA_DO_MODELO = CATEGORIAS_SUGERIDAS[0]

/**
 * Rota `/modelos/novo` (pedido do dono, 11/12/2026): criar um modelo de roteiro sem precisar de um
 * encontro pronto. Só o nome e as etapas, cada uma com a duração escolhida na lista; subir e descer
 * ficam à vista. "Criar" no cabeçalho (D87).
 */
export function TelaNovoModelo() {
  const { t } = useIdioma()
  const { comunidadeAtiva } = useSessao()
  const pode = usePode()
  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo={t('Novo modelo')}>
        <SemComunidade oQue={t('os modelos')} />
      </Tela>
    )
  }
  if (!pode('modelo', 'gerenciar')) {
    return (
      <Tela pilha titulo={t('Novo modelo')}>
        <Aviso tipo="info" titulo={t('Só a organização cria modelos')}>
          {t('Fale com quem organiza a sua igreja para criar um modelo.')}
        </Aviso>
      </Tela>
    )
  }
  return <Formulario comunidadeId={comunidadeAtiva.id} />
}

function Formulario({ comunidadeId }: { comunidadeId: string }) {
  const { t } = useIdioma()
  const consultas = useQueryClient()
  const trava = useTravaDeEnvio()
  const proxima = useRef(1)
  const [nome, setNome] = useState('')
  const [etapas, setEtapas] = useState<readonly EtapaDoRascunho[]>([
    { chave: 0, titulo: '', duracao: '10' },
  ])
  // Só depois do primeiro "Criar" a tela aponta o que falta.
  const [conferir, setConferir] = useState(false)
  const mudou = !!nome.trim() || etapas.length > 1 || etapas.some((e) => !!e.titulo.trim())
  const liberar = useConfirmarDescarte(mudou)

  const salvar = useMutation({
    mutationFn: () =>
      api.post(`${naComunidade(comunidadeId)}/modelos`, {
        nome: nome.trim(),
        categoria: CATEGORIA_DO_MODELO,
        etapas: etapas.map((e) => ({ titulo: e.titulo.trim(), duracaoMin: Number(e.duracao) })),
      }),
    onSuccess: async () => {
      await consultas.invalidateQueries({ queryKey: CHAVES.modelos(comunidadeId) })
      mostrarToast({ texto: t('Modelo {{nome}} criado.', { nome: nome.trim() }) })
      liberar()
      voltarOu('/modelos')
    },
    onError: trava.soltar,
  })

  const erroDoNome = nome.trim().length < 2 ? t('Escreva o nome do modelo.') : null
  const semNome = etapas.some((e) => !e.titulo.trim())

  function enviar() {
    setConferir(true)
    if (erroDoNome || semNome || etapas.length === 0) return
    if (!trava.pegar()) return
    salvar.mutate()
  }

  function mudar(chave: number, dados: Partial<EtapaDoRascunho>) {
    setEtapas((atual) => atual.map((e) => (e.chave === chave ? { ...e, ...dados } : e)))
  }

  function adicionar() {
    const chave = proxima.current++
    setEtapas((atual) => [...atual, { chave, titulo: '', duracao: '10' }])
  }

  function moverEtapa(de: number, para: number) {
    setEtapas((atual) => mover(atual, de, para))
    anunciar(
      t('{{etapa}} agora é a etapa {{n}} de {{total}}.', {
        etapa: etapas[de]?.titulo.trim() || t('A etapa'),
        n: para + 1,
        total: etapas.length,
      }),
    )
  }

  return (
    <Tela
      pilha
      titulo={t('Novo modelo')}
      descricao={t('Um roteiro pronto para usar em vários encontros.')}
      acao={
        <BotaoDoCabecalho titulo={t('Criar')} carregando={salvar.isPending} aoPressionar={enviar} />
      }
    >
      <RolarAoTopoQuando pedido={salvar.isError ? salvar.submittedAt : 0} />
      {salvar.error ? (
        <AvisoDeFalha erro={salvar.error} titulo={t('O modelo não foi criado')} />
      ) : null}
      <CartaoDeVidro opaco>
        <Campo
          rotulo={t('Nome do modelo')}
          value={nome}
          onChangeText={setNome}
          erro={conferir ? erroDoNome : null}
          exemplo={t('Culto jovem')}
          maxLength={80}
        />
      </CartaoDeVidro>
      <Secao titulo={t('Etapas, na ordem')}>
        {etapas.map((e, i) => {
          const como = e.titulo.trim() || t('etapa {{n}}', { n: i + 1 })
          return (
            <CartaoDeVidro key={e.chave} opaco intervalo={ESPACO.e12}>
              <Campo
                rotulo={t('Nome da etapa {{n}}', { n: i + 1 })}
                value={e.titulo}
                onChangeText={(v) => mudar(e.chave, { titulo: v })}
                erro={conferir && !e.titulo.trim() ? t('Dê um nome à etapa.') : null}
                exemplo={t('Louvor')}
                maxLength={120}
              />
              <CampoDeDuracao
                rotulo={t('Duração da etapa {{n}}', { n: i + 1 })}
                duracoes={DURACOES_DA_ETAPA}
                valor={e.duracao}
                aoMudar={(v) => mudar(e.chave, { duracao: v })}
              />
              {etapas.length > 1 ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e12 }}>
                  <BotoesDeOrdem
                    nome={como}
                    posicao={i}
                    total={etapas.length}
                    aoSubir={() => moverEtapa(i, i - 1)}
                    aoDescer={() => moverEtapa(i, i + 1)}
                  />
                  <View style={{ flex: 1, alignItems: 'flex-end' }}>
                    <Botao
                      titulo={t('Remover etapa')}
                      variante="destrutivo"
                      tamanho="compacto"
                      rotuloAcessivel={t('Remover a etapa {{etapa}}', { etapa: como })}
                      aoPressionar={() =>
                        setEtapas((atual) => atual.filter((x) => x.chave !== e.chave))
                      }
                    />
                  </View>
                </View>
              ) : null}
            </CartaoDeVidro>
          )
        })}
      </Secao>
      <Texto variante="apoio" tabular>
        {t('Total: {{resumo}}', {
          resumo: resumoDoModelo(
            etapas.map((e) => ({ duracaoMin: Number(e.duracao) })),
            t,
          ),
        })}
      </Texto>
      {etapas.length < MAXIMO_DE_ETAPAS ? (
        <Botao
          titulo={t('Adicionar etapa')}
          icone="adicionar"
          variante="secundario"
          tamanho="grande"
          larguraTotal
          aoPressionar={adicionar}
        />
      ) : null}
    </Tela>
  )
}
