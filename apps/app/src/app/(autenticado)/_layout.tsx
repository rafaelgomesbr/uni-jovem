import { Redirect, Stack } from 'expo-router'

import { AtualizacaoAutomatica } from '@/estado/AtualizacaoAutomatica'
import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { BarraDaPilha, leiauteDaTelaNaPilha } from '@/funcionalidades/navegacao/BarraDaPilha'
import { useOpcoesDaPilha } from '@/funcionalidades/navegacao/opcoesDaPilha'
import { FaixaNasTelas } from '@/funcionalidades/comunidade/SoParaConsulta'
import { TermoDoAdminPendente } from '@/funcionalidades/comunidade/TermoDoAdminPendente'
import { VigiaDaFrequencia } from '@/funcionalidades/frequencia/consultas'
import { AgendadorDoAparelho } from '@/funcionalidades/notificacoes/AgendadorDoAparelho'
import { PedidoDeNotificacoes } from '@/funcionalidades/notificacoes/PedidoDeNotificacoes'
import { TITULO_DO_PAINEL_DE_ASSINATURAS } from '@/funcionalidades/plataforma/assinaturas'
import { TITULO_DOS_PEDIDOS_DE_ACESSO } from '@/funcionalidades/plataforma/pedidosDeAcesso'
import { WidgetsEmDia } from '@/funcionalidades/widgets/WidgetsEmDia'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { opcoesDaFolhaNativa } from '@/ui/opcoesDaFolha'
import { Tela } from '@/ui/Tela'
import { useTema } from '@/ui/tema'

