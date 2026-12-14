import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
import { useIdioma, type Traduzir } from '@/i18n'
import { localDoIntl } from '@/i18n/formatos'
import { api } from '@/servicos/api'
import type { ComunidadeDoVinculo, DetalheDaComunidade } from '@/servicos/contrato'
import { Botao } from '@/ui/Botao'
import { Campo } from '@/ui/Campo'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { AvisoDeFalha } from '@/ui/Falha'
import { Interruptor } from '@/ui/Interruptor'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { Tela } from '@/ui/Tela'
import { mostrarToast } from '@/ui/Toast'

import { useLocais, useModelos } from '../eventos/consultas'
import { usePermissoesDaFrequencia } from '../frequencia/permissoes'
import { SemComunidade } from '../navegacao/SemComunidade'
import { useAtalhosDoMural } from './atalhosDoMural'
import { useDetalheDaComunidade, useMural } from './consultas'
import { usePode } from './permissoes'

/** "Novembro está pronto": o resumo que abre é o do mês que já fechou. */
export function mesDoResumo(idioma: Parameters<typeof localDoIntl>[0], agora = new Date()): string {
  const nome = new Date(agora.getFullYear(), agora.getMonth() - 1, 1).toLocaleDateString(
    localDoIntl(idioma),
    { month: 'long' },
  )
  return nome.charAt(0).toUpperCase() + nome.slice(1)
}

function contagem(n: number | undefined, um: string, varios: string, nenhum: string, t: Traduzir) {
  if (n === undefined) return undefined
  if (n === 0) return nenhum
  return t(um, { n, plural: varios })
}

/**
 * "Ajustes de Jovens Esperança" (rota `/ajustes-da-comunidade`, versão C, D133 e D136): o nome e a
 * chave "Quem entra espera aprovação" em cima, para a administração; depois Lugares, Modelos de
 * roteiro e o Resumo do mês, como no protótipo; o resto da organização (pedidos, convidar,
 * relatórios, denúncias, configurações) numa seção só; e o que apaga por último. Cada linha só
 * para quem a matriz deixa.
 */
export function TelaAjustesDaComunidade() {
  const { t } = useIdioma()
  const { comunidadeAtiva } = useSessao()
  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo={t('Ajustes da comunidade')}>
        <SemComunidade />
      </Tela>
    )
  }
  return <Ajustes comunidade={comunidadeAtiva} />
}

/** Cada linha dos Ajustes, pela matriz; a mesma conta decide se "Ajustes de ..." aparece. */
function useLinhasDosAjustes(ativa: boolean) {
  const pode = usePode()
  const { verPedidos } = useAtalhosDoMural(ativa)
  const { verResumo } = usePermissoesDaFrequencia()
  const linhas = {
    configura: pode('comunidade', 'configurar') && ativa,
    verPedidos,
    verResumo,
    verLugares: pode('evento', 'editar'),
    verModelos: pode('modelo', 'ler'),
    verCodigo: pode('comunidade', 'ver_codigo') && ativa,
    verRelatorios: pode('relatorio', 'ler'),
    verDenuncias: pode('denuncia', 'ler'),
    limpar: pode('evento', 'limpar_proximos') && ativa,
    excluir: pode('comunidade', 'excluir'),
  }
  return { ...linhas, alguma: Object.values(linhas).some(Boolean) }
}

/** Quem vê a linha "Ajustes de ..." em Suas comunidades: quem tem ao menos um ajuste para mexer. */
export function useTemAjustesDaComunidade(ativa: boolean): boolean {
  return useLinhasDosAjustes(ativa).alguma
}

