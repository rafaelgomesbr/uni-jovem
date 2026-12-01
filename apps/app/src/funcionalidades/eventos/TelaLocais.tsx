import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ESPACO } from '@uj/tokens'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
import { useIdioma, type Traduzir } from '@/i18n'
import { api } from '@/servicos/api'
import type { Local, TipoDeLocal } from '@/servicos/contratoDosEventos'
import { Aviso } from '@/ui/Aviso'
import { BotaoIcone } from '@/ui/Botao'
import { BotaoDoCabecalho } from '@/ui/BotaoDoCabecalho'
import { Campo } from '@/ui/Campo'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { AvisoDeFalha, ErroDaTela } from '@/ui/Falha'
import { MenuDeAcoes } from '@/ui/FolhaNaTela'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Segmentos } from '@/ui/Segmentos'
import { RolarAoTopoQuando, Tela } from '@/ui/Tela'
import { mostrarToast } from '@/ui/Toast'
import { confirmar } from '@/utilidades/confirmar'
import { parametro } from '@/utilidades/parametros'
import { voltarOu } from '@/ui/navegacao'

import { usePode } from '../comunidade/permissoes'
import { SemComunidade } from '../navegacao/SemComunidade'
import { naComunidade, useInvalidarEventos, useLocais } from './consultas'

/** Parâmetro da rota `/locais/[localId]` para cadastrar um local. */
const LOCAL_NOVO = 'novo'

function descrever(l: Local, t: Traduzir): string {
  return [
    l.tipo === 'interno' ? t('Local interno') : (l.endereco ?? t('Local externo')),
    l.referencia,
  ]
    .filter(Boolean)
    .join(' · ')
}

function SoAOrganizacao() {
  const { t } = useIdioma()
  return (
    <Aviso tipo="info" titulo={t('Só a organização cuida dos locais')}>
      {t('Organizadores e administradores cadastram e arquivam os locais.')}
    </Aviso>
  )
}

