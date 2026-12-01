import { BORDA, ESPACO, HALO_DE_FOCO, RAIO, TIPO } from '@uj/tokens'
import { useId, useState } from 'react'
import { View } from 'react-native'

import { useIdioma } from '@/i18n'

import { usePreferenciasDeAcessibilidade } from './acessibilidade'
import { BlocoDoCampo } from './Campo'
import type { PropsDoCampoDeEscolha } from './CampoDeEscolha'
import { comOpacidade } from './cor'
import { itensDoSeletor, NADA_ESCOLHIDO, valorEscolhido } from './escolha'
import { FAMILIA } from './fontes'
import { Icone } from './Icone'
import { useTema } from './tema'
import { useAnunciar } from './useAnunciar'

export type { PropsDoCampoDeEscolha }

/**
 * Web: o `<select>` do navegador, com a caixa do Campo (D64): 56 de altura, raio 16, borda neutra,
 * anel de foco visível só no foco e o anel de erro permanente, nos temas claro e escuro (o
 * `color-scheme` faz a lista aberta seguir o tema). A seta é a do app, desenhada por cima; a do
 * navegador some (`appearance: none`). Teclado, leitor de tela e celular usam o controle nativo.
 */
export function CampoDeEscolha<T extends string>({
  rotulo,
  opcoes,
  valor,
  aoMudar,
  textoVazio,
  ajuda,
  erro,
  apoio,
  opcional,
  desabilitado = false,
}: PropsDoCampoDeEscolha<T>) {
  const { cores, escuro } = useTema()
  const { aumentarContraste } = usePreferenciasDeAcessibilidade()
  const { t } = useIdioma()
  const id = useId()
  const [focado, setFocado] = useState(false)
  useAnunciar(erro ? `${rotulo}: ${erro}` : null, { naWeb: true })
  const vazio = textoVazio ?? t('Escolha...')
  const { itens, marcado, escolhida } = itensDoSeletor(opcoes, valor, vazio)
  const ajudaEfetiva = ajuda ?? escolhida?.descricao

  const corDoAnel = erro ? cores.erro : cores.foco
  // Anel de 2 pt: a borda de 1 mais 1 por dentro; o halo de 4 só com foco.
  const anel = erro || focado ? `inset 0 0 0 1px ${corDoAnel}` : ''
  const halo = focado ? `0 0 0 ${HALO_DE_FOCO}px ${erro ? cores.erroFundo : cores.focoHalo}` : ''
  const sombra = [anel, halo].filter(Boolean).join(', ') || 'none'
  const apagado = comOpacidade(cores.textoSuave, 0.6)
  const corDoValor = desabilitado
    ? apagado
    : marcado === NADA_ESCOLHIDO
      ? cores.campoExemplo
      : cores.texto
  const corDaBorda = desabilitado
    ? aumentarContraste
      ? cores.textoSuave
      : 'transparent'
    : erro
      ? cores.erro
      : focado
        ? cores.foco
        : aumentarContraste
          ? cores.texto
          : cores.campoBorda

  return (
    <BlocoDoCampo
      rotulo={rotulo}
      opcional={opcional}
      idDoRotulo={`rotulo-${id}`}
      ajuda={ajudaEfetiva}
      erro={erro}
      apoio={apoio}
      idDaAjuda={`ajuda-${id}`}
      idDoErro={`erro-${id}`}
    >
      <View style={{ position: 'relative' }}>
        <select
          data-campo=""
          aria-labelledby={`rotulo-${id}`}
          aria-describedby={erro ? `erro-${id}` : ajudaEfetiva ? `ajuda-${id}` : undefined}
          aria-invalid={erro ? true : undefined}
          value={marcado}
          disabled={desabilitado}
          onFocus={() => setFocado(true)}
          onBlur={() => setFocado(false)}
          onChange={(e) => {
            const v = valorEscolhido(opcoes, e.currentTarget.value)
            if (v !== null && v !== valor) aoMudar(v)
          }}
          style={{
            boxSizing: 'border-box',
            width: '100%',
            height: 56,
            padding: `0 48px 0 ${ESPACO.e16}px`,
            borderRadius: RAIO.campo,
            border: `${aumentarContraste ? BORDA.contraste : BORDA.fina}px solid ${corDaBorda}`,
            boxShadow: sombra,
            transition: 'box-shadow 160ms ease-out, border-color 160ms ease-out',
            outline: 'none',
            appearance: 'none',
            WebkitAppearance: 'none',
            cursor: desabilitado ? 'not-allowed' : 'pointer',
            background: desabilitado ? cores.campoDesabilitado : cores.campoFundo,
            color: corDoValor,
            colorScheme: escuro ? 'dark' : 'light',
            fontFamily: FAMILIA.texto,
            fontSize: TIPO.campo.tamanho,
            lineHeight: `${TIPO.campo.altura}px`,
            textOverflow: 'ellipsis',
          }}
        >
          {itens.map((item) => (
            // O texto vai no `label` (lido pelo navegador e pelo leitor de tela), sem filho de texto.
            // A linha "Escolha..." fica no topo como dica, mas não se escolhe de volta.
            <option
              key={item.valor}
              value={item.valor}
              label={item.rotulo}
              disabled={item.valor === NADA_ESCOLHIDO}
              style={{ color: cores.texto, background: cores.campoFundo }}
            />
          ))}
        </select>
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            right: ESPACO.e16,
            top: 0,
            bottom: 0,
            justifyContent: 'center',
          }}
        >
          <Icone nome="abrirLista" cor={desabilitado ? apagado : cores.textoSuave} tamanho={20} />
        </View>
      </View>
    </BlocoDoCampo>
  )
}