function Ajustes({ comunidade }: { comunidade: ComunidadeDoVinculo }) {
  const { t, idioma } = useIdioma()
  const ativa = comunidade.estado === 'ativa'
  const {
    configura,
    verPedidos,
    verResumo,
    verLugares,
    verModelos,
    verCodigo,
    verRelatorios,
    verDenuncias,
    limpar,
    excluir,
    alguma,
  } = useLinhasDosAjustes(ativa)
  const detalhe = useDetalheDaComunidade(configura ? comunidade.id : null)
  const locais = useLocais(verLugares ? comunidade.id : null)
  const modelos = useModelos(comunidade.id, verModelos)
  const mural = useMural(comunidade.id)

  const pedidos = verPedidos ? (mural.data?.organizacao?.pedidosDeEntrada ?? 0) : 0
  const nLocais = locais.data?.filter((l) => !l.arquivado).length
  const nModelos = modelos.data?.daComunidade.length

  const daComunidade = verLugares || verModelos || verResumo || configura
  const organizacao = verPedidos || verCodigo || verRelatorios || verDenuncias || configura
  const cuidado = limpar || excluir
  const titulo = t('Ajustes de {{nome}}', { nome: comunidade.nome })

  if (!alguma) {
    return (
      <Tela pilha titulo={titulo}>
        <EstadoVazio
          icone="ajustes"
          titulo={t('Só a liderança mexe nos ajustes')}
          descricao={t('Fale com quem administra a comunidade se algo precisar mudar.')}
          acao={{ titulo: t('Voltar'), variante: 'secundario', aoPressionar: () => router.back() }}
        />
      </Tela>
    )
  }

  return (
    <Tela pilha titulo={titulo}>
      {configura && detalhe.data ? (
        <NomeEEntrada key={detalhe.data.nome} detalhe={detalhe.data} />
      ) : null}

      {daComunidade ? (
        <Cartao lista>
          <Lista>
            {verLugares ? (
              <LinhaDeLista
                icone="local"
                titulo={t('Lugares')}
                descricao={contagem(
                  nLocais,
                  '{{n}} lugar',
                  '{{n}} lugares',
                  t('Nenhum lugar ainda'),
                  t,
                )}
                aoPressionar={() => router.push('/locais')}
              />
            ) : null}
            {verModelos ? (
              <LinhaDeLista
                icone="modelo"
                titulo={t('Modelos de roteiro')}
                descricao={contagem(
                  nModelos,
                  '{{n}} modelo',
                  '{{n}} modelos',
                  t('Só os modelos prontos'),
                  t,
                )}
                aoPressionar={() => router.push('/modelos')}
              />
            ) : null}
            {configura ? (
              <LinhaDeLista
                icone="versiculo"
                titulo={t('Versículo do dia')}
                descricao={
                  detalhe.data?.versiculo?.noInicio === false
                    ? t('Fora do Início')
                    : t('Aparece no Início')
                }
                aoPressionar={() => router.push('/versiculo')}
              />
            ) : null}
            {verResumo ? (
              <LinhaDeLista
                icone="relatorio"
                titulo={t('Resumo do mês')}
                descricao={t('{{mes}} está pronto', { mes: mesDoResumo(idioma) })}
                aoPressionar={() => router.push('/resumo-do-mes')}
              />
            ) : null}
          </Lista>
        </Cartao>
      ) : null}

      {organizacao ? (
        <Secao titulo={t('Organização')}>
          <Cartao lista>
            <Lista>
              {verPedidos ? (
                <LinhaDeLista
                  icone="convidar"
                  titulo={t('Pedidos de entrada')}
                  descricao={
                    pedidos
                      ? t('{{n}} pessoa esperando', {
                          n: pedidos,
                          plural: '{{n}} pessoas esperando',
                        })
                      : t('Ninguém esperando')
                  }
                  {...(pedidos > 0
                    ? {
                        extra: (
                          <Chip
                            situacao="novo"
                            texto={t('{{n}} novo', { n: pedidos, plural: '{{n}} novos' })}
                          />
                        ),
                      }
                    : {})}
                  aoPressionar={() => router.push('/pedidos-de-entrada')}
                />
              ) : null}
              {verCodigo ? (
                <LinhaDeLista
                  icone="qr"
                  titulo={t('Convidar pessoas')}
                  descricao={t('O código, o QR e a folha para a parede')}
                  aoPressionar={() => router.push('/codigo-da-comunidade')}
                />
              ) : null}
              {verRelatorios ? (
                <LinhaDeLista
                  icone="relatorio"
                  titulo={t('Relatórios')}
                  descricao={t('Presença, inscrições, convocações e atividade.')}
                  aoPressionar={() => router.push('/relatorios')}
                />
              ) : null}
              {verDenuncias ? (
                <LinhaDeLista
                  icone="denuncia"
                  titulo={t('Denúncias')}
                  descricao={t('Conteúdos apontados como problema.')}
                  aoPressionar={() => router.push('/denuncias')}
                />
              ) : null}
              {configura ? (
                <LinhaDeLista
                  icone="ajustes"
                  titulo={t('Configurações')}
                  descricao={t('Logotipo, cor, cidade, fuso, busca e quem pode entrar')}
                  aoPressionar={() => router.push('/configurar-comunidade')}
                />
              ) : null}
            </Lista>
          </Cartao>
        </Secao>
      ) : null}

      {cuidado ? (
        <Secao
          titulo={t('Cuidado: apaga dados')}
          rodape={t('Cada uma pede duas confirmações antes de apagar qualquer coisa.')}
        >
          <Cartao lista>
            <Lista>
              {limpar ? (
                <LinhaDeLista
                  icone="excluir"
                  titulo={t('Limpar próximos encontros')}
                  descricao={t('Apaga ou cancela todos os encontros que ainda não começaram.')}
                  aoPressionar={() => router.push('/limpar-proximos-encontros')}
                />
              ) : null}
              {excluir ? (
                <LinhaDeLista
                  icone="excluir"
                  titulo={t('Excluir a comunidade')}
                  descricao={t('Some para todos agora e é apagada de vez em 30 dias.')}
                  destrutivo
                  aoPressionar={() => router.push('/excluir-comunidade')}
                />
              ) : null}
            </Lista>
          </Cartao>
        </Secao>
      ) : null}
    </Tela>
  )
}

