import { TelaResumoDoMes } from '@/funcionalidades/frequencia/TelaResumoDoMes'

/** O mês vem de `?mes=AAAA-MM`; sem ele, o mês anterior. */
export default function Rota() {
  return <TelaResumoDoMes />
}