/** Rota `/locais` (3.4.6): cartão lista com o "+" no cabeçalho. */
export function TelaLocais() {
  const { comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  const pode = usePode()
  const podeCuidar = pode('evento', 'editar')
  return (
    <Tela
      pilha
      titulo={t('Locais')}
      descricao={t(
        'Onde os encontros acontecem. Arquivar tira o local da escolha sem mexer nos encontros antigos.',
      )}
      {...(comunidadeAtiva && podeCuidar
        ? {
            acoes: (
              <BotaoIcone
                icone="adicionar"
                rotulo={t('Cadastrar local')}
                circular
                aoPressionar={() =>
                  router.push({ pathname: '/locais/[localId]', params: { localId: LOCAL_NOVO } })
                }
              />
            ),
          }
        : {})}
    >
      {!comunidadeAtiva ? (
        <SemComunidade oQue="os locais" />
      ) : podeCuidar ? (
        <ListaDeLocais comunidadeId={comunidadeAtiva.id} />
      ) : (
        <SoAOrganizacao />
      )}
    </Tela>
  )
}

function ListaDeLocais({ comunidadeId }: { comunidadeId: string }) {
  const { t } = useIdioma()
  const locais = useLocais(comunidadeId)
  if (locais.isPending) {
    return (
      <Esqueleto rotulo={t('Carregando os locais')}>
        <CartaoDeEsqueleto />
      </Esqueleto>
    )
  }
  if (locais.error) {
    return <ErroDaTela erro={locais.error} aoTentarDeNovo={() => void locais.refetch()} />
  }
  if (locais.data.length === 0) {
    return (
      <EstadoVazio
        icone="local"
        titulo={t('Nenhum local cadastrado')}
        descricao={t(
          'Cadastre o salão da igreja e os lugares que vocês usam: eles aparecem ao montar um encontro.',
        )}
        acao={{
          titulo: t('Cadastrar local'),
          icone: 'adicionar',
          aoPressionar: () =>
            router.push({ pathname: '/locais/[localId]', params: { localId: LOCAL_NOVO } }),
        }}
      />
    )
  }
  return (
    <CartaoDeVidro lista>
      <Lista>
        {locais.data.map((l) => (
          <LinhaDeLista
            key={l.id}
            icone="local"
            titulo={l.nome}
            descricao={descrever(l, t)}
            {...(l.arquivado ? { extra: <Chip texto={t('Arquivado')} tom="neutro" /> } : {})}
            aoPressionar={() =>
              router.push({ pathname: '/locais/[localId]', params: { localId: l.id } })
            }
          />
        ))}
      </Lista>
    </CartaoDeVidro>
  )
}

/** Rota `/locais/[localId]`: editar nome, endereço e referência; arquivar fica em "Mais ações". */
export function TelaLocal() {
  const { comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  const pode = usePode()
  const localId = parametro(useLocalSearchParams<{ localId: string }>().localId)
  if (!comunidadeAtiva || !localId) {
    return (
      <Tela pilha titulo={t('Local')}>
        <SemComunidade oQue="o local" />
      </Tela>
    )
  }
  if (!pode('evento', 'editar')) {
    return (
      <Tela pilha titulo={t('Local')}>
        <SoAOrganizacao />
      </Tela>
    )
  }
  if (localId === LOCAL_NOVO) return <Formulario comunidadeId={comunidadeAtiva.id} local={null} />
  return <EditarLocal comunidadeId={comunidadeAtiva.id} localId={localId} />
}

function EditarLocal({ comunidadeId, localId }: { comunidadeId: string; localId: string }) {
  const { t } = useIdioma()
  const locais = useLocais(comunidadeId)
  const local = locais.data?.find((l) => l.id === localId)
  if (locais.isPending) {
    return (
      <Tela pilha titulo={t('Local')}>
        <Esqueleto rotulo={t('Carregando o local')}>
          <CartaoDeEsqueleto />
        </Esqueleto>
      </Tela>
    )
  }
  if (locais.error) {
    return (
      <Tela pilha titulo={t('Local')}>
        <ErroDaTela erro={locais.error} aoTentarDeNovo={() => void locais.refetch()} />
      </Tela>
    )
  }
  if (!local) {
    return (
      <Tela pilha titulo={t('Local')}>
        <EstadoVazio
          icone="local"
          titulo={t('Local não encontrado')}
          descricao={t('Ele pode ter sido removido por outra pessoa.')}
          acao={{ titulo: t('Ver os locais'), aoPressionar: () => router.replace('/locais') }}
        />
      </Tela>
    )
  }
  return (
    <Formulario
      key={`${local.id}-${local.versao ?? 0}`}
      comunidadeId={comunidadeId}
      local={local}
    />
  )
}

/** Formulário de pilha com barra de ação (3.4.6); `local` nulo cadastra um novo. */
function Formulario({ comunidadeId, local }: { comunidadeId: string; local: Local | null }) {
  const { t } = useIdioma()
  const consultas = useQueryClient()
  const invalidarEventos = useInvalidarEventos(comunidadeId)
  const [nome, setNome] = useState(local?.nome ?? '')
  const [tipo, setTipo] = useState<TipoDeLocal>(local?.tipo ?? 'interno')
  const [endereco, setEndereco] = useState(local?.endereco ?? '')
  const [referencia, setReferencia] = useState(local?.referencia ?? '')
  const [erros, setErros] = useState<{ nome?: string; endereco?: string }>({})
  const [menu, setMenu] = useState(false)
  const base = `${naComunidade(comunidadeId)}/locais`

  const atualizar = () =>
    Promise.all([
      consultas.invalidateQueries({ queryKey: CHAVES.locais(comunidadeId) }),
      invalidarEventos(),
    ])
  const salvar = useMutation({
    mutationFn: (corpo: Record<string, unknown>) =>
      local ? api.patch(`${base}/${local.id}`, corpo) : api.post(base, corpo),
    onSuccess: async (_r, corpo) => {
      await atualizar()
      if ('arquivado' in corpo) {
        mostrarToast({
          texto: corpo.arquivado ? t('Local arquivado.') : t('Local de volta à escolha.'),
        })
        return
      }
      mostrarToast({ texto: local ? t('Local salvo.') : t('Local cadastrado.') })
      if (!local) voltarOu('/locais')
    },
  })

  function enviar() {
    const novos = {
      ...(nome.trim().length >= 2 ? {} : { nome: t('Informe o nome do local.') }),
      ...((local?.tipo ?? tipo) === 'externo' && !endereco.trim()
        ? { endereco: t('Local externo precisa de endereço.') }
        : {}),
    }
    setErros(novos)
    if (Object.keys(novos).length) return
    salvar.mutate({
      nome: nome.trim(),
      ...(local ? {} : { tipo }),
      endereco: endereco.trim() || null,
      referencia: referencia.trim() || null,
    })
  }

  async function alternarArquivo() {
    if (!local) return
    if (!local.arquivado) {
      const ok = await confirmar({
        titulo: t('Arquivar {{nome}}?', { nome: local.nome }),
        mensagem: t(
          'Ele deixa de aparecer na escolha de local de novos encontros. Os que já usam continuam iguais.',
        ),
        confirmar: t('Arquivar'),
      })
      if (!ok) return
    }
    salvar.mutate({ arquivado: !local.arquivado })
  }

  const tipoAtual = local?.tipo ?? tipo
  return (
    <Tela
      pilha
      titulo={local ? local.nome : t('Cadastrar local')}
      {...(local
        ? {
            descricao: local.tipo === 'interno' ? t('Local interno') : t('Local externo'),
            acoes: (
              <BotaoIcone
                icone="maisAcoes"
                rotulo={t('Mais ações')}
                circular
                aoPressionar={() => setMenu(true)}
              />
            ),
          }
        : {})}
      acao={
        <BotaoDoCabecalho
          titulo={local ? t('Salvar') : t('Cadastrar')}
          rotuloAcessivel={
            local ? t('Salvar {{nome}}', { nome: local.nome }) : t('Cadastrar local')
          }
          carregando={salvar.isPending}
          aoPressionar={enviar}
        />
      }
    >
      <RolarAoTopoQuando pedido={salvar.isError ? salvar.submittedAt : 0} />
      {local?.arquivado ? (
        <Aviso tipo="info" titulo={t('Local arquivado')}>
          {t('Ele não aparece na escolha de novos encontros. Para voltar, use Mais ações.')}
        </Aviso>
      ) : null}
      {salvar.error ? (
        <AvisoDeFalha erro={salvar.error} titulo={t('O local não foi salvo')} />
      ) : null}
      <CartaoDeVidro opaco intervalo={ESPACO.e16}>
        <Campo
          rotulo={t('Nome')}
          value={nome}
          onChangeText={setNome}
          erro={erros.nome ?? null}
          exemplo={t('Salão da igreja')}
          maxLength={120}
        />
        {local ? null : (
          <Segmentos
            rotulo={t('Tipo de local')}
            valor={tipo}
            aoMudar={setTipo}
            segmentos={[
              { valor: 'interno', rotulo: t('Interno') },
              { valor: 'externo', rotulo: t('Externo') },
            ]}
          />
        )}
        <Campo
          rotulo={t('Endereço')}
          opcional={tipoAtual === 'interno'}
          value={endereco}
          onChangeText={setEndereco}
          erro={erros.endereco ?? null}
          ajuda={t('O Abrir no mapa usa este endereço.')}
          maxLength={300}
        />
        <Campo
          rotulo={t('Referência')}
          opcional
          ajuda={t('Por exemplo: salão do segundo andar, portão lateral.')}
          value={referencia}
          onChangeText={setReferencia}
          maxLength={300}
        />
      </CartaoDeVidro>
      {local ? (
        <MenuDeAcoes
          aberto={menu}
          titulo={t('Mais ações')}
          aoFechar={() => setMenu(false)}
          acoes={[
            {
              titulo: local.arquivado ? t('Tirar do arquivo') : t('Arquivar local'),
              icone: local.arquivado ? 'confirmado' : 'material',
              descricao: local.arquivado
                ? t('Volta a aparecer na escolha de local')
                : t('Sai da escolha de local; os encontros antigos não mudam'),
              aoPressionar: () => void alternarArquivo(),
            },
          ]}
        />
      ) : null}
    </Tela>
  )
}
