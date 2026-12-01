import type { Idioma } from '@uj/dominio'
import { useState } from 'react'

import { idiomaAtivo, paraTraduzir, traduzirPara, useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import type { DetalheDoEvento, Material, Tarefa } from '@/servicos/contratoDosEventos'
import { Botao } from '@/ui/Botao'
import { CaixaDeMarcar } from '@/ui/CaixaDeMarcar'
import { Campo } from '@/ui/Campo'
import { CampoDeData } from '@/ui/CampoDeMomento'
import { AvisoDeFalha } from '@/ui/Falha'
import { FolhaNaTela } from '@/ui/FolhaNaTela'
import { mostrarToast } from '@/ui/Toast'
import {
  dataDoInstante,
  diaDaSemana,
  diasCurtos,
  instanteDeDataEHora,
  type DataLocal,
} from '@/utilidades/datas'

import { useMeuVinculo } from '../comunidade/consultas'
import { MOTIVO_SO_PARA_CONSULTA, usePode, useSoParaConsulta } from '../comunidade/permissoes'
import { SeletorDePessoa } from '../comunidade/SeletorDePessoa'
import { useMarcarNoEvento } from '../offline/acoes'
import { MENSAGEM_EXIGE_CONEXAO } from '../offline/mensagens'
import type { ModoLocal } from '../offline/vistaLocal'
import { CartaoDePreparacao, ComRemover } from './CartaoDePreparacao'
import { useMudancaNoEvento, useRemocaoNoEvento } from './mutacoes'

interface Props {
  evento: DetalheDoEvento
  comunidadeId: string
}

interface PropsDaSecao extends Props {
  /** Cópia preparada, sem conexão: só marcar; criar e remover exigem internet. */
  local?: ModoLocal
}

const PENDENTE = paraTraduzir(
  'Pendente de envio: feito neste aparelho, vai quando a internet voltar',
)

const MOTIVO_SO_RESPONSAVEL = paraTraduzir('Só a pessoa responsável ou a organização marca')

/** "sex, 27/11" (o ano fica de fora: o prazo é sempre perto do evento). */
export function diaCurto(iso: string, fuso: string, idioma: Idioma = idiomaAtivo()): string {
  const dia = dataDoInstante(iso, fuso)
  return `${diasCurtos(idioma)[diaDaSemana(dia)]}, ${dia.slice(8, 10)}/${dia.slice(5, 7)}`
}

/** "Ana Souza · até sex, 27/11" ou "Ana Souza · feito em sáb, 21/11" (quadro 03b). */
export function descreverTarefa(
  tarefa: Tarefa,
  fuso: string,
  idioma: Idioma = idiomaAtivo(),
): string {
  return [
    tarefa.responsavelNome ?? traduzirPara(idioma, 'Sem responsável'),
    tarefa.concluidaEm
      ? traduzirPara(idioma, 'feito em {{dia}}', {
          dia: diaCurto(tarefa.concluidaEm, fuso, idioma),
        })
      : tarefa.prazo
        ? traduzirPara(idioma, 'até {{dia}}', { dia: diaCurto(tarefa.prazo, fuso, idioma) })
        : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** Tarefas do evento. A própria pessoa conclui as suas; a organização gerencia todas. */
export function SecaoTarefas({ evento, comunidadeId, local }: PropsDaSecao) {
  const { t, idioma } = useIdioma()
  const pode = usePode()
  // ADR 0011: só para consulta, a caixa trava pelo estado da comunidade, não por ser de outra pessoa.
  const soConsulta = useSoParaConsulta()
  const euOnline = useMeuVinculo()
  const eu = local ? local.eu : euOnline
  const gerenciar = pode('tarefa', 'gerenciar')
  const [nova, setNova] = useState(false)
  const concluir = useMarcarNoEvento(comunidadeId, evento.id, 'tarefa', {
    local: local !== undefined,
    eu,
  })
  const remover = useRemocaoNoEvento(comunidadeId, evento.id)
  if (!gerenciar && evento.tarefas.length === 0) return null

  return (
    <>
      <CartaoDePreparacao
        sobrancelha={t('Tarefas')}
        vazio={t('Nenhuma tarefa ainda. Divida o que precisa ser feito antes do encontro.')}
        erro={concluir.error ?? remover.error}
        editavel={gerenciar && !local}
        adicionar={
          gerenciar
            ? local
              ? {
                  titulo: t('Adicionar tarefa'),
                  aoPressionar: () => undefined,
                  motivo: t('{{aviso}} Sem internet, dá para concluir e reabrir.', {
                    aviso: t(MENSAGEM_EXIGE_CONEXAO),
                  }),
                }
              : { titulo: t('Adicionar tarefa'), aoPressionar: () => setNova(true) }
            : null
        }
        itens={evento.tarefas.map((tarefa) => {
          const podeMarcar = pode('tarefa', 'concluir', {
            proprio: eu !== null && tarefa.responsavelVinculoId === eu,
          })
          const descricao = [
            descreverTarefa(tarefa, evento.fuso, idioma),
            podeMarcar ? null : soConsulta ? t(MOTIVO_SO_PARA_CONSULTA) : t(MOTIVO_SO_RESPONSAVEL),
            local?.pendentes.has(tarefa.id) ? t(PENDENTE) : null,
          ]
            .filter(Boolean)
            .join('. ')
          return {
            chave: tarefa.id,
            no: (editando: boolean) => (
              <ComRemover
                editando={editando}
                rotulo={t('Remover a tarefa {{titulo}}', { titulo: tarefa.titulo })}
                aoRemover={() =>
                  void remover.pedir(`tarefas/${tarefa.id}`, t('Remover esta tarefa?'))
                }
              >
                <CaixaDeMarcar
                  rotulo={tarefa.titulo}
                  descricao={descricao}
                  marcada={tarefa.concluidaEm !== null}
                  desabilitada={!podeMarcar || concluir.isPending}
                  aoMudar={(marcada) =>
                    concluir.mutate({ id: tarefa.id, valor: marcada, rotulo: tarefa.titulo })
                  }
                />
              </ComRemover>
            ),
          }
        })}
      />
      {gerenciar && !local ? (
        <NovaTarefa
          evento={evento}
          comunidadeId={comunidadeId}
          aberta={nova}
          aoFechar={() => setNova(false)}
        />
      ) : null}
    </>
  )
}

function NovaTarefa({
  evento,
  comunidadeId,
  aberta,
  aoFechar,
}: Props & { aberta: boolean; aoFechar: () => void }) {
  const { t } = useIdioma()
  const [titulo, setTitulo] = useState('')
  const [prazo, setPrazo] = useState<DataLocal | null>(null)
  const [responsavel, setResponsavel] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const criar = useMudancaNoEvento(comunidadeId, evento.id, (base, corpo: object) =>
    api.post(`${base}/tarefas`, corpo),
  )

  function salvar() {
    if (titulo.trim().length < 2) {
      setErro(t('Descreva a tarefa.'))
      return
    }
    setErro(null)
    criar.mutate(
      {
        titulo: titulo.trim(),
        responsavelVinculoId: responsavel,
        // Prazo é o fim do dia, no fuso do evento.
        prazo: prazo ? instanteDeDataEHora(prazo, '23:59', evento.fuso) : null,
      },
      {
        onSuccess: () => {
          mostrarToast({ texto: t('Tarefa adicionada.') })
          setTitulo('')
          setPrazo(null)
          setResponsavel(null)
          aoFechar()
        },
      },
    )
  }

  return (
    <FolhaNaTela aberta={aberta} titulo={t('Adicionar tarefa')} aoFechar={aoFechar}>
      <Campo
        rotulo={t('O que precisa ser feito')}
        value={titulo}
        onChangeText={setTitulo}
        erro={erro}
        exemplo={t('Comprar o brinde')}
        maxLength={200}
      />
      <CampoDeData
        rotulo={t('Prazo')}
        opcional
        valor={prazo}
        aoMudar={(v) => setPrazo(v as DataLocal)}
        ajuda={t('Vale até o fim do dia escolhido.')}
      />
      <SeletorDePessoa
        comunidadeId={comunidadeId}
        rotulo={t('Responsável')}
        valor={responsavel}
        aoMudar={setResponsavel}
        permitirNinguem
      />
      {criar.error ? (
        <AvisoDeFalha erro={criar.error} titulo={t('A tarefa não foi salva')} />
      ) : null}
      <Botao
        titulo={t('Salvar tarefa')}
        tamanho="grande"
        larguraTotal
        carregando={criar.isPending}
        aoPressionar={salvar}
      />
    </FolhaNaTela>
  )
}

/** Materiais: qualquer pessoa marca "providenciado"; a organização cadastra. */
export function SecaoMateriais({ evento, comunidadeId, local }: PropsDaSecao) {
  const { t } = useIdioma()
  const pode = usePode()
  const gerenciar = pode('material', 'gerenciar')
  const [novo, setNovo] = useState(false)
  const marcar = useMudancaNoEvento(
    comunidadeId,
    evento.id,
    (base, v: { id: string; providenciado: boolean }) =>
      api.patch(`${base}/materiais/${v.id}`, { providenciado: v.providenciado }),
  )
  const remover = useRemocaoNoEvento(comunidadeId, evento.id)
  if (!gerenciar && evento.materiais.length === 0) return null

  const descrever = (m: Material) =>
    [
      m.quantidade,
      m.responsavelNome ? t('com {{nome}}', { nome: m.responsavelNome }) : null,
      m.providenciadoEm ? t('providenciado') : t('a providenciar'),
    ]
      .filter(Boolean)
      .join(' · ')

  return (
    <>
      <CartaoDePreparacao
        sobrancelha={t('Materiais')}
        vazio={t(
          'Nenhum material listado. Anote o que precisa estar no lugar: som, cabos, lanche.',
        )}
        erro={marcar.error ?? remover.error}
        editavel={gerenciar && !local}
        adicionar={
          gerenciar && !local
            ? { titulo: t('Adicionar material'), aoPressionar: () => setNovo(true) }
            : null
        }
        itens={evento.materiais.map((m) => ({
          chave: m.id,
          no: (editando: boolean) => (
            <ComRemover
              editando={editando}
              rotulo={t('Remover o material {{nome}}', { nome: m.nome })}
              aoRemover={() => void remover.pedir(`materiais/${m.id}`, t('Remover este material?'))}
            >
              <CaixaDeMarcar
                rotulo={m.nome}
                descricao={`${descrever(m)}${local ? `. ${t(MENSAGEM_EXIGE_CONEXAO)}` : ''}`}
                marcada={m.providenciadoEm !== null}
                desabilitada={marcar.isPending || local !== undefined}
                aoMudar={(marcada) => marcar.mutate({ id: m.id, providenciado: marcada })}
              />
            </ComRemover>
          ),
        }))}
      />
      {gerenciar && !local ? (
        <NovoMaterial
          evento={evento}
          comunidadeId={comunidadeId}
          aberta={novo}
          aoFechar={() => setNovo(false)}
        />
      ) : null}
    </>
  )
}

function NovoMaterial({
  evento,
  comunidadeId,
  aberta,
  aoFechar,
}: Props & { aberta: boolean; aoFechar: () => void }) {
  const { t } = useIdioma()
  const [nome, setNome] = useState('')
  const [quantidade, setQuantidade] = useState('')
  const [responsavel, setResponsavel] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const criar = useMudancaNoEvento(comunidadeId, evento.id, (base, corpo: object) =>
    api.post(`${base}/materiais`, corpo),
  )

  function salvar() {
    if (!nome.trim()) {
      setErro(t('Diga qual é o material.'))
      return
    }
    setErro(null)
    criar.mutate(
      {
        nome: nome.trim(),
        quantidade: quantidade.trim() || null,
        responsavelVinculoId: responsavel,
      },
      {
        onSuccess: () => {
          mostrarToast({ texto: t('Material adicionado.') })
          setNome('')
          setQuantidade('')
          setResponsavel(null)
          aoFechar()
        },
      },
    )
  }

  return (
    <FolhaNaTela aberta={aberta} titulo={t('Adicionar material')} aoFechar={aoFechar}>
      <Campo
        rotulo={t('Material')}
        value={nome}
        onChangeText={setNome}
        erro={erro}
        exemplo={t('Caixa de som')}
        maxLength={200}
      />
      <Campo
        rotulo={t('Quantidade')}
        opcional
        value={quantidade}
        onChangeText={setQuantidade}
        exemplo={t('2 unidades')}
        maxLength={60}
      />
      <SeletorDePessoa
        comunidadeId={comunidadeId}
        rotulo={t('Quem providencia')}
        valor={responsavel}
        aoMudar={setResponsavel}
        permitirNinguem
      />
      {criar.error ? (
        <AvisoDeFalha erro={criar.error} titulo={t('O material não foi salvo')} />
      ) : null}
      <Botao
        titulo={t('Salvar material')}
        tamanho="grande"
        larguraTotal
        carregando={criar.isPending}
        aoPressionar={salvar}
      />
    </FolhaNaTela>
  )
}
