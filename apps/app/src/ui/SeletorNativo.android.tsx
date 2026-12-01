import {
  DropdownMenuItem,
  ExposedDropdownMenu,
  ExposedDropdownMenuBox,
  Host,
  OutlinedTextField,
  Shape,
  Text,
  type TextFieldRef,
} from '@expo/ui/jetpack-compose'
import {
  fillMaxWidth,
  menuAnchor,
  onVisibilityChanged,
  semantics,
} from '@expo/ui/jetpack-compose/modifiers'
import { RAIO } from '@uj/tokens'
import { useEffect, useRef, useState } from 'react'

import { comOpacidade } from './cor'
import type { PropsDoSeletorNativo } from './SeletorNativo'
import { useTema } from './tema'

export type { PropsDoSeletorNativo }

/**
 * Android: o menu suspenso do Material 3 (`ExposedDropdownMenuBox`), o "select" do Android. É o
 * mesmo arranjo do `Picker` universal do `@expo/ui`, com três ajustes que ele não deixa fazer: o
 * campo ocupa a largura toda (o universal fica em 280 dp), tem a seta para baixo (sem ela não
 * parece abrir nada) e usa as cores, a borda e o raio 16 do Campo do app, com o erro em vermelho.
 * Os nós são todos do módulo ExpoUI que já está no binário: nada de módulo nativo novo.
 */
export function SeletorNativo({
  itens,
  marcado,
  aoMudar,
  rotulo,
  rotuloMarcado,
  desabilitado,
  comErro,
}: PropsDoSeletorNativo) {
  const { cores, escuro } = useTema()
  const [aberto, setAberto] = useState(false)
  const [visivel, setVisivel] = useState(false)
  const campo = useRef<TextFieldRef>(null)

  // O campo âncora não é controlado: o texto da escolha entra por fora, quando ele já está na tela.
  useEffect(() => {
    if (visivel) void campo.current?.setText(rotuloMarcado)
  }, [rotuloMarcado, visivel])

  const apagado = comOpacidade(cores.textoSuave, 0.6)
  return (
    <Host
      matchContents={{ vertical: true }}
      colorScheme={escuro ? 'dark' : 'light'}
      seedColor={cores.primaria}
      style={{ alignSelf: 'stretch' }}
    >
      <ExposedDropdownMenuBox
        expanded={aberto}
        {...(desabilitado ? {} : { onExpandedChange: setAberto })}
      >
        <OutlinedTextField
          ref={campo}
          readOnly
          singleLine
          enabled={!desabilitado}
          isError={comErro}
          // Chamado como função: o JSX perde o tipo de forma que o campo exige.
          shape={Shape.RoundedCorner({ cornerRadii: cantos(RAIO.campo) })}
          colors={{
            focusedTextColor: cores.texto,
            unfocusedTextColor: cores.texto,
            errorTextColor: cores.texto,
            disabledTextColor: apagado,
            focusedContainerColor: cores.campoFundo,
            unfocusedContainerColor: cores.campoFundo,
            errorContainerColor: cores.campoFundo,
            disabledContainerColor: cores.campoDesabilitado,
            focusedIndicatorColor: cores.foco,
            unfocusedIndicatorColor: cores.campoBorda,
            errorIndicatorColor: cores.erro,
            disabledIndicatorColor: cores.campoDesabilitado,
            focusedTrailingIconColor: cores.textoSuave,
            unfocusedTrailingIconColor: cores.textoSuave,
            errorTrailingIconColor: cores.textoSuave,
            disabledTrailingIconColor: apagado,
          }}
          modifiers={[
            menuAnchor(),
            fillMaxWidth(),
            onVisibilityChanged(setVisivel),
            // O TalkBack lê o nome do campo e a escolha juntos ("Mês, março").
            semantics({ contentDescription: `${rotulo}, ${rotuloMarcado}` }),
          ]}
        >
          <OutlinedTextField.TrailingIcon>
            <Text color={desabilitado ? apagado : cores.textoSuave}>▾</Text>
          </OutlinedTextField.TrailingIcon>
        </OutlinedTextField>
        <ExposedDropdownMenu
          expanded={aberto}
          onDismissRequest={() => setAberto(false)}
          containerColor={cores.campoFundo}
        >
          {itens.map((item) => (
            <DropdownMenuItem
              key={item.valor}
              onClick={() => {
                setAberto(false)
                if (item.valor !== marcado) aoMudar(item.valor)
              }}
            >
              <DropdownMenuItem.Text>
                <Text color={cores.texto}>{item.rotulo}</Text>
              </DropdownMenuItem.Text>
            </DropdownMenuItem>
          ))}
        </ExposedDropdownMenu>
      </ExposedDropdownMenuBox>
    </Host>
  )
}

function cantos(raio: number) {
  return { topStart: raio, topEnd: raio, bottomStart: raio, bottomEnd: raio }
}
