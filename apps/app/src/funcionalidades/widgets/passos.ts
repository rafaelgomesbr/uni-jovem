import { Platform } from 'react-native'

import { paraTraduzir } from '@/i18n'

/**
 * Como pôr o widget na tela de início (D144), com os nomes que cada celular mostra. Lidos na folha
 * "O encontro na tela de início" e em "Dúvidas e contato". `{{app}}` é o nome do app.
 */
export const PASSOS_DO_WIDGET: readonly string[] =
  Platform.OS === 'ios'
    ? [
        paraTraduzir('Segure o dedo num espaço vazio da tela de início, até os ícones tremerem.'),
        paraTraduzir('Toque em Editar e em Adicionar widget.'),
        paraTraduzir('Procure {{app}} e escolha Próximo encontro ou Para responder.'),
      ]
    : [
        paraTraduzir('Segure o dedo num espaço vazio da tela de início.'),
        paraTraduzir('Toque em Widgets.'),
        paraTraduzir('Procure {{app}}, segure o quadro e solte na tela.'),
      ]