/** Guarda do app: sem sessão, vai para Entrar. */
export default function LayoutAutenticado() {
  const { estado } = useSessao()
  const opcoesDaPilha = useOpcoesDaPilha()
  const { cores } = useTema()
  const { t } = useIdioma()
  // Folha nativa (2.12.19): com a altura do conteúdo, nunca uma lista de alturas (ver `opcoesDaFolha`).
  const folha = opcoesDaFolhaNativa(cores)
  // Formulário longo e câmera (3.4.3 e 3.5.3): tela cheia, com "Fechar" no lugar de "Voltar".
  const telaCheia = { presentation: 'fullScreenModal' } as const
  if (estado === 'anonimo') return <Redirect href="/entrar" />
  if (estado === 'carregando') {
    return (
      <Tela rolar={false}>
        <Esqueleto rotulo={t('Abrindo o app')}>
          <CartaoDeEsqueleto titulo />
        </Esqueleto>
      </Tela>
    )
  }
  return (
    <>
      {/* Versículo local e token de push, sempre em dia com a conta (sem interface). */}
      <AgendadorDoAparelho />
      {/* O próximo encontro e o "Para responder" na tela de início do celular (D144). */}
      <WidgetsEmDia />
      {/* Com o app aberto, o que outra pessoa mudou na comunidade aparece sozinho. */}
      <AtualizacaoAutomatica />
      {/* O papel ou a liderança mudou: a frequência e o resumo daquela comunidade são relidos. */}
      <VigiaDaFrequencia />
      {/* ADR 0011: com a comunidade só para consulta, toda tela mostra a faixa (sem ela, nada). */}
      <FaixaNasTelas />
      {/* Sem cabeçalho nativo: cada tela tem o próprio cabeçalho (2.12.16). */}
      {/* Cada tela recebe o espaço da barra flutuante (0 nas abas e nas exceções, D56). */}
      <Stack
        screenOptions={{ ...opcoesDaPilha, headerShown: false }}
        screenLayout={leiauteDaTelaNaPilha}
      >
        <Stack.Screen name="(abas)" options={{ headerShown: false, title: t('Início') }} />
        <Stack.Screen name="trocar-comunidade" options={{ title: t('Suas comunidades') }} />
        <Stack.Screen
          name="como-conseguir-convite"
          options={{ title: t('Como conseguir um convite'), ...folha }}
        />
        <Stack.Screen
          name="na-tela-de-inicio"
          options={{ title: t('O encontro na tela de início'), ...folha }}
        />
        <Stack.Screen name="convidar" options={{ title: t('Convidar') }} />
        {/* ADR 0007: entrar sem convite, criar comunidade e o código da comunidade. */}
        <Stack.Screen name="comece-por-aqui" options={{ title: t('Outra comunidade') }} />
        {/* Degrau antes do Início, uma vez por entrada: sem gesto de voltar para o código. */}
        <Stack.Screen
          name="boas-vindas"
          options={{ title: t('Boas-vindas'), gestureEnabled: false }}
        />
        <Stack.Screen name="tenho-um-codigo" options={{ title: t('Tenho um código') }} />
        <Stack.Screen name="procurar-comunidade" options={{ title: t('Procurar comunidade') }} />
        <Stack.Screen
          name="comunidade-encontrada/[idPublico]"
          options={{ title: t('Comunidade') }}
        />
        <Stack.Screen name="denunciar-comunidade" options={{ title: t('Denunciar comunidade') }} />
        <Stack.Screen
          name="criar-comunidade"
          options={{ title: t('Criar comunidade'), ...telaCheia }}
        />
        {/* ADR 0013: a igreja pede acesso; a comunidade nasce pela Plataforma. */}
        <Stack.Screen
          name="levar-para-a-igreja"
          options={{ title: t('Levar para a minha igreja') }}
        />
        <Stack.Screen name="pedir-acesso" options={{ title: t('Pedir acesso') }} />
        <Stack.Screen name="codigo-da-comunidade" options={{ title: t('Código da comunidade') }} />
        <Stack.Screen name="membro/[vinculoId]" options={{ title: t('Pessoa') }} />
        <Stack.Screen name="pessoas" options={{ title: t('Pessoas') }} />
        <Stack.Screen name="pedidos-de-entrada" options={{ title: t('Pedidos de entrada') }} />
        <Stack.Screen name="aparelhos" options={{ title: t('Aparelhos') }} />
        <Stack.Screen name="ativar-2fa" options={{ title: t('Segurança') }} />
        <Stack.Screen name="plataforma/index" options={{ title: t('Plataforma') }} />
        <Stack.Screen name="plataforma/nova" options={{ title: t('Nova comunidade') }} />
        <Stack.Screen name="plataforma/[comunidadeId]" options={{ title: t('Comunidade') }} />
        <Stack.Screen
          name="plataforma/assinaturas"
          options={{ title: t(TITULO_DO_PAINEL_DE_ASSINATURAS) }}
        />
        <Stack.Screen
          name="plataforma/pedidos-de-acesso"
          options={{ title: t(TITULO_DOS_PEDIDOS_DE_ACESSO) }}
        />
        <Stack.Screen
          name="plataforma/pedido-de-acesso/[pedidoId]"
          options={{ title: t('Pedido de acesso') }}
        />
        {/* D78: páginas comuns da pilha (não modais): o encontro que elas criam abre por cima com a
            barra de abas, que um modal nativo cobriria. */}
        <Stack.Screen name="evento/novo" options={{ title: t('Novo encontro') }} />
        {/* "Igual ao último encontro" (cópia pedida pela pessoa, D69): a conferência. */}
        <Stack.Screen
          name="evento/igual-ao-ultimo"
          options={{ title: t('Igual ao último encontro') }}
        />
        <Stack.Screen name="evento/[eventoId]/index" options={{ title: t('Encontro') }} />
        <Stack.Screen name="evento/[eventoId]/editar" options={{ title: t('Editar') }} />
        <Stack.Screen
          name="evento/[eventoId]/status"
          options={{ title: t('Cancelar ou adiar'), presentation: 'modal' }}
        />
        <Stack.Screen
          name="evento/[eventoId]/duplicar"
          options={{ title: t('Duplicar'), ...telaCheia }}
        />
        <Stack.Screen
          name="evento/[eventoId]/etapa/[etapaId]"
          options={{ title: t('Etapa e equipe') }}
        />
        <Stack.Screen name="evento/[eventoId]/ao-vivo" options={{ title: t('Ao vivo') }} />
        {/* Louvor (D61): repertório do encontro, Meu repertório e a cifra grande. */}
        <Stack.Screen name="evento/[eventoId]/repertorio" options={{ title: t('Repertório') }} />
        <Stack.Screen name="louvor" options={{ title: t('Louvor') }} />
        <Stack.Screen name="meu-repertorio/index" options={{ title: t('Meu repertório') }} />
        <Stack.Screen name="meu-repertorio/[eventoId]/[itemId]" options={{ title: t('Cifra') }} />
        <Stack.Screen name="evento/[eventoId]/inscricoes" options={{ title: t('Inscrições') }} />
        <Stack.Screen
          name="evento/[eventoId]/checkin"
          options={{ title: t('Marcar quem chegou') }}
        />
        <Stack.Screen
          name="evento/[eventoId]/ler-qr"
          options={{ title: t('Ler QR'), ...telaCheia }}
        />
        <Stack.Screen name="serie/[serieId]" options={{ title: t('Repetição') }} />
        <Stack.Screen name="agenda/[data]" options={{ title: t('Linha do tempo do dia') }} />
        <Stack.Screen
          name="escalas/substituicao/[atribuicaoId]"
          options={{ title: t('Substituição'), presentation: 'modal' }}
        />
        <Stack.Screen name="conta" options={{ title: t('Perfil') }} />
        <Stack.Screen name="conta/seguranca" options={{ title: t('Segurança') }} />
        <Stack.Screen name="oracao/index" options={{ title: t('Vamos orar') }} />
        <Stack.Screen name="oracao/novo" options={{ title: t('Pedir oração') }} />
        <Stack.Screen name="oracao/[pedidoId]" options={{ title: t('Pedido de oração') }} />
        <Stack.Screen name="sugestoes/index" options={{ title: t('Sugestões') }} />
        <Stack.Screen name="sugestoes/nova" options={{ title: t('Sugerir uma ideia') }} />
        <Stack.Screen name="sugestoes/[sugestaoId]" options={{ title: t('Sugestão') }} />
        <Stack.Screen name="bloqueados" options={{ title: t('Pessoas bloqueadas') }} />
        <Stack.Screen name="conteudos/index" options={{ title: t('Biblioteca') }} />
        <Stack.Screen name="conteudos/[tipo]/novo" options={{ title: t('Novo conteúdo') }} />
        <Stack.Screen name="conteudos/[tipo]/[itemId]" options={{ title: t('Conteúdo') }} />
        <Stack.Screen name="avisos/index" options={{ title: t('Avisos') }} />
        <Stack.Screen name="avisos/novo" options={{ title: t('Novo aviso') }} />
        <Stack.Screen name="avisos/[avisoId]" options={{ title: t('Aviso') }} />
        <Stack.Screen name="relatorios/index" options={{ title: t('Relatórios') }} />
        <Stack.Screen name="relatorios/exportacoes" options={{ title: t('Exportar CSV') }} />
        {/* F23: o resumo do mês (organização) e quem está sumido (organização e líderes). */}
        <Stack.Screen name="resumo-do-mes" options={{ title: t('Resumo do mês') }} />
        <Stack.Screen name="quem-esta-sumido" options={{ title: t('Quem está sumido') }} />
        {/* ADR 0010: os ministérios da igreja, a página de cada um e o formulário curto. */}
        <Stack.Screen name="ministerios/index" options={{ title: t('Ministérios') }} />
        <Stack.Screen name="ministerios/novo" options={{ title: t('Novo ministério') }} />
        <Stack.Screen
          name="ministerios/[ministerioId]/index"
          options={{ title: t('Ministério') }}
        />
        <Stack.Screen
          name="ministerios/[ministerioId]/editar"
          options={{ title: t('Editar ministério') }}
        />
        <Stack.Screen
          name="ministerios/[ministerioId]/convidar"
          options={{ title: t('Convidar para o ministério') }}
        />
        <Stack.Screen name="locais/index" options={{ title: t('Locais') }} />
        <Stack.Screen name="locais/[localId]" options={{ title: t('Local') }} />
        <Stack.Screen name="modelos/index" options={{ title: t('Modelos') }} />
        <Stack.Screen name="modelos/novo" options={{ title: t('Novo modelo') }} />
        <Stack.Screen name="denuncias" options={{ title: t('Denúncias') }} />
        <Stack.Screen name="notificacoes/index" options={{ title: t('Quando o app me avisa') }} />
        <Stack.Screen name="notificacoes/um-por-um" options={{ title: t('Escolher um por um') }} />
        <Stack.Screen name="caixa-de-notificacoes" options={{ title: t('Notificações') }} />
        <Stack.Screen name="versiculo/index" options={{ title: t('Versículo do dia') }} />
        <Stack.Screen name="versiculo/traducao" options={{ title: t('Sobre a tradução') }} />
        {/* D119: o passeio do primeiro acesso aparece no lugar, sem deslizar. */}
        <Stack.Screen
          name="passeio"
          options={{ title: t('Passeio pelo app'), animation: 'fade' }}
        />
        <Stack.Screen name="privacidade" options={{ title: t('Privacidade') }} />
        <Stack.Screen name="pendencias" options={{ title: t('Uso sem internet') }} />
        <Stack.Screen name="minha-escala" options={{ title: t('Minha escala') }} />
        {/* Antiga aba Programas (D57): redireciona para a Agenda no modo Lista. */}
        <Stack.Screen name="programacoes" options={{ title: t('Agenda') }} />
        {/* Antiga aba Escalas (D68): redireciona para a Agenda, "Só o que é meu". */}
        <Stack.Screen name="escalas/index" options={{ title: t('Agenda') }} />
        <Stack.Screen name="excluir-conta" options={{ title: t('Excluir conta') }} />
        {/* D77: limpar os próximos encontros e excluir a comunidade (dois passos, sem digitar). */}
        <Stack.Screen
          name="limpar-proximos-encontros"
          options={{ title: t('Limpar próximos encontros') }}
        />
        <Stack.Screen name="excluir-comunidade" options={{ title: t('Excluir comunidade') }} />
      </Stack>
      {/* A barra de abas também nas telas empilhadas de navegação (D56), por cima da pilha. */}
      <BarraDaPilha />
      {/* TC-16 pendente (admin promovido depois ou termo novo): folha antes de administrar. */}
      <TermoDoAdminPendente />
      {/* Quem nunca respondeu ao pedido do sistema: a pergunta logo depois de entrar. */}
      <PedidoDeNotificacoes />
    </>
  )
}
