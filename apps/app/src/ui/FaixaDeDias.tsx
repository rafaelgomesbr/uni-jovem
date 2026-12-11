import { ESPACO, RAIO } from '@uj/tokens'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import Animated from 'react-native-reanimated'

import { Gota, type Retangulo } from './Gota'
import { Texto } from './Texto'
import { useTema } from './tema'
import { useToqueComMola } from './useToqueComMola'
import { Vidro } from './Vidro'

export interface DiaDaFaixa<T extends string> {
  valor: T
  /** "Sáb". */
  nome: string
  /** "12". */
  numero: string
  /** Há encontro neste dia: o ponto coral embaixo do número. */
  comPonto: boolean
  /** "Amanhã, 1 encontro": diz por extenso o que o ponto mostra. */
  rotuloAcessivel: string
}

/**
 * Os dias lado a lado numa faixa de vidro (D119): o nome, o número e um ponto coral nos que têm
 * encontro; a gota marca o escolhido e escorre até o outro. Cada dia é um botão, e o leitor de tela
 * ouve o dia e quantos encontros ele tem.
 */
export function FaixaDeDias<T extends string>({
  dias,
  escolhido,
  aoEscolher,
}: {
  dias: readonly DiaDaFaixa<T>[]
  escolhido: T
  aoEscolher: (dia: T) => void
}) {
  const [medidas, setMedidas] = useState<Readonly<Record<string, Retangulo>>>({})
  const alvo = medidas[escolhido]
  return (
    <Vidro raio={RAIO.aba} testID="faixa-de-dias" style={{ padding: ESPACO.e6 }}>
      <View style={{ flexDirection: 'row' }}>
        {alvo ? <Gota alvo={alvo} /> : null}
        {dias.map((d) => (
          <Dia
            key={d.valor}
            dia={d}
            marcado={d.valor === escolhido}
            aoEscolher={() => aoEscolher(d.valor)}
            aoMedir={(m) => setMedidas((antes) => ({ ...antes, [d.valor]: m }))}
          />
        ))}
      </View>
    </Vidro>
  )
}

function Dia<T extends string>({
  dia,
  marcado,
  aoEscolher,
  aoMedir,
}: {
  dia: DiaDaFaixa<T>
  marcado: boolean
  aoEscolher: () => void
  aoMedir: (medida: Retangulo) => void
}) {
  const { cores } = useTema()
  const toque = useToqueComMola()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={dia.rotuloAcessivel}
      accessibilityState={{ selected: marcado }}
      aria-pressed={marcado}
      onPress={aoEscolher}
      onPressIn={toque.aoPressionarDentro}
      onPressOut={toque.aoPressionarFora}
      onLayout={(e) => {
        const { x, y, width, height } = e.nativeEvent.layout
        aoMedir({ x, y, largura: width, altura: height })
      }}
      style={{ flex: 1 }}
    >
      <Animated.View
        style={[
          { alignItems: 'center', gap: 3, paddingTop: 9, paddingBottom: 13 },
          toque.estiloDoToque,
        ]}
      >
        <Texto variante="diaDaFaixa" cor="textoSuave">
          {dia.nome}
        </Texto>
        <Texto variante="numeroDoDia">{dia.numero}</Texto>
        {dia.comPonto ? (
          <View
            style={{
              position: 'absolute',
              bottom: ESPACO.e6,
              width: 5,
              height: 5,
              borderRadius: RAIO.pilula,
              backgroundColor: cores.primaria,
            }}
          />
        ) : null}
      </Animated.View>
    </Pressable>
  )
}
