import { escolherAparencia, useAparencia, type Aparencia } from '@/estado/aparencia'
import { useIdioma, type Traduzir } from '@/i18n'
import { FolhaNaTela } from '@/ui/FolhaNaTela'
import { ListaDeOpcoes, type Opcao } from '@/ui/ListaDeOpcoes'

export function nomeDaAparencia(aparencia: Aparencia, t: Traduzir): string {
  switch (aparencia) {
    case 'escuro':
      return t('Escura')
    case 'claro':
      return t('Clara')
    case 'sistema':
      return t('Seguir o celular')
  }
}

/** A escolha da aparência (D121): tocar já troca o app inteiro e fecha a folha. */
export function FolhaDeAparencia({ aberta, aoFechar }: { aberta: boolean; aoFechar: () => void }) {
  const { t } = useIdioma()
  const aparencia = useAparencia()
  const opcoes: Opcao<Aparencia>[] = [
    { valor: 'escuro', rotulo: nomeDaAparencia('escuro', t), descricao: t('Como a noite') },
    { valor: 'claro', rotulo: nomeDaAparencia('claro', t), descricao: t('Como a manhã') },
    {
      valor: 'sistema',
      rotulo: nomeDaAparencia('sistema', t),
      descricao: t('Muda junto com o seu aparelho'),
    },
  ]
  return (
    <FolhaNaTela aberta={aberta} titulo={t('Aparência')} aoFechar={aoFechar}>
      <ListaDeOpcoes
        rotulo={t('Aparência do app')}
        opcoes={opcoes}
        valor={aparencia}
        aoMudar={(valor, origem) => {
          escolherAparencia(valor)
          if (origem === 'toque') aoFechar()
        }}
      />
    </FolhaNaTela>
  )
}
