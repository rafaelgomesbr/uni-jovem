import { useQueryClient } from '@tanstack/react-query'
import { NOME_DO_PAPEL, podeCriarComunidade, POLITICAS } from '@uj/dominio'
import { ALTURA, BORDA, ESPACO, RAIO, TAMANHO_DO_AVATAR } from '@uj/tokens'
import { router } from 'expo-router'
import { Fragment } from 'react'
import { Pressable, View } from 'react-native'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
import { paraTraduzir, useIdioma } from '@/i18n'
import { participacoesAtivas } from '@/servicos/contratoDasPontas'
import type { ComunidadeDoVinculo } from '@/servicos/contrato'
import { Avatar } from '@/ui/Avatar'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { AvisoDeFalha } from '@/ui/Falha'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Radio } from '@/ui/ListaDeOpcoes'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'
import { mostrarToast } from '@/ui/Toast'
import { voltarOu } from '@/ui/navegacao'

import { useEstaOnline } from '../offline/ProvedorOffline'
import { logoDaComunidade } from '../perfil/imagens'
import { CHIP_DO_ESTADO_DA_COMUNIDADE, NOME_DO_ESTADO_DA_COMUNIDADE } from './nomes'
import { useComunidadesEmExclusao, useDesfazerExclusao, useDetalheDaComunidade } from './consultas'
import { dataDoApagamento } from './dataDoApagamento'
import { useSairDaComunidade } from './sairDaComunidade'
import { useTemAjustesDaComunidade } from './TelaAjustesDaComunidade'

/**
 * "Suas comunidades" (versão C, D140): a lista em rádio, cada uma com o que a pessoa é nela; tocar
 * troca, volta e confirma com "Agora em ...". Embaixo, "Entrar em outra", os ajustes da atual para
 * quem cuida dela, as que estão em exclusão e, no fim, denunciar e sair da atual. A pílula do
 * cabeçalho continua como atalho de troca para quem tem mais de uma comunidade.
 */
