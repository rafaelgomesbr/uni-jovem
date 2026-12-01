import { router } from 'expo-router'

import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { Aviso } from '@/ui/Aviso'
import { Cartao } from '@/ui/Cartao'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { EntradaEmCascata } from '@/ui/primitivasDeMovimento'

import { usePode, usePodeCadastrarMusica } from '../comunidade/permissoes'
import { useEvento } from '../eventos/consultas'
import { useInicio } from '../inicio/consultas'
import { TelaDaComunidade } from '../navegacao/TelaDaComunidade'
import { BandaDoEncontro } from './BandaDoEncontro'

/**
 * A banda do próximo encontro (o do cartão do Início), lida do próprio encontro: quem toca e, para
 * quem organiza ESTE encontro (a organização ou o líder do ministério dele, ADR 0010), o que falta
 * e o "Convocar". Some enquanto não há encontro ou ele ainda carrega: a lista de atalhos já basta.
 */
function BandaDoProximoEncontro({ comunidadeId }: { comunidadeId: string }) {
  const inicio = useInicio(comunidadeId)
  const eventoId = inicio.data?.momento?.evento?.id ?? inicio.data?.proximosEventos[0]?.id ?? null
  const evento = useEvento(comunidadeId, eventoId)
  const pode = usePode(evento.data ?? null)
  if (!evento.data) return null
  return <BandaDoEncontro evento={evento.data} podeConvocar={pode('etapa', 'gerenciar')} />
}

/**
 * Rota `/louvor` (D61, D71, D73): o atalho "Louvor" da aba Comunidade, aberto a toda a
 * comunidade. O repertório do próximo encontro (as músicas, a ordem e o tom do dia) e a banda
 * são de leitura para todos; quem organiza também edita, no próprio encontro. Reúne ainda a
 * Biblioteca de músicas e os músicos.
 */
export function TelaLouvor() {
  const { t } = useIdioma()
  const pode = usePode()
  const { comunidadeAtiva } = useSessao()
  // Quem lidera um ministério também cadastra música nova (editar e apagar seguem da organização).
  const cadastraMusica = usePodeCadastrarMusica()
  const cadastra = pode('conteudo', 'gerenciar') || cadastraMusica
  return (
    <TelaDaComunidade
      oQue="o louvor"
      titulo={t('Louvor')}
      descricao={t('O repertório do próximo encontro, a banda e as músicas.')}
    >
      {() => (
        <>
          <EntradaEmCascata ordem={1}>
            <Cartao lista>
              <Lista>
                <LinhaDeLista
                  icone="musica"
                  titulo={t('Repertório do próximo encontro')}
                  descricao={t('As músicas, a ordem e o tom do dia.')}
                  rotuloAcessivel={t(
                    'Repertório do próximo encontro. As músicas, a ordem e o tom do dia.',
                  )}
                  aoPressionar={() => router.push('/meu-repertorio')}
                />
                <LinhaDeLista
                  icone="conteudo"
                  titulo={t('Biblioteca de músicas')}
                  descricao={
                    cadastra
                      ? t('Cadastre músicas, cifras, tons e andamento.')
                      : t('As músicas da comunidade, com cifras, tons e andamento.')
                  }
                  rotuloAcessivel={t('Biblioteca de músicas. As músicas da comunidade.')}
                  aoPressionar={() =>
                    router.push({ pathname: '/conteudos', params: { tipo: 'musicas' } })
                  }
                />
                <LinhaDeLista
                  icone="pessoa"
                  titulo={t('Músicos')}
                  descricao={t('Quem toca na comunidade e o que toca.')}
                  rotuloAcessivel={t('Músicos. Quem toca na comunidade e o que toca.')}
                  aoPressionar={() =>
                    router.push({ pathname: '/conteudos', params: { tipo: 'musicos' } })
                  }
                />
                <LinhaDeLista
                  icone="eventos"
                  titulo={t('Encontros')}
                  descricao={t('Abra o encontro e veja o repertório do louvor e a banda.')}
                  rotuloAcessivel={t(
                    'Encontros. Abra o encontro e veja o repertório do louvor e a banda.',
                  )}
                  aoPressionar={() => router.push('/agenda')}
                />
              </Lista>
            </Cartao>
          </EntradaEmCascata>
          {comunidadeAtiva ? (
            <EntradaEmCascata ordem={2}>
              <BandaDoProximoEncontro comunidadeId={comunidadeAtiva.id} />
            </EntradaEmCascata>
          ) : null}
          <Aviso tipo="info" titulo={t('Só dentro da comunidade')}>
            {t(
              'As letras e cifras ficam visíveis só para quem é da comunidade: não há link público nem exportação.',
            )}
          </Aviso>
        </>
      )}
    </TelaDaComunidade>
  )
}
