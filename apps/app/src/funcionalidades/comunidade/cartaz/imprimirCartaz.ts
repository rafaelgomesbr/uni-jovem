import { Directory, File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'

/**
 * No celular, a folha vai para a folha de compartilhar do sistema: dali dá para imprimir, guardar
 * em Arquivos ou mandar para quem imprime. O arquivo fica no cache, numa pasta só dele.
 */
export async function imprimirCartaz(html: string, titulo: string): Promise<'aberto' | 'falhou'> {
  try {
    const pasta = new Directory(Paths.cache, 'uj-cartaz')
    if (pasta.exists) pasta.delete()
    pasta.create({ intermediates: true, idempotent: true })
    const arquivo = new File(pasta, 'folha-para-a-parede.html')
    arquivo.create({ overwrite: true })
    await arquivo.write(html)
    if (!(await Sharing.isAvailableAsync())) return 'falhou'
    await Sharing.shareAsync(arquivo.uri, {
      mimeType: 'text/html',
      UTI: 'public.html',
      dialogTitle: titulo,
    })
    return 'aberto'
  } catch {
    return 'falhou'
  }
}