export function TelaTrocarComunidade() {
  const { t } = useIdioma()
  const { comunidades, comunidadeAtiva, trocarComunidade } = useSessao()
  const consultas = useQueryClient()
  const sair = useSairDaComunidade(comunidadeAtiva)
  const temAjustes = useTemAjustesDaComunidade(comunidadeAtiva?.estado === 'ativa')
  const idPublico = useDetalheDaComunidade(comunidadeAtiva?.id ?? null).data?.idPublico ?? null
  // ADR 0013: a comunidade de cada igreja nasce pela Plataforma; só a política aberta cria aqui.
  const criaSozinha = podeCriarComunidade(POLITICAS.comunidade, {
    criador: false,
    emailConfirmado: true,
  })

  async function escolher(c: ComunidadeDoVinculo) {
    const jaEra = c.id === comunidadeAtiva?.id
    await trocarComunidade(c.id)
    voltarOu('/')
    if (!jaEra) mostrarToast({ texto: t('Agora em {{nome}}', { nome: c.nome }) })
  }

  return (
    <Tela pilha titulo={t('Suas comunidades')} rolar>
      {comunidades.length === 0 ? (
        <EstadoVazio
          icone="comunidade"
          titulo={t('Nenhuma comunidade ainda')}
          descricao={t('Quando você aceitar um convite, a comunidade aparece aqui.')}
          acao={{
            titulo: t('Verificar de novo'),
            icone: 'sincronizar',
            aoPressionar: () => void consultas.invalidateQueries({ queryKey: CHAVES.eu }),
          }}
        />
      ) : (
        <Cartao intervalo={0} style={{ paddingVertical: ESPACO.e4 }}>
          <View accessibilityRole="radiogroup" aria-label={t('Comunidade em uso')}>
            {comunidades.map((c, i) => (
              <Fragment key={c.id}>
                {i > 0 ? <Separador /> : null}
                <OpcaoDeComunidade
                  comunidade={c}
                  ativa={c.id === comunidadeAtiva?.id}
                  aoEscolher={() => void escolher(c)}
                />
              </Fragment>
            ))}
          </View>
        </Cartao>
      )}
      <Cartao lista>
        <Lista>
          <LinhaDeLista
            titulo={t('Entrar em outra')}
            descricao={t('Com um código, o QR da parede ou pelo nome')}
            aoPressionar={() => router.push('/comece-por-aqui')}
          />
          {criaSozinha ? (
            <LinhaDeLista
              titulo={t('Criar comunidade')}
              descricao={t('Você vira o administrador.')}
              aoPressionar={() => router.push('/criar-comunidade')}
            />
          ) : null}
          {comunidadeAtiva && temAjustes ? (
            <LinhaDeLista
              titulo={t('Ajustes de {{nome}}', { nome: comunidadeAtiva.nome })}
              descricao={t('Nome, lugares, modelos e resumo do mês')}
              aoPressionar={() => router.push('/ajustes-da-comunidade')}
            />
          ) : null}
        </Lista>
      </Cartao>
      {sair.erro ? (
        <AvisoDeFalha erro={sair.erro} titulo={t('Você continua na comunidade')} />
      ) : null}
      <ComunidadesEmExclusao />
      {comunidadeAtiva ? (
        <View style={{ alignItems: 'center', gap: ESPACO.e4 }}>
          {idPublico ? (
            <Botao
              titulo={t('Denunciar {{nome}}', { nome: comunidadeAtiva.nome })}
              variante="terciario"
              tamanho="compacto"
              style={{ alignSelf: 'center' }}
              dica={t('Algo errado nesta comunidade? A equipe do app olha.')}
              aoPressionar={() =>
                router.push({
                  pathname: '/denunciar-comunidade',
                  params: { idPublico, nome: comunidadeAtiva.nome },
                })
              }
            />
          ) : null}
          <Botao
            titulo={t('Sair de {{nome}}', { nome: comunidadeAtiva.nome })}
            // Link no fim, como no protótipo; sair ainda pergunta antes (pedirParaSair).
            variante="terciario"
            tamanho="compacto"
            style={{ alignSelf: 'center' }}
            carregando={sair.saindo}
            tituloCarregando={t('Saindo da comunidade')}
            dica={t('Apaga só o seu vínculo com esta comunidade. Sua conta continua existindo.')}
            aoPressionar={() => void sair.pedirParaSair()}
          />
        </View>
      ) : null}
    </Tela>
  )
}

/**
 * As comunidades que a pessoa (administradora) mandou excluir e que ainda estão nos 30 dias de
 * carência (D77): cada uma diz quando será apagada de vez e tem "Desfazer a exclusão". Sem
 * nenhuma, a seção nem aparece; erro de rede não atrapalha o resto da folha (só some a seção).
 */
function ComunidadesEmExclusao() {
  const { t } = useIdioma()
  const lista = useComunidadesEmExclusao()
  const desfazer = useDesfazerExclusao()
  const online = useEstaOnline()
  const comunidades = lista.data ?? []
  if (comunidades.length === 0) return null
  return (
    <View style={{ gap: ESPACO.e8 }}>
      <Texto variante="sobrancelha">{t('Em exclusão')}</Texto>
      <Cartao intervalo={ESPACO.e16}>
        {comunidades.map((c) => (
          <View key={c.id} style={{ gap: ESPACO.e8 }}>
            <Texto variante="tituloItem">{c.nome}</Texto>
            <Texto variante="corpo" cor="textoSuave">
              {t('Será apagada de vez em {{data}}. Até lá, ninguém consegue usá-la.', {
                data: dataDoApagamento(c.apagadaEm),
              })}
            </Texto>
            <Botao
              titulo={t('Desfazer a exclusão')}
              rotuloAcessivel={t('Desfazer a exclusão de {{nome}}', { nome: c.nome })}
              variante="secundario"
              tamanho="medio"
              carregando={desfazer.isPending && desfazer.variables === c.id}
              desabilitado={!online || desfazer.isPending}
              {...(online ? {} : { motivo: t('Precisa de internet para desfazer.') })}
              aoPressionar={() =>
                desfazer.mutate(c.id, {
                  onSuccess: () => {
                    mostrarToast({ texto: t('{{nome}} voltou ao normal.', { nome: c.nome }) })
                    void lista.refetch()
                  },
                })
              }
            />
          </View>
        ))}
        {desfazer.error ? (
          <AvisoDeFalha erro={desfazer.error} titulo={t('A exclusão não foi desfeita')} />
        ) : null}
      </Cartao>
    </View>
  )
}

