import { ESPACO, RAIO } from '@uj/tokens'
import { View } from 'react-native'

import { NOME_DO_APP } from '@/constantes'
import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { Folha } from '@/ui/Folha'
import { useTema } from '@/ui/tema'
import { Texto } from '@/ui/Texto'

import { useFusoDaComunidade } from '../comunidade/consultas'
import { useInicio } from '../inicio/consultas'
import { quadroDoEncontro } from './conteudo'
import { PASSOS_DO_WIDGET } from './passos'

/** O lado do disco do sol na prévia, e o recuo dele para fora do quadro (como no widget). */
const SOL = 52
const RECUO_DO_SOL = -16

/**
 * Rota `/na-tela-de-inicio` (folha, D144): como pôr o próximo encontro na tela de início do
 * celular. A prévia usa o encontro de verdade da pessoa (o mesmo quadro que o widget recebe), para
 * ela reconhecer o que vai aparecer. Abre de "Quando o app me avisa".
 */
export function TelaNaTelaDeInicio() {
  const { t, idioma } = useIdioma()
  const { cores } = useTema()
  const { comunidadeAtiva } = useSessao()
  const fuso = useFusoDaComunidade()
  const inicio = useInicio(comunidadeAtiva?.id ?? null)
  const q = quadroDoEncontro(inicio.data ?? null, new Date(), {
    idioma,
    fuso,
    // A prévia não se toca: não precisa de link.
    link: () => '',
    nomeDoApp: NOME_DO_APP,
  })
  const comEncontro = q.tipo === 'encontro'
  return (
    <Folha titulo={t('O encontro na tela de início')}>
      <Texto variante="corpo">
        {t(
          'O quadro mostra o próximo encontro e a sua parte, sem abrir o app. O sol sobe conforme o dia chega.',
        )}
      </Texto>
      <View
        accessible
        accessibilityLabel={
          comEncontro
            ? t('Prévia do quadro: {{rotulo}}, {{hora}}, {{titulo}}. {{parte}}', {
                rotulo: q.rotulo,
                hora: q.hora,
                titulo: q.titulo,
                parte: q.parte,
              })
            : t('Prévia do quadro: {{titulo}}', { titulo: q.vazioTitulo })
        }
        style={{
          alignSelf: 'center',
          width: '62%',
          aspectRatio: 1,
          borderRadius: RAIO.cartao,
          backgroundColor: cores.ceuTopo,
          padding: ESPACO.e16,
          overflow: 'hidden',
          justifyContent: 'space-between',
          marginVertical: ESPACO.e8,
        }}
      >
        <View
          style={{
            position: 'absolute',
            right: RECUO_DO_SOL,
            top: RECUO_DO_SOL,
            width: SOL,
            height: SOL,
            borderRadius: SOL / 2,
            backgroundColor: cores.solMeio,
          }}
        />
        <View>
          <Texto variante="rotulo" cor="destaque">
            {comEncontro ? q.rotulo : ' '}
          </Texto>
          <Texto variante="tituloMomento">{comEncontro ? q.hora : ''}</Texto>
        </View>
        <View style={{ gap: ESPACO.e4 }}>
          <Texto variante="tituloItem" numberOfLines={2}>
            {comEncontro ? q.titulo : q.vazioTitulo}
          </Texto>
          <Texto
            variante="apoio"
            cor={comEncontro && q.parteConfirmada ? 'sucesso' : 'textoSuave'}
            numberOfLines={2}
          >
            {comEncontro ? q.parte : q.vazioTexto}
          </Texto>
        </View>
      </View>
      <View style={{ gap: ESPACO.e8 }}>
        {PASSOS_DO_WIDGET.map((p, n) => (
          <Texto key={p} variante="corpo">
            {`${n + 1}. ${t(p, { app: NOME_DO_APP })}`}
          </Texto>
        ))}
      </View>
    </Folha>
  )
}
