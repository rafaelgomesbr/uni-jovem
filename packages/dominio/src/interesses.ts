/**
 * "Tenho interesse" (D85): as áreas da igreja em que a pessoa gostaria de servir.
 * Catálogo único: a API valida a lista por aqui e o app desenha a tela daqui.
 * Os nomes seguem os departamentos e ministérios da igreja local adventista; a
 * Cozinha, a Decoração e a Limpeza entram porque é por onde muita gente começa.
 */

export const GRUPOS_DE_INTERESSE = [
  { id: 'criancas', nome: 'Crianças e adolescentes' },
  { id: 'jovens', nome: 'Jovens' },
  { id: 'culto', nome: 'Louvor e culto' },
  { id: 'ensino', nome: 'Ensino e missão' },
  { id: 'cuidado', nome: 'Cuidado e serviço' },
  { id: 'bastidores', nome: 'Bastidores' },
] as const

export type GrupoDeInteresse = (typeof GRUPOS_DE_INTERESSE)[number]['id']

export interface AreaDeInteresse {
  id: string
  grupo: GrupoDeInteresse
  nome: string
  /** Uma linha, em palavras comuns: o que a pessoa faria ali. */
  descricao: string
}

export const AREAS_DE_INTERESSE = [
  {
    id: 'ministerio_da_crianca',
    grupo: 'criancas',
    nome: 'Ministério da Criança',
    descricao: 'Programas e cultos para as crianças.',
  },
  {
    id: 'escola_sabatina_infantil',
    grupo: 'criancas',
    nome: 'Escola Sabatina infantil',
    descricao: 'Ensinar a lição nas classes das crianças.',
  },
  {
    id: 'aventureiros',
    grupo: 'criancas',
    nome: 'Aventureiros',
    descricao: 'Clube das crianças de 6 a 9 anos, junto com as famílias.',
  },
  {
    id: 'desbravadores',
    grupo: 'criancas',
    nome: 'Desbravadores',
    descricao: 'Clube de 10 a 15 anos: acampamentos, especialidades e muita aventura.',
  },
  {
    id: 'adolescentes',
    grupo: 'criancas',
    nome: 'Ministério do Adolescente',
    descricao: 'Encontros e apoio para os adolescentes.',
  },
  {
    id: 'ministerio_jovem',
    grupo: 'jovens',
    nome: 'Ministério Jovem',
    descricao: 'Sábado Jovem, Culto JA e programas dos jovens.',
  },
  {
    id: 'classe_jovem',
    grupo: 'jovens',
    nome: 'Classe jovem',
    descricao: 'Estudar e conduzir a lição da Escola Sabatina com os jovens.',
  },
  {
    id: 'universitarios',
    grupo: 'jovens',
    nome: 'Universitários',
    descricao: 'Apoio e encontros para quem está na faculdade.',
  },
  {
    id: 'musica_cantar',
    grupo: 'culto',
    nome: 'Música: cantar',
    descricao: 'Coral, quarteto, grupo de louvor ou solo.',
  },
  {
    id: 'musica_tocar',
    grupo: 'culto',
    nome: 'Música: tocar',
    descricao: 'Teclado, violão, bateria ou outro instrumento.',
  },
  {
    id: 'sonoplastia',
    grupo: 'culto',
    nome: 'Sonoplastia e projeção',
    descricao: 'Som, telão e transmissão do culto.',
  },
  {
    id: 'recepcao',
    grupo: 'culto',
    nome: 'Recepção',
    descricao: 'Receber quem chega com um sorriso.',
  },
  {
    id: 'diaconato',
    grupo: 'culto',
    nome: 'Diaconato',
    descricao: 'Diáconos e diaconisas: ordem do culto, ofertas e Santa Ceia.',
  },
  {
    id: 'escola_sabatina',
    grupo: 'ensino',
    nome: 'Escola Sabatina',
    descricao: 'Ensinar a lição numa classe de adultos.',
  },
  {
    id: 'ministerio_pessoal',
    grupo: 'ensino',
    nome: 'Ministério Pessoal',
    descricao: 'Estudos bíblicos e visitas.',
  },
  {
    id: 'pequenos_grupos',
    grupo: 'ensino',
    nome: 'Pequenos grupos',
    descricao: 'Abrir a casa ou conduzir um pequeno grupo.',
  },
  {
    id: 'evangelismo',
    grupo: 'ensino',
    nome: 'Evangelismo',
    descricao: 'Semanas de evangelismo, feiras e missões.',
  },
  {
    id: 'asa',
    grupo: 'cuidado',
    nome: 'Ação Solidária Adventista',
    descricao: 'Doações, cestas e ajuda a quem precisa.',
  },
  {
    id: 'cozinha',
    grupo: 'cuidado',
    nome: 'Cozinha',
    descricao: 'Almoços, lanches e confraternizações.',
  },
  {
    id: 'intercessao',
    grupo: 'cuidado',
    nome: 'Intercessão',
    descricao: 'Orar pelos pedidos da igreja.',
  },
  {
    id: 'ministerio_da_mulher',
    grupo: 'cuidado',
    nome: 'Ministério da Mulher',
    descricao: 'Encontros, apoio e cuidado entre as mulheres.',
  },
  {
    id: 'ministerio_da_familia',
    grupo: 'cuidado',
    nome: 'Ministério da Família',
    descricao: 'Casais, pais e filhos.',
  },
  {
    id: 'saude',
    grupo: 'cuidado',
    nome: 'Saúde',
    descricao: 'Feiras de saúde e vida saudável.',
  },
  {
    id: 'possibilidades',
    grupo: 'cuidado',
    nome: 'Ministério de Possibilidades',
    descricao: 'Inclusão de pessoas com deficiência.',
  },
  {
    id: 'comunicacao',
    grupo: 'bastidores',
    nome: 'Comunicação',
    descricao: 'Fotos, vídeos e redes sociais da igreja.',
  },
  {
    id: 'decoracao',
    grupo: 'bastidores',
    nome: 'Decoração',
    descricao: 'Deixar o templo bonito nas datas especiais.',
  },
  {
    id: 'manutencao',
    grupo: 'bastidores',
    nome: 'Limpeza e manutenção',
    descricao: 'Cuidar do templo e do salão.',
  },
  {
    id: 'secretaria',
    grupo: 'bastidores',
    nome: 'Secretaria e tesouraria',
    descricao: 'Ajudar com registros e organização.',
  },
] as const satisfies readonly AreaDeInteresse[]

