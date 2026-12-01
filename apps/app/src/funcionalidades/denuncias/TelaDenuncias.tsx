import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { paraTraduzir, useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import type { Denuncia, EstadoDaDenuncia, RecursoDenunciavel } from '@/servicos/contratoDosModulos'
import { AvisoDeFalha } from '@/ui/Falha'
import { formatarDataEHora } from '@/utilidades/formatos'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { CaixaDeMarcar } from '@/ui/CaixaDeMarcar'
import { Campo } from '@/ui/Campo'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { ListaDeOpcoes } from '@/ui/ListaDeOpcoes'
import { Segmentos } from '@/ui/Segmentos'
import { Texto } from '@/ui/Texto'

import { usePode } from '../comunidade/permissoes'
import { VazioComSol } from '../entrada/VazioComSol'
import { naComunidade } from '../eventos/consultas'
import { TelaDaComunidade } from '../navegacao/TelaDaComunidade'
import { NOME_DO_MOTIVO } from './BotaoDenunciar'

const NOME_DO_RECURSO: Readonly<Record<RecursoDenunciavel, string>> = {
  pedido_oracao: paraTraduzir('Pedido de oração'),
  sugestao: paraTraduzir('Sugestão'),
  aviso: paraTraduzir('Aviso'),
}

const NOME_DO_ESTADO: Readonly<Record<EstadoDaDenuncia, string>> = {
  aberta: paraTraduzir('Abertas'),
  procedente: paraTraduzir('Procedentes'),
  improcedente: paraTraduzir('Improcedentes'),
}

/** Rota `/denuncias`: fila da administração (quem denunciou não aparece). */
export function TelaDenuncias() {
  const { t } = useIdioma()
  const pode = usePode()
  return (
    <TelaDaComunidade
      oQue={t('as denúncias')}
      titulo={t('Denúncias')}
      descricao={t(
        'Conteúdos que alguém da comunidade apontou como problema. Quem denunciou não aparece.',
      )}
    >
      {(c) =>
        pode('denuncia', 'ler') ? (
          <Fila comunidadeId={c.id} />
        ) : (
          <Aviso tipo="alerta" titulo={t('Só a administração')}>
            {t('A fila de denúncias fica com os administradores da comunidade.')}
          </Aviso>
        )
      }
    </TelaDaComunidade>
  )
}

function Fila({ comunidadeId }: { comunidadeId: string }) {
  const { t } = useIdioma()
  const [estado, setEstado] = useState<EstadoDaDenuncia>('aberta')
  const lista = useQuery({
    queryKey: CHAVES.denuncias(comunidadeId, estado),
    queryFn: () =>
      api
        .get<{ denuncias: Denuncia[] }>(`${naComunidade(comunidadeId)}/denuncias?estado=${estado}`)
        .then((r) => r.denuncias),
  })
  return (
    <>
      <Segmentos
        rotulo={t('Situação')}
        valor={estado}
        aoMudar={setEstado}
        segmentos={(Object.keys(NOME_DO_ESTADO) as EstadoDaDenuncia[]).map((v) => ({
          valor: v,
          rotulo: t(NOME_DO_ESTADO[v]),
        }))}
      />
      {lista.isPending ? (
        <Esqueleto rotulo={t('Carregando as denúncias')}>
          <CartaoDeEsqueleto titulo />
        </Esqueleto>
      ) : lista.error ? (
        <AvisoDeFalha erro={lista.error} aoTentarDeNovo={() => void lista.refetch()} />
      ) : lista.data.length === 0 ? (
        <VazioComSol
          pose={estado === 'aberta' ? 'pleno' : 'escondido'}
          titulo={estado === 'aberta' ? t('Nenhuma denúncia aberta') : t('Nada por aqui')}
          descricao={t(
            'Quando alguém denunciar um aviso, uma sugestão ou um pedido de oração público, aparece aqui.',
          )}
          acao={{
            titulo: t('Ver os avisos'),
            variante: 'secundario',
            aoPressionar: () => router.push('/avisos'),
          }}
        />
      ) : (
        lista.data.map((d) => <ItemDaFila key={d.id} comunidadeId={comunidadeId} denuncia={d} />)
      )}
    </>
  )
}

function ItemDaFila({ comunidadeId, denuncia: d }: { comunidadeId: string; denuncia: Denuncia }) {
  const { t, idioma } = useIdioma()
  const consultas = useQueryClient()
  const [decisao, setDecisao] = useState<'procedente' | 'improcedente' | null>(null)
  const [resolucao, setResolucao] = useState('')
  const [retirar, setRetirar] = useState(false)
  const resolver = useMutation({
    mutationFn: () =>
      api.patch(`${naComunidade(comunidadeId)}/denuncias/${d.id}`, {
        estado: decisao,
        resolucao: resolucao.trim() || null,
        retirarConteudo: decisao === 'procedente' && retirar,
      }),
    onSuccess: () =>
      Promise.all([
        consultas.invalidateQueries({ queryKey: ['c', comunidadeId, 'denuncias'] }),
        consultas.invalidateQueries({ queryKey: CHAVES.avisos(comunidadeId) }),
        consultas.invalidateQueries({ queryKey: CHAVES.sugestoes(comunidadeId) }),
      ]),
  })
  const abrir =
    d.recursoTipo === 'aviso'
      ? () => router.push({ pathname: '/avisos/[avisoId]', params: { avisoId: d.recursoId } })
      : d.recursoTipo === 'sugestao'
        ? () =>
            router.push({
              pathname: '/sugestoes/[sugestaoId]',
              params: { sugestaoId: d.recursoId },
            })
        : null

  return (
    <CartaoDeVidro>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: ESPACO.e8 }}>
        <Chip texto={t(NOME_DO_RECURSO[d.recursoTipo])} tom="neutro" />
        <Chip texto={t(NOME_DO_MOTIVO[d.motivo])} tom="alerta" />
        {d.conteudoRetirado ? <Chip texto={t('Conteúdo retirado')} tom="erro" /> : null}
      </View>
      <Texto variante="meta" cor="textoSuave">
        {t('Recebida em {{data}}', { data: formatarDataEHora(d.criadoEm, idioma) })}
      </Texto>
      {d.detalhe ? <Texto>{d.detalhe}</Texto> : null}
      {d.resolucao ? (
        <Texto variante="corpo">{t('Resolução: {{texto}}', { texto: d.resolucao })}</Texto>
      ) : null}
      {abrir ? (
        <Botao
          titulo={t('Ver o conteúdo')}
          icone="mostrar"
          variante="secundario"
          aoPressionar={abrir}
        />
      ) : (
        <Texto variante="legenda" cor="textoSuave">
          {t(
            'Pedidos de oração só abrem para quem pode lê-los. Se for da comunidade, ele está na tela Oração.',
          )}
        </Texto>
      )}
      {d.estado === 'aberta' ? (
        <>
          <ListaDeOpcoes
            rotulo={t('Decisão')}
            valor={decisao}
            aoMudar={setDecisao}
            opcoes={[
              {
                valor: 'procedente',
                rotulo: t('Procedente'),
                descricao: t('O conteúdo tem mesmo um problema.'),
              },
              {
                valor: 'improcedente',
                rotulo: t('Improcedente'),
                descricao: t('Está tudo certo com o conteúdo.'),
              },
            ]}
          />
          {decisao === 'procedente' ? (
            <CaixaDeMarcar
              rotulo={t('Retirar o conteúdo')}
              descricao={t('Some para todos. Quem escreveu não é avisado automaticamente.')}
              marcada={retirar}
              aoMudar={setRetirar}
            />
          ) : null}
          <Campo
            rotulo={t('Anotação (opcional)')}
            value={resolucao}
            onChangeText={setResolucao}
            multiline
            maxLength={500}
          />
          {resolver.error ? <AvisoDeFalha erro={resolver.error} /> : null}
          <Botao
            titulo={t('Registrar decisão')}
            desabilitado={decisao === null}
            motivo={t('Escolha procedente ou improcedente.')}
            carregando={resolver.isPending}
            aoPressionar={() => resolver.mutate()}
          />
        </>
      ) : null}
    </CartaoDeVidro>
  )
}