/** Separador de 1 recuado até o texto (avatar de 40 + 12), como nas linhas de pessoa. */
function Separador() {
  const { cores } = useTema()
  return (
    <View
      style={{
        height: BORDA.fina,
        marginLeft: TAMANHO_DO_AVATAR.linha + ESPACO.e12,
        backgroundColor: cores.separador,
      }}
    />
  )
}

/** O que a pessoa é na comunidade, em frase (o app não sabe o gênero de quem lê). */
const FRASE_DO_PAPEL: Readonly<Record<ComunidadeDoVinculo['papel'], string>> = {
  admin: paraTraduzir('Você administra'),
  organizador: paraTraduzir('Você organiza'),
  membro: paraTraduzir('Você participa'),
}

function OpcaoDeComunidade({
  comunidade,
  ativa,
  aoEscolher,
}: {
  comunidade: ComunidadeDoVinculo
  ativa: boolean
  aoEscolher: () => void
}) {
  const { t } = useIdioma()
  const { cores } = useTema()
  const papel = t(NOME_DO_PAPEL[comunidade.papel])
  // Quem é membro diz onde serve ("Você serve em Música"); quem cuida, o que faz.
  const ondeServe = participacoesAtivas(comunidade.ministerios)
    .map((m) => m.nome)
    .join(', ')
  const oQueVoceE =
    comunidade.papel === 'membro' && ondeServe
      ? t('Você serve em {{onde}}', { onde: ondeServe })
      : t(FRASE_DO_PAPEL[comunidade.papel])
  const estado = t(NOME_DO_ESTADO_DA_COMUNIDADE[comunidade.estado])
  return (
    <Pressable
      accessibilityRole="radio"
      aria-checked={ativa}
      accessibilityLabel={[
        t('{{nome}}. Seu papel: {{papel}}.', { nome: comunidade.nome, papel }),
        comunidade.estado !== 'ativa' ? `${estado}.` : null,
        ativa ? t('Comunidade ativa agora.') : null,
      ]
        .filter(Boolean)
        .join(' ')}
      onPress={aoEscolher}
      style={({ pressed }) => ({
        minHeight: ALTURA.linha,
        flexDirection: 'row',
        alignItems: 'center',
        gap: ESPACO.e12,
        paddingVertical: ESPACO.e8,
        // O pressionado sangra 12 para fora da coluna, como a linha de pessoa.
        marginHorizontal: -ESPACO.e12,
        paddingHorizontal: ESPACO.e12,
        borderRadius: RAIO.controle,
        backgroundColor: pressed ? cores.pressionado : 'transparent',
      })}
    >
      <Avatar
        nome={comunidade.nome}
        cor={comunidade.cor}
        foto={logoDaComunidade(comunidade)}
        tamanho="linha"
        {...(ativa ? { anel: 'ativo' as const } : {})}
        decorativo
      />
      <View style={{ flex: 1, gap: ESPACO.e4 }}>
        <Texto variante="tituloItem">{comunidade.nome}</Texto>
        <Texto variante="meta" cor="textoSuave">
          {ativa ? t('{{papel}} · em uso agora', { papel: oQueVoceE }) : oQueVoceE}
        </Texto>
        {comunidade.estado !== 'ativa' ? (
          <Chip
            texto={estado}
            icone={CHIP_DO_ESTADO_DA_COMUNIDADE[comunidade.estado].icone}
            tom={CHIP_DO_ESTADO_DA_COMUNIDADE[comunidade.estado].tom}
          />
        ) : null}
      </View>
      <Radio marcado={ativa} />
    </Pressable>
  )
}
