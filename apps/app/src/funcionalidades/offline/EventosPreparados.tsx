import { router } from 'expo-router'

import { useIdioma } from '@/i18n'
import { formatarQuando } from '@/utilidades/datas'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'

import { diaEMesNoAparelho } from './formatos'
import { useOffline } from './ProvedorOffline'

/** Sem conexão, o Início mostra o que está guardado neste aparelho para abrir na hora. */
export function EventosPreparados() {
  const { t, idioma } = useIdioma()
  const offline = useOffline()
  if (!offline.disponivel || (!offline.pacotes.length && !offline.repertorios.length)) return null
  return (
    <Secao
      titulo={t('Baixados para usar sem internet')}
      rodape={t(
        'Abrem mesmo sem conexão. O que você marcar vai para o servidor quando a internet voltar.',
      )}
    >
      <CartaoDeVidro lista>
        <Lista>
          {offline.pacotes.map((p) => (
            <LinhaDeLista
              key={p.eventoId}
              icone="guardadoNoAparelho"
              titulo={p.titulo}
              descricao={t('{{quando}} · válido até {{dia}}', {
                quando: formatarQuando(p.inicio, p.fuso, idioma),
                dia: diaEMesNoAparelho(offline.validoAte ?? p.validoAte),
              })}
              aoPressionar={() =>
                router.push({ pathname: '/evento/[eventoId]', params: { eventoId: p.eventoId } })
              }
            />
          ))}
          {/* O repertório para tocar (D71): abre o Meu repertório, que lê da cópia do aparelho. */}
          {offline.repertorios.map((r) => (
            <LinhaDeLista
              key={`repertorio-${r.eventoId}`}
              icone="musica"
              titulo={t('Repertório: {{encontro}}', { encontro: r.titulo })}
              descricao={t('{{n}} música · {{quando}} · válido até {{dia}}', {
                n: r.musicas,
                plural: '{{n}} músicas · {{quando}} · válido até {{dia}}',
                quando: formatarQuando(r.inicio, r.fuso, idioma),
                dia: diaEMesNoAparelho(offline.validoAte ?? r.validoAte),
              })}
              rotuloAcessivel={t(
                'Repertório de {{encontro}}, pronto para tocar sem internet. Abrir o Meu repertório.',
                { encontro: r.titulo },
              )}
              aoPressionar={() => router.push('/meu-repertorio')}
            />
          ))}
        </Lista>
      </CartaoDeVidro>
    </Secao>
  )
}
