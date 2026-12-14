import { useQueryClient } from '@tanstack/react-query'
import { NOME_DO_PAPEL, podeCriarComunidade, POLITICAS } from '@uj/dominio'
import { ALTURA, BORDA, ESPACO, RAIO, TAMANHO_DO_AVATAR } from '@uj/tokens'
import { router } from 'expo-router'
import { Fragment } from 'react'
import { Pressable, View } from 'react-native'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import type { ComunidadeDoVinculo } from '@/servicos/contrato'
import { Avatar } from '@/ui/Avatar'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { AvisoDeFalha } from '@/ui/Falha'
import { Folha } from '@/ui/Folha'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Radio } from '@/ui/ListaDeOpcoes'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'
import { mostrarToast } from '@/ui/Toast'
import { voltarOu } from '@/ui/navegacao'

import { useEstaOnline } from '../offline/ProvedorOffline'
import { logoDaComunidade } from '../perfil/imagens'
import { CHIP_DO_ESTADO_DA_COMUNIDADE, NOME_DO_ESTADO_DA_COMUNIDADE } from './nomes'
import { useComunidadesEmExclusao, useDesfazerExclusao } from './consultas'
import { dataDoApagamento } from './dataDoApagamento'
import { useSairDaComunidade } from './sairDaComunidade'
import { useTemAjustesDaComunidade } from './TelaAjustesDaComunidade'

/** Fecha a folha: volta para quem abriu ou, aberta por link, para o Início. */
function fechar() {
  voltarOu('/')
}

/**
 * Folha "Trocar de comunidade" (3.7.9): lista de opções com o avatar de 40
 * (logotipo ou iniciais na cor) no lugar do rádio, que fica à direita; o anel
 * do avatar e o rádio marcado mostram a atual. O toque troca, fecha a folha e
 * confirma com o toast "Agora em ...". Entrar em outra, criar e sair da atual também moram
 * aqui (D70): a linha "Comunidades" do Perfil abre esta folha.
 */
export function TelaTrocarComunidade() {
  const { t } = useIdioma()
  const { comunidades, comunidadeAtiva, trocarComunidade, conta } = useSessao()
  const consultas = useQueryClient()
  const sair = useSairDaComunidade(comunidadeAtiva)
  const temAjustes = useTemAjustesDaComunidade(comunidadeAtiva?.estado === 'ativa')

  async function escolher(c: ComunidadeDoVinculo) {
    const jaEra = c.id === comunidadeAtiva?.id
    await trocarComunidade(c.id)
    fechar()
    if (!jaEra) mostrarToast({ texto: t('Agora em {{nome}}', { nome: c.nome }) })
  }

  // Sem `flex: 1` na raiz: a folha nativa tem a altura do conteúdo (`opcoesDaFolha`). O fundo vem
  // do `contentStyle` da rota.
  const criaSozinha = podeCriarComunidade(POLITICAS.comunidade, {
    criador: false,
    emailConfirmado: true,
  })

  return (
    <Folha titulo={t('Trocar de comunidade')} aoFechar={fechar}>
      <Texto variante="corpo" cor="textoSuave">
        {t('O que você vê e faz no app vale para a comunidade escolhida.')}
      </Texto>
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
        // Cartão com o padding de 18 dele: o texto das linhas fica na coluna do cartão (x=38).
        <Cartao intervalo={0} style={{ paddingVertical: ESPACO.e4 }}>
          <View accessibilityRole="radiogroup" aria-label={t('Suas comunidades')}>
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
            icone="link"
            titulo={t('Entrar em outra comunidade')}
            descricao={t('Código, convite ou busca pelo nome.')}
            aoPressionar={() => router.push('/comece-por-aqui')}
          />
          {conta?.criador ? (
            <LinhaDeLista
              icone="adicionar"
              titulo={t('Criar comunidade')}
              descricao={t('Pela Plataforma, com o convite para quem vai administrar.')}
              aoPressionar={() => router.push('/plataforma/nova')}
            />
          ) : criaSozinha ? (
            <LinhaDeLista
              icone="adicionar"
              titulo={t('Criar comunidade')}
              descricao={t('Você vira o administrador.')}
              aoPressionar={() => router.push('/criar-comunidade')}
            />
          ) : (
            // ADR 0013: a comunidade de cada igreja nasce pela Plataforma, a pedido.
            <LinhaDeLista
              icone="adicionar"
              titulo={t('Levar para a minha igreja')}
              descricao={t('Veja como funciona e peça o acesso para a sua igreja.')}
              aoPressionar={() => router.push('/levar-para-a-igreja')}
            />
          )}
        </Lista>
      </Cartao>
      {comunidadeAtiva && temAjustes ? (
        <Cartao lista>
          <Lista>
            <LinhaDeLista
              icone="ajustes"
              titulo={t('Ajustes de {{nome}}', { nome: comunidadeAtiva.nome })}
              descricao={t('Pedidos, lugares, modelos, relatórios e configurações.')}
              aoPressionar={() => router.push('/ajustes-da-comunidade')}
            />
          </Lista>
        </Cartao>
      ) : null}
      {sair.erro ? (
        <AvisoDeFalha erro={sair.erro} titulo={t('Você continua na comunidade')} />
      ) : null}
      <ComunidadesEmExclusao />
      {comunidadeAtiva ? (
        <Cartao lista>
          <LinhaDeLista
            icone="sair"
            titulo={t('Sair de {{nome}}', { nome: comunidadeAtiva.nome })}
            {...(sair.saindo ? { descricao: t('Saindo da comunidade') } : {})}
            destrutivo
            dica={t('Apaga só o seu vínculo com esta comunidade. Sua conta continua existindo.')}
            {...(sair.saindo ? {} : { aoPressionar: () => void sair.pedirParaSair() })}
          />
        </Cartao>
      ) : null}
    </Folha>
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
          {ativa ? t('{{papel}} · em uso agora', { papel }) : papel}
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