export type IdDaAreaDeInteresse = (typeof AREAS_DE_INTERESSE)[number]['id']

/** Os ids, na ordem do catálogo, no formato que o `z.enum` pede. */
export const IDS_DAS_AREAS_DE_INTERESSE = AREAS_DE_INTERESSE.map(
  (a) => a.id,
) as unknown as readonly [IdDaAreaDeInteresse, ...IdDaAreaDeInteresse[]]

/** Limite do texto livre "Outra área ou um recado" (o mesmo do banco). */
export const LIMITE_DO_RECADO_DE_INTERESSE = 300

const PELO_ID = new Map<string, AreaDeInteresse>(AREAS_DE_INTERESSE.map((a) => [a.id, a]))

export function ehAreaDeInteresse(id: string): id is IdDaAreaDeInteresse {
  return PELO_ID.has(id)
}

export function areaDeInteresse(id: string): AreaDeInteresse | undefined {
  return PELO_ID.get(id)
}

/**
 * As áreas na ordem do catálogo, sem repetição e sem o que não existe mais: um
 * id retirado do catálogo numa versão nova não quebra quem já tinha marcado.
 */
export function areasEmOrdem(ids: readonly string[]): IdDaAreaDeInteresse[] {
  const marcadas = new Set(ids)
  return AREAS_DE_INTERESSE.filter((a) => marcadas.has(a.id)).map((a) => a.id)
}

export interface PessoaComInteresses {
  vinculoId: string
  nome: string
  areas: readonly string[]
}

/** Para a liderança: cada área com quem quer ajudar nela, as mais procuradas primeiro. */
export function quemQuerAjudarPorArea<P extends PessoaComInteresses>(
  pessoas: readonly P[],
): { area: AreaDeInteresse; pessoas: P[] }[] {
  const porArea = new Map<string, P[]>()
  for (const p of pessoas) {
    for (const id of areasEmOrdem(p.areas)) {
      const lista = porArea.get(id) ?? []
      lista.push(p)
      porArea.set(id, lista)
    }
  }
  const ordem = new Map<string, number>(AREAS_DE_INTERESSE.map((a, i) => [a.id, i]))
  return [...porArea.entries()]
    .map(([id, lista]) => ({
      area: PELO_ID.get(id)!,
      pessoas: [...lista].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    }))
    .sort(
      (a, b) =>
        b.pessoas.length - a.pessoas.length ||
        (ordem.get(a.area.id) ?? 0) - (ordem.get(b.area.id) ?? 0),
    )
}

// ---------------------------------------------------------------- acompanhamento (D86)

/**
 * Onde a liderança está com cada pessoa que quer ajudar. "Novo" é o padrão e volta sozinho
 * quando a pessoa acrescenta uma área; "Vou falar com a pessoa" guarda quem assumiu e quando.
 */
export const ESTADOS_DO_ACOMPANHAMENTO = ['novo', 'vou_falar', 'conversamos'] as const
export type EstadoDoAcompanhamento = (typeof ESTADOS_DO_ACOMPANHAMENTO)[number]

/** Em palavras comuns, para o botão e para o selo da pessoa. */
export const NOME_DO_ACOMPANHAMENTO: Readonly<Record<EstadoDoAcompanhamento, string>> = {
  novo: 'Novo',
  vou_falar: 'Vou falar com a pessoa',
  conversamos: 'Já conversamos',
}

/**
 * "Cozinha", "Cozinha e Música: tocar", "Cozinha, Música: tocar e Recepção" e, passando de
 * `maximo`, "Cozinha, Música: tocar, Recepção e mais 2". Na ordem do catálogo.
 */
export function areasEmFrase(ids: readonly string[], maximo = 3): string {
  const nomes = areasEmOrdem(ids).map((id) => PELO_ID.get(id)!.nome)
  if (nomes.length <= 1) return nomes[0] ?? ''
  if (nomes.length <= maximo) return `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`
  return `${nomes.slice(0, maximo).join(', ')} e mais ${nomes.length - maximo}`
}
