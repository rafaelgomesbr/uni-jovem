/**
 * A função `t` (D102): português é a própria chave, inglês e espanhol vêm do catálogo, o que falta
 * cai no português, variáveis e plural. E as datas e números no idioma pedido.
 */
import { definirIdiomaAtivo, formatarNumero, traduzirAgora, tradutorPara, traduzirPara } from '..'
import { formatarData, formatarDataEHora } from '@/utilidades/formatos'
import {
  falarCronometro,
  falarQuando,
  formatarDataPorExtenso,
  formatarDiaCurto,
  formatarQuando,
  nomeDoMesEAno,
} from '@/utilidades/datas'

afterEach(() => definirIdiomaAtivo('pt-BR'))

describe('t', () => {
  test('em português devolve a própria chave, com as variáveis no lugar', () => {
    expect(traduzirPara('pt-BR', 'Criar conta')).toBe('Criar conta')
    expect(traduzirPara('pt-BR', 'Idioma: {{idioma}}', { idioma: 'English' })).toBe(
      'Idioma: English',
    )
    // Texto que nem está no catálogo: em português, nada muda.
    expect(traduzirPara('pt-BR', 'Um texto que ninguém traduziu')).toBe(
      'Um texto que ninguém traduziu',
    )
  })

  test('em inglês e espanhol procura no catálogo', () => {
    expect(traduzirPara('en', 'Criar conta')).toBe('Create account')
    expect(traduzirPara('es', 'Criar conta')).toBe('Crear cuenta')
    expect(traduzirPara('en', 'Idioma: {{idioma}}', { idioma: 'Español' })).toBe(
      'Language: Español',
    )
  })

  test('o que falta no catálogo cai no português (e avisa em desenvolvimento)', () => {
    const aviso = jest.spyOn(console, 'warn').mockImplementation(() => undefined)
    expect(traduzirPara('en', 'Um texto que ninguém traduziu')).toBe(
      'Um texto que ninguém traduziu',
    )
    expect(aviso).toHaveBeenCalledWith(expect.stringContaining('sem tradução em en'))
    aviso.mockRestore()
  })

  test('plural: n igual a 1 usa a chave; qualquer outro número, o plural', () => {
    const opcoes = (n: number) => ({ n, plural: '{{n}} pessoas' })
    expect(traduzirPara('pt-BR', '{{n}} pessoa', opcoes(1))).toBe('1 pessoa')
    expect(traduzirPara('pt-BR', '{{n}} pessoa', opcoes(0))).toBe('0 pessoas')
    expect(traduzirPara('pt-BR', '{{n}} pessoa', opcoes(3))).toBe('3 pessoas')
  })

  test('um `t` por idioma, sempre o mesmo (o React Compiler refaz a tela só quando ele muda)', () => {
    expect(tradutorPara('en')).toBe(tradutorPara('en'))
    expect(tradutorPara('en')).not.toBe(tradutorPara('es'))
  })

  test('fora de componente, `traduzirAgora` usa o idioma ativo', () => {
    expect(traduzirAgora('Desfazer')).toBe('Desfazer')
    definirIdiomaAtivo('es')
    expect(traduzirAgora('Desfazer')).toBe('Deshacer')
  })
})

describe('datas e números no idioma', () => {
  const sabado = '2026-11-14'
  const instante = '2026-11-14T19:00:00.000Z'
  const fuso = 'America/Sao_Paulo'

  test('por extenso', () => {
    expect(formatarDataPorExtenso(sabado, true, 'pt-BR')).toBe('sábado, 14 de novembro de 2026')
    expect(formatarDataPorExtenso(sabado, true, 'en')).toBe('Saturday, November 14, 2026')
    expect(formatarDataPorExtenso(sabado, false, 'en')).toBe('Saturday, November 14')
    expect(formatarDataPorExtenso(sabado, true, 'es')).toBe('sábado, 14 de noviembre de 2026')
  })

  test('curto e com hora: dia, mês e ano nos três idiomas', () => {
    expect(formatarDiaCurto(sabado, 'en')).toBe('Sat, 14/11')
    expect(formatarQuando(instante, fuso, 'pt-BR')).toBe('sáb, 14/11/2026 às 16:00')
    expect(formatarQuando(instante, fuso, 'en')).toBe('Sat, 14/11/2026 at 16:00')
    expect(formatarQuando(instante, fuso, 'es')).toBe('sáb, 14/11/2026 a las 16:00')
    expect(falarQuando(instante, fuso, 'es')).toBe('sábado, 14 de noviembre de 2026, a las 16:00')
  })

  test('mês e ano, cronômetro falado', () => {
    expect(nomeDoMesEAno(sabado, 'pt-BR')).toBe('Novembro de 2026')
    expect(nomeDoMesEAno(sabado, 'en')).toBe('November 2026')
    expect(nomeDoMesEAno(sabado, 'es')).toBe('Noviembre de 2026')
    expect(falarCronometro(307_000, 'pt-BR')).toBe('5 minutos e 7 segundos')
    expect(falarCronometro(307_000, 'en')).toBe('5 minutes and 7 seconds')
    expect(falarCronometro(61_000, 'es')).toBe('1 minuto y 1 segundo')
    expect(falarCronometro(0, 'en')).toBe('0 seconds')
  })

  test('sem o idioma, vale o ativo; o padrão é português', () => {
    expect(formatarDataPorExtenso(sabado)).toBe('sábado, 14 de novembro de 2026')
    definirIdiomaAtivo('en')
    expect(formatarDataPorExtenso(sabado)).toBe('Saturday, November 14, 2026')
  })

  test('data do aparelho e números pelo Intl', () => {
    const iso = '2026-11-14T12:00:00.000Z'
    expect(formatarData(iso, 'pt-BR')).toBe('14/11/2026')
    expect(formatarData(iso, 'en')).toBe('14/11/2026')
    expect(formatarDataEHora(iso, 'es')).toMatch(/^14\/11\/2026 a las \d\d:\d\d$/)
    expect(formatarNumero(1234.5, 'pt-BR')).toBe('1.234,5')
    expect(formatarNumero(1234.5, 'en')).toBe('1,234.5')
  })
})
