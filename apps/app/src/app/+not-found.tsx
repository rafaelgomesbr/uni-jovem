import { router } from 'expo-router'

import { useIdioma } from '@/i18n'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { Tela } from '@/ui/Tela'

/**
 * Não encontrado (3.7.9): estado vazio de tela inteira, alinhado à esquerda,
 * com o primário "Voltar ao início". `replace`, não `push`: não empilha rota
 * nem volta para o endereço que não existe. Sem sessão, o Início leva ao login
 * (o guarda do grupo autenticado), sem laço.
 */
export default function NaoEncontrado() {
  const { t } = useIdioma()
  return (
    <Tela pilha titulo={t('Não encontrado')}>
      <EstadoVazio
        icone="erro"
        titulo={t('Página não encontrada')}
        descricao={t('O endereço pode estar incompleto ou a página mudou de lugar.')}
        acao={{ titulo: t('Voltar ao início'), aoPressionar: () => router.replace('/') }}
        telaInteira
      />
    </Tela>
  )
}
