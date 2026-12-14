import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ESPACO } from '@uj/tokens'
import { useState } from 'react'
import { View } from 'react-native'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import type { VersiculoDaComunidade } from '@/servicos/contrato'
import { Botao } from '@/ui/Botao'
import { Campo } from '@/ui/Campo'
import { Cartao } from '@/ui/Cartao'
import { AvisoDeFalha } from '@/ui/Falha'
import { Interruptor } from '@/ui/Interruptor'
import { ListaDeOpcoes } from '@/ui/ListaDeOpcoes'
import { Secao } from '@/ui/Secao'
import { mostrarToast } from '@/ui/Toast'

import { useDetalheDaComunidade } from '../comunidade/consultas'
import { usePode } from '../comunidade/permissoes'

type Fonte = VersiculoDaComunidade['fonte']
type Mudanca = Partial<VersiculoDaComunidade>

/**
 * O que a administração decide sobre o versículo da comunidade (D138), na tela do versículo: de
 * onde ele vem (a lista pronta, um por dia, ou o que a liderança escreve) e se aparece no Início
 * para todos. Escolher "A liderança escolhe" abre o versículo e a referência; vale depois de
 * "Salvar o versículo". As outras mudanças valem na hora.
 */
export function EscolhaDaLideranca() {
  const { comunidadeAtiva } = useSessao()
  const pode = usePode()
  const configura = pode('comunidade', 'configurar') && comunidadeAtiva?.estado === 'ativa'
  const detalhe = useDetalheDaComunidade(configura ? (comunidadeAtiva?.id ?? null) : null)
  const versiculo = detalhe.data?.versiculo
  if (!configura || !comunidadeAtiva || !versiculo) return null
  return (
    <Escolha
      key={`${versiculo.fonte}:${versiculo.texto ?? ''}:${versiculo.referencia ?? ''}`}
      comunidadeId={comunidadeAtiva.id}
      nome={comunidadeAtiva.nome}
      versiculo={versiculo}
    />
  )
}

function Escolha({
  comunidadeId,
  nome,
  versiculo,
}: {
  comunidadeId: string
  nome: string
  versiculo: VersiculoDaComunidade
}) {
  const { t } = useIdioma()
  const consultas = useQueryClient()
  const [fonte, setFonte] = useState<Fonte>(versiculo.fonte)
  const [texto, setTexto] = useState(versiculo.texto ?? '')
  const [referencia, setReferencia] = useState(versiculo.referencia ?? '')
  const [erro, setErro] = useState<string | null>(null)

  const salvar = useMutation({
    mutationFn: (mudanca: Mudanca) =>
      api.patch(`/api/v1/c/${comunidadeId}`, { versiculo: mudanca }),
    onSuccess: async (_r, mudanca) => {
      mostrarToast({
        texto:
          mudanca.noInicio === true
            ? t('O versículo aparece no Início de todos.')
            : mudanca.noInicio === false
              ? t('O versículo saiu do Início.')
              : mudanca.fonte === 'sorteado'
                ? t('Pronto. Um versículo por dia, da lista pronta.')
                : t('Versículo salvo. Todos veem no Início.'),
      })
      await consultas.invalidateQueries({ queryKey: CHAVES.comunidade(comunidadeId) })
    },
  })

  const textoLimpo = texto.trim()
  const referenciaLimpa = referencia.trim()
  const mudouOEscrito =
    textoLimpo !== (versiculo.texto ?? '') || referenciaLimpa !== (versiculo.referencia ?? '')
  const precisaSalvar = fonte === 'escolhido' && (versiculo.fonte !== 'escolhido' || mudouOEscrito)

  function escolherFonte(nova: Fonte) {
    setFonte(nova)
    setErro(null)
    // Voltar à lista pronta vale na hora; o escolhido espera o texto.
    if (nova === 'sorteado' && versiculo.fonte !== 'sorteado') salvar.mutate({ fonte: 'sorteado' })
  }

  function salvarOEscrito() {
    if (textoLimpo.length < 3 || referenciaLimpa.length < 2) {
      setErro(t('Escreva o versículo e de onde ele é, como Salmos 119:105.'))
      return
    }
    setErro(null)
    salvar.mutate({ fonte: 'escolhido', texto: textoLimpo, referencia: referenciaLimpa })
  }

  return (
    <Secao titulo={t('Para {{nome}}', { nome })}>
      <View style={{ gap: ESPACO.e12 }}>
        {salvar.error ? (
          <AvisoDeFalha erro={salvar.error} titulo={t('O versículo não mudou')} />
        ) : null}
        <ListaDeOpcoes
          rotulo={t('De onde vem')}
          valor={fonte}
          aoMudar={escolherFonte}
          opcoes={[
            {
              valor: 'sorteado',
              rotulo: t('Um por dia, sorteado'),
              descricao: t('De uma lista pronta'),
            },
            {
              valor: 'escolhido',
              rotulo: t('A liderança escolhe'),
              descricao: t('Você escreve o da semana'),
            },
          ]}
        />
        {fonte === 'escolhido' ? (
          <Cartao intervalo={ESPACO.e16}>
            <Campo
              rotulo={t('O versículo')}
              value={texto}
              onChangeText={setTexto}
              multiline
              maxLength={600}
              erro={erro}
            />
            <Campo
              rotulo={t('De onde é')}
              exemplo="Salmos 119:105"
              value={referencia}
              onChangeText={setReferencia}
              maxLength={60}
            />
            {precisaSalvar ? (
              <Botao
                titulo={t('Salvar o versículo')}
                carregando={salvar.isPending}
                aoPressionar={salvarOEscrito}
              />
            ) : null}
          </Cartao>
        ) : null}
        <Cartao>
          <Interruptor
            rotulo={t('Mostrar no Início')}
            descricao={t('Para toda a comunidade')}
            ligado={
              salvar.isPending && salvar.variables?.noInicio !== undefined
                ? salvar.variables.noInicio
                : versiculo.noInicio
            }
            desabilitado={salvar.isPending}
            aoMudar={(ligado) => salvar.mutate({ noInicio: ligado })}
          />
        </Cartao>
      </View>
    </Secao>
  )
}