/**
 * O nome da comunidade, com "Salvar o nome" só quando ele muda, e a chave "Quem entra espera
 * aprovação", que vale na hora (D136). No modo "Só por convite" a chave não aparece: ela só
 * escolhe entre os dois modos com código, e o terceiro mora nas Configurações.
 */
function NomeEEntrada({ detalhe }: { detalhe: DetalheDaComunidade }) {
  const { t } = useIdioma()
  const consultas = useQueryClient()
  const [nome, setNome] = useState(detalhe.nome)
  const [erroDoNome, setErroDoNome] = useState<string | null>(null)
  const modo = detalhe.modoEntrada
  const nomeLimpo = nome.trim()
  const mudouONome = nomeLimpo !== detalhe.nome

  async function atualizar() {
    await Promise.all([
      consultas.invalidateQueries({ queryKey: CHAVES.comunidade(detalhe.id) }),
      // O nome aparece no cabeçalho e no seletor, que vêm de `/eu`.
      consultas.invalidateQueries({ queryKey: CHAVES.eu }),
    ])
  }

  const salvarNome = useMutation({
    mutationFn: () => api.patch(`/api/v1/c/${detalhe.id}`, { nome: nomeLimpo }),
    onSuccess: async () => {
      mostrarToast({ texto: t('Nome salvo.') })
      await atualizar()
    },
  })
  const mudarEntrada = useMutation({
    mutationFn: (comAprovacao: boolean) =>
      api.patch(`/api/v1/c/${detalhe.id}`, {
        modoEntrada: comAprovacao ? 'codigo_com_aprovacao' : 'codigo_direto',
      }),
    onSuccess: async (_r, comAprovacao) => {
      mostrarToast({
        texto: comAprovacao
          ? t('Pronto. Quem entrar pelo código espera a aprovação.')
          : t('Pronto. Quem entrar pelo código já fica na comunidade.'),
      })
      await atualizar()
    },
  })

  function enviarNome() {
    if (nomeLimpo.length < 2) {
      setErroDoNome(t('O nome precisa ter pelo menos 2 letras.'))
      return
    }
    setErroDoNome(null)
    salvarNome.mutate()
  }

  const comAprovacao = mudarEntrada.isPending
    ? mudarEntrada.variables
    : modo === 'codigo_com_aprovacao'

  return (
    <View style={{ gap: ESPACO.e12 }}>
      {salvarNome.error ? (
        <AvisoDeFalha erro={salvarNome.error} titulo={t('O nome não foi salvo')} />
      ) : null}
      {mudarEntrada.error ? (
        <AvisoDeFalha erro={mudarEntrada.error} titulo={t('A entrada não mudou')} />
      ) : null}
      <Campo
        rotulo={t('Nome da comunidade')}
        value={nome}
        onChangeText={setNome}
        erro={erroDoNome}
        autoCapitalize="words"
        maxLength={80}
      />
      {mudouONome ? (
        <Botao
          titulo={t('Salvar o nome')}
          variante="secundario"
          carregando={salvarNome.isPending}
          aoPressionar={enviarNome}
        />
      ) : null}
      {modo === 'codigo_com_aprovacao' || modo === 'codigo_direto' ? (
        <Cartao>
          <Interruptor
            rotulo={t('Quem entra espera aprovação')}
            descricao={
              comAprovacao
                ? t('A liderança aceita cada pedido')
                : t('Quem tem o código já entra na comunidade')
            }
            ligado={comAprovacao}
            desabilitado={mudarEntrada.isPending}
            aoMudar={(ligado) => mudarEntrada.mutate(ligado)}
          />
        </Cartao>
      ) : null}
    </View>
  )
}
