import { useQuery } from '@tanstack/react-query'
import { NOME_DO_PAPEL } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import Constants from 'expo-constants'
import { router, type Href } from 'expo-router'
import { useEffect, useState } from 'react'
import { View } from 'react-native'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
import { useAparencia } from '@/estado/aparencia'
import { useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import { participacoesAtivas } from '@/servicos/contratoDasPontas'
import type { Conta } from '@/servicos/contrato'
import { confirmar } from '@/utilidades/confirmar'
import { Avatar } from '@/ui/Avatar'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'

import { FolhaDeAparencia, nomeDaAparencia } from '../aparencia/FolhaDeAparencia'
import { FolhaDeIdioma, useNomeDaEscolha } from '../idioma/FolhaDeIdioma'
import { useTrocarIdioma } from '../idioma/useTrocarIdioma'
import { TelaDoApp } from '../navegacao/TelaDoApp'
import { NOME_DO_NIVEL, usePreferenciasDaConta } from '../notificacoes/consultas'
import { mensagemDePendencias } from '../offline/avisoAntesDeApagar'
import { useOffline } from '../offline/ProvedorOffline'
import { fotoDaConta } from './imagens'

/**
 * Segurança da conta (Face ID, contas conectadas, código extra ao entrar,
 * aparelhos) é uma tela própria, mantida junto da autenticação.
 */
export const ROTA_DA_SEGURANCA = '/conta/seguranca' satisfies Href

export function versaoDoApp(): string {
  const versao = Constants.expoConfig?.version ?? '0.0.0'
  const variante = (Constants.expoConfig?.extra as { variante?: string } | undefined)?.variante
  return variante && variante !== 'producao' ? `${versao} (${variante})` : versao
}

/**
 * Há transferência de propriedade da plataforma esperando esta pessoa? Mesma
 * chave e rota da tela de transferência; sem resposta (API antiga, sem rede),
 * conta como "não".
 */
function useTransferenciaPendente(ligado: boolean): boolean {
  const consulta = useQuery({
    queryKey: [...CHAVES.eu, 'transferencia'],
    queryFn: () =>
      api
        .get<{ transferencia: unknown }>('/api/v1/eu/transferencia')
        .then((r) => r.transferencia ?? null),
    enabled: ligado,
    retry: false,
  })
  return !!consulta.data
}

/** "Toque de novo para sair" vale por 4 s; depois volta a "Sair da conta" (sem diálogo, sem pressa). */
const SAIR_ARMADO_MS = 4000

/**
 * Perfil da versão C (D126, D140): a pessoa no centro, com "Editar" embaixo; depois três grupos,
 * VOCÊ (a minha escala e a comunidade), AJUSTES e AJUDA; o grupo do Criador só para ele; e "Sair
 * da conta", que pede um segundo toque no próprio botão em vez de um diálogo. Cada destino aparece
 * uma vez só (D98): entrar, sair e denunciar comunidade moram em "Suas comunidades"; a versão do
 * app, em "Dúvidas e contato"; o versículo, em "Quando o app me avisa".
 */
export function TelaPerfil({ naPilha = false }: { naPilha?: boolean }) {
  const { conta, sair, comunidadeAtiva } = useSessao()
  const { t, escolha } = useIdioma()
  const trocarIdioma = useTrocarIdioma()
  const nomeDoIdioma = useNomeDaEscolha(escolha)
  const [escolhendoIdioma, setEscolhendoIdioma] = useState(false)
  const aparencia = nomeDaAparencia(useAparencia(), t)
  const [escolhendoAparencia, setEscolhendoAparencia] = useState(false)
  const offline = useOffline()
  const nivel = usePreferenciasDaConta().data?.nivel ?? 'tudo'
  const transferenciaPendente = useTransferenciaPendente(conta !== null)
  const [saindo, setSaindo] = useState(false)
  const [armado, setArmado] = useState(false)
  // O alerta "Desligado" é de quem administra: para o membro, o código extra é opcional e o aviso só incomoda (D62).
  const administra = comunidadeAtiva?.papel === 'admin' || conta?.criador === true

  useEffect(() => {
    if (!armado) return
    const fim = setTimeout(() => setArmado(false), SAIR_ARMADO_MS)
    return () => clearTimeout(fim)
  }, [armado])

  if (!conta) return null

  async function sairDeVez() {
    // Sair apaga os dados guardados para uso sem internet: antes, mostra o que não foi enviado.
    const naoEnviadas = await offline.naoEnviadas()
    if (naoEnviadas.length) {
      const ok = await confirmar({
        titulo: t('Sair e apagar o que não foi enviado?'),
        mensagem: mensagemDePendencias(naoEnviadas),
        confirmar: t('Sair e apagar'),
        destrutivo: true,
      })
      if (!ok) {
        setArmado(false)
        return
      }
    }
    setSaindo(true)
    await sair()
    mostrarToast({ texto: t('Você saiu. Seus dados neste aparelho foram apagados.') })
  }

  // O que a pessoa faz, em palavras: quem organiza pelo papel; os demais, por onde servem.
  const ondeServe = participacoesAtivas(comunidadeAtiva?.ministerios)
    .map((m) => m.nome)
    .join(', ')
  const funcao = !comunidadeAtiva
    ? null
    : comunidadeAtiva.papel === 'membro' && ondeServe
      ? ondeServe
      : // A área, e não "Administrador": o app não sabe o gênero de quem lê.
        comunidadeAtiva.papel === 'admin'
        ? t('Administração')
        : comunidadeAtiva.papel === 'organizador'
          ? t('Organização')
          : t(NOME_DO_PAPEL.membro)
  const aEnviar = t('{{n}} a enviar', { n: offline.pendentes })
  const conteudo = (
    <>
      <Identidade conta={conta} funcao={funcao} />

      <Secao titulo={t('VOCÊ')}>
        <Cartao lista>
          <Lista>
            {comunidadeAtiva ? (
              <LinhaDeLista
                titulo={t('Minha escala e dias em que não posso')}
                descricao={t('A liderança vê antes de montar a escala')}
                aoPressionar={() => router.push('/minha-escala')}
              />
            ) : null}
            {comunidadeAtiva ? (
              <LinhaDeLista
                titulo={comunidadeAtiva.nome}
                descricao={t('Trocar de comunidade, entrar em outra ou sair')}
                rotuloAcessivel={t(
                  'Suas comunidades. Agora em {{comunidade}}. Trocar, entrar em outra ou sair',
                  { comunidade: comunidadeAtiva.nome },
                )}
                aoPressionar={() => router.push('/trocar-comunidade')}
              />
            ) : (
              <LinhaDeLista
                titulo={t('Suas comunidades')}
                descricao={t('Entrar numa comunidade ou levar para a sua igreja')}
                aoPressionar={() => router.push('/trocar-comunidade')}
              />
            )}
          </Lista>
        </Cartao>
      </Secao>

      <Secao titulo={t('AJUSTES')}>
        <Cartao lista>
          <Lista>
            <LinhaDeLista
              titulo={t('Quando o app me avisa')}
              descricao={t(NOME_DO_NIVEL[nivel])}
              aoPressionar={() => router.push('/notificacoes')}
            />
            <LinhaDeLista
              titulo={t('Aparência')}
              descricao={aparencia}
              rotuloAcessivel={t('Aparência. {{aparencia}}', { aparencia })}
              dica={t('Escolhe entre escura e clara')}
              aoPressionar={() => setEscolhendoAparencia(true)}
            />
            {/* D102: o idioma é de cada pessoa e troca o app na hora; o nome escolhido aparece
                no próprio idioma, para quem caiu num idioma que não lê. */}
            <LinhaDeLista
              titulo={t('Idioma')}
              descricao={nomeDoIdioma}
              rotuloAcessivel={t('Idioma. {{idioma}}', { idioma: nomeDoIdioma })}
              dica={t('Abre a lista de idiomas')}
              aoPressionar={() => setEscolhendoIdioma(true)}
            />
            <LinhaDeLista
              titulo={t('Segurança')}
              descricao={t('Código extra e aparelhos')}
              {...(conta.doisFatores
                ? { extra: <Chip texto={t('Ligado')} tom="sucesso" /> }
                : administra
                  ? { extra: <Chip texto={t('Desligado')} tom="alerta" /> }
                  : {})}
              rotuloAcessivel={
                conta.doisFatores
                  ? t('Segurança. Código extra ao entrar ligado.')
                  : administra
                    ? t('Segurança. Código extra ao entrar desligado.')
                    : t('Segurança.')
              }
              aoPressionar={() => router.push(ROTA_DA_SEGURANCA)}
            />
            <LinhaDeLista
              titulo={t('Sem internet')}
              descricao={t('O que está guardado neste aparelho')}
              {...(offline.pendentes ? { extra: <Chip texto={aEnviar} tom="alerta" /> } : {})}
              rotuloAcessivel={
                offline.pendentes
                  ? t('Sem internet. {{n}} a enviar.', { n: offline.pendentes })
                  : t('Sem internet. O que está guardado neste aparelho')
              }
              aoPressionar={() => router.push('/pendencias')}
            />
          </Lista>
        </Cartao>
      </Secao>

      <Secao titulo={t('AJUDA')}>
        <Cartao lista>
          <Lista>
            <LinhaDeLista
              titulo={t('Rever o passeio')}
              descricao={t('Conheça o app em um minuto')}
              aoPressionar={() => router.push({ pathname: '/passeio', params: { rever: '1' } })}
            />
            <LinhaDeLista
              titulo={t('Dúvidas e contato')}
              descricao={t('Como fazer, termos e versão')}
              aoPressionar={() => router.push('/ajuda')}
            />
            <LinhaDeLista
              titulo={t('Privacidade e dados')}
              descricao={t('Exportar, bloquear, excluir a conta')}
              aoPressionar={() => router.push('/privacidade')}
            />
          </Lista>
        </Cartao>
      </Secao>

      {conta.criador || transferenciaPendente ? (
        <Secao titulo={conta.criador ? t('SÓ PARA VOCÊ, CRIADOR') : t('PLATAFORMA')}>
          <Cartao lista>
            <Lista>
              {conta.criador ? (
                <LinhaDeLista
                  titulo={t('Plataforma')}
                  descricao={t('Igrejas, pedidos de acesso e saúde')}
                  aoPressionar={() => router.push('/plataforma')}
                />
              ) : null}
              <LinhaDeLista
                titulo={t('Transferência de propriedade')}
                descricao={
                  transferenciaPendente
                    ? t('Há uma transferência esperando a sua resposta.')
                    : t('Passar a plataforma para outra pessoa.')
                }
                {...(transferenciaPendente
                  ? { extra: <Chip texto={t('Pendente')} tom="alerta" /> }
                  : {})}
                aoPressionar={() => router.push('/plataforma/transferencia')}
              />
            </Lista>
          </Cartao>
        </Secao>
      ) : null}

      <View style={{ alignItems: 'center', marginTop: ESPACO.e8 }}>
        <Botao
          titulo={armado ? t('Toque de novo para sair') : t('Sair da conta')}
          variante={armado ? 'destrutivo' : 'terciario'}
          tamanho="compacto"
          style={{ alignSelf: 'center' }}
          carregando={saindo}
          dica={t('Você vai precisar entrar de novo, do mesmo jeito que entrou.')}
          aoPressionar={() => {
            if (!armado) {
              setArmado(true)
              return
            }
            void sairDeVez()
          }}
        />
      </View>
      <FolhaDeIdioma
        aberta={escolhendoIdioma}
        aoFechar={() => setEscolhendoIdioma(false)}
        escolha={escolha}
        aoEscolher={trocarIdioma}
      />
      <FolhaDeAparencia
        aberta={escolhendoAparencia}
        aoFechar={() => setEscolhendoAparencia(false)}
      />
    </>
  )

  return naPilha ? (
    <Tela pilha titulo={t('Perfil')}>
      {conteudo}
    </Tela>
  ) : (
    // O título da tela é o nome da pessoa: "Perfil" em cima dele diria a mesma coisa duas vezes.
    <TelaDoApp>{conteudo}</TelaDoApp>
  )
}

/**
 * A pessoa, no centro e sem cartão (D119, versão C): a foto grande, o nome, o que ela faz e o link
 * "Editar", o único caminho para "Editar perfil" (a foto não é outro botão para o mesmo lugar, D98).
 */
function Identidade({ conta, funcao }: { conta: Conta; funcao: string | null }) {
  const { t } = useIdioma()
  return (
    <View style={{ alignSelf: 'center', alignItems: 'center', paddingTop: ESPACO.e12 }}>
      <Avatar
        nome={conta.nome}
        avatar={conta.avatar ?? null}
        foto={fotoDaConta(conta)}
        proprio
        tamanho="perfil"
        decorativo
      />
      <Texto variante="tituloTela" nivel={1} style={{ marginTop: ESPACO.e16, textAlign: 'center' }}>
        {conta.nome}
      </Texto>
      {funcao ? (
        <Texto variante="corpo" cor="textoSuave" style={{ textAlign: 'center' }}>
          {funcao}
        </Texto>
      ) : null}
      <Botao
        titulo={t('Editar')}
        variante="terciario"
        tamanho="compacto"
        style={{ alignSelf: 'center' }}
        rotuloAcessivel={t('Editar o perfil')}
        aoPressionar={() => router.push('/editar-perfil')}
      />
    </View>
  )
}
