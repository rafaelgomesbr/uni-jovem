import type { Idioma } from '@uj/dominio'

import { idiomaAtivo } from '@/i18n/idiomaAtivo'
import { tradutorPara } from '@/i18n/traduzir'
import type { DiaDaFaixa } from '@/ui/FaixaDeDias'
import {
  diaDaSemana,
  diasCurtos,
  formatarDataPorExtenso,
  somarDias,
  type DataLocal,
} from '@/utilidades/datas'

import { primeiraMaiuscula } from './semanas'

/** "Hoje", "Amanhã" ou "Quinta, 3 de dezembro". */
export function rotuloDoDia(
  dia: DataLocal,
  hoje: DataLocal,
  idioma: Idioma = idiomaAtivo(),
): string {
  const t = tradutorPara(idioma)
  if (dia === hoje) return t('Hoje')
  if (dia === somarDias(hoje, 1)) return t('Amanhã')
  return primeiraMaiuscula(formatarDataPorExtenso(dia, false, idioma))
}

/**
 * Os 7 dias a partir de hoje para a faixa de vidro (D119, D126), com o ponto coral nos que têm
 * encontro e o rótulo falado ("Amanhã, 2 encontros"). A Sua semana e a Agenda usam a mesma faixa.
 */
export function diasDaFaixa(
  hoje: DataLocal,
  quantosNoDia: (dia: DataLocal) => number,
  idioma: Idioma,
): DiaDaFaixa<DataLocal>[] {
  const t = tradutorPara(idioma)
  return Array.from({ length: 7 }, (_, i) => {
    const d = somarDias(hoje, i)
    const n = quantosNoDia(d)
    const nome = rotuloDoDia(d, hoje, idioma)
    return {
      valor: d,
      nome: primeiraMaiuscula(diasCurtos(idioma)[diaDaSemana(d)] ?? ''),
      numero: String(Number(d.slice(8, 10))),
      comPonto: n > 0,
      rotuloAcessivel:
        n > 0
          ? t('{{dia}}, {{n}} encontro', { dia: nome, n, plural: '{{dia}}, {{n}} encontros' })
          : t('{{dia}}, nenhum encontro', { dia: nome }),
    }
  })
}
