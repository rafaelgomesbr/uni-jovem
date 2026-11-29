# Ministérios: contrato da API para o app (ADR 0010, D89)

Atualizado em 29/11/2026, com a migração `apps/api/migracoes/0034_ministerios.sql` e as rotas de `apps/api/src/rotas/ministerios.ts`. A etapa do app depende só deste documento. Toda rota vive em `/api/v1/c/:comunidadeId/...`, exige sessão (`Authorization: Bearer`) e vínculo ativo na comunidade do caminho; de outra comunidade, a resposta é sempre **404**.

## 1. O modelo em uma tela

- A comunidade continua sendo a igreja. Dentro dela há **ministérios** (Música, Recepção, Desbravadores), cada um com **líderes** e **membros**, e ligado a zero ou mais áreas do "Tenho interesse" (`packages/dominio/src/interesses.ts`).
- "Líder do ministério" **não é papel**. Os papéis continuam admin, organizador e membro. O líder ganha poderes **só nos encontros do ministério dele**; encontro sem ministério é **Geral (toda a igreja)** e continua só de admin e organizador.
- Todo membro continua vendo a agenda inteira (os rascunhos de um ministério aparecem também para os líderes dele). O ministério aparece como etiqueta no encontro e como filtro na Agenda.
- Ministério não se apaga: **arquiva**. Arquivado some das listas, os encontros antigos guardam a etiqueta (`arquivado: true`) e a liderança dele deixa de valer até ser reativado.
- Constantes e funções no domínio (importe de `@uj/dominio`): `LIMITE_DO_NOME_DO_MINISTERIO` (60), `LIMITE_DA_DESCRICAO_DO_MINISTERIO` (200), `FUNCOES_NO_MINISTERIO`, `NOME_DA_FUNCAO_NO_MINISTERIO` ("Líder", "Membro"), `NOME_DO_ENCONTRO_GERAL` ("Geral (toda a igreja)"), `sugestoesDeMinisterio()` (os nomes do catálogo, cada um já ligado à própria área), `ministeriosDasAreas(...)`, e na matriz `permite(ator, recurso, acao, { proprio, ministerioId })` e `permiteEmAlgumMinisterio(ator, recurso, acao)`.

## 2. Permissões (matriz em `packages/dominio/src/permissoes.ts`)

O `Ator` ganhou `ministeriosQueLidera?: string[]` (venha de `GET /c/:id` → `ministeriosQueLidero`) e o `Alvo` ganhou `ministerioId?: string | null` (o do encontro; `null` é Geral). "L" abaixo é "líder do ministério do registro".

| Recurso.ação                                                                            | Quem                                                                                |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `ministerio.ler`                                                                        | membro ou acima                                                                     |
| `ministerio.gerenciar` (criar, renomear, descrever, ligar áreas, arquivar, reativar)    | organizador ou acima                                                                |
| `ministerio.nomear_lider` (nomear e tirar líder, tirar do ministério quem é líder)      | organizador ou acima                                                                |
| `ministerio.gerenciar_membros` (acrescentar e tirar membro, "Trazer para o ministério") | organizador ou acima; L                                                             |
| `evento.criar`, `editar`, `publicar`, `cancelar_ou_adiar`, `excluir`                    | organizador ou acima; L                                                             |
| `etapa.gerenciar` (roteiro e repertório)                                                | organizador ou acima; L                                                             |
| `escala.atribuir` (convocar, tirar da escala, lembrar, avisar a banda)                  | organizador ou acima; L                                                             |
| `tarefa.gerenciar`, `material.gerenciar`, `checklist.gerenciar`, `anexo.gerenciar`      | organizador ou acima; L                                                             |
| `tarefa.concluir`, `checklist.marcar`                                                   | organizador ou acima; o responsável; L                                              |
| `nota_interna.ler`, `nota_interna.gerenciar`                                            | organizador ou acima; L                                                             |
| `ao_vivo.conduzir`                                                                      | organizador ou acima; L                                                             |
| `interesse.ler`, `interesse.acompanhar_pessoas`                                         | organizador ou acima; L (só quem marcou área ligada a um ministério que ele lidera) |

Continua **só da organização**, mesmo para o líder: limpar os próximos encontros, modelos da comunidade, repetição (séries), locais, inscrições e presença, cadastrar música na biblioteca (inclusive "Cadastrar direto" no repertório), avisos, relatórios.

Para mostrar botões sem consultar a API a cada tela: use `possoOrganizar` do detalhe do encontro e os campos `posso*` do detalhe do ministério (seção 4.3). Para o botão "Novo encontro": `permiteEmAlgumMinisterio(ator, 'evento', 'criar')`.

## 3. Erros comuns

Corpo de erro: `{ "erro": "<codigo>", "mensagem": "<frase para a tela>" }`. A `mensagem` já vem em linguagem humana; mostre como está.

| Status | `erro`                 | Quando                                                                                                                    |
| ------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 400    | `dados_invalidos`      | Corpo fora do formato (nome curto ou longo, área fora do catálogo, id inválido).                                          |
| 400    | `escolha_o_ministerio` | Líder de mais de um ministério criou encontro sem `ministerioId`. Mensagem: "Escolha o ministério do encontro."           |
| 403    | `sem_permissao`        | Papel ou liderança não permite (ex.: líder da Música mexendo no encontro da Recepção ou no Geral).                        |
| 404    | `nao_encontrado`       | Ministério, encontro ou pessoa inexistente, de outra comunidade, que saiu da comunidade, ou rascunho que a pessoa não vê. |
| 409    | `nome_repetido`        | Já existe ministério ativo com o mesmo nome (sem diferença de maiúsculas).                                                |
| 409    | `conflito`             | `versao` desatualizada no PATCH do ministério; o corpo traz `atual: { versao }`.                                          |
| 409    | `ministerio_arquivado` | Encontro novo (ou troca de ministério) ou pessoa nova num ministério arquivado.                                           |
| 409    | `comunidade_suspensa`  | Escrita em comunidade suspensa.                                                                                           |

## 4. Rotas novas

### 4.1 `GET /c/:comunidadeId/ministerios`

Permissão: `ministerio.ler`. Consulta opcional `?arquivados=sim` (só a lista dos arquivados; exige `ministerio.gerenciar`, senão 403). Padrão: os ativos, em ordem alfabética.

```json
{
  "ministerios": [
    {
      "id": "0b9c…",
      "nome": "Música",
      "descricao": "Louvor dos sábados.",
      "areas": ["musica_cantar", "musica_tocar"],
      "arquivado": false,
      "versao": 3,
      "pessoas": 4,
      "lideres": [{ "vinculoId": "7e1a…", "nome": "Júlia Ramos" }],
      "minhaFuncao": "lider"
    }
  ],
  "euLidero": ["0b9c…"],
  "euParticipo": ["0b9c…"]
}
```

`pessoas` conta líderes e membros. `minhaFuncao`: `"lider"`, `"membro"` ou `null`.

### 4.2 `POST /c/:comunidadeId/ministerios`

Permissão: `ministerio.gerenciar`. Corpo:

```json
{ "nome": "Música", "descricao": "Louvor dos sábados.", "areas": ["musica_cantar", "musica_tocar"] }
```

`nome` 2 a 60 caracteres (espaços nas pontas e repetidos são tirados); `descricao` até 200, opcional; `areas` ids do catálogo, opcional (padrão vazio). Resposta: `{ "id": "…", "versao": 1 }`. Erros: 400, 403, 409 `nome_repetido`.

### 4.3 `GET /c/:comunidadeId/ministerios/:ministerioId`

Permissão: `ministerio.ler` (também para arquivado). Resposta:

```json
{
  "id": "0b9c…",
  "nome": "Música",
  "descricao": "Louvor dos sábados.",
  "areas": ["musica_cantar", "musica_tocar"],
  "arquivado": false,
  "arquivadoEm": null,
  "versao": 3,
  "lideres": [
    {
      "vinculoId": "7e1a…",
      "nome": "Júlia Ramos",
      "papel": "membro",
      "funcao": "lider",
      "desde": "2026-11-29T18:00:00.000Z",
      "avatar": { "icone": "flor", "cor": "rosa" },
      "temFoto": false,
      "fotoVersao": null
    }
  ],
  "membros": [],
  "proximosEncontros": [
    {
      "id": "c41…",
      "titulo": "Noite de Louvor",
      "inicio": "2026-12-04T23:00:00.000Z",
      "duracaoMin": 120,
      "status": "publicado"
    }
  ],
  "minhaFuncao": "lider",
  "possoGerenciar": false,
  "possoNomearLider": false,
  "possoGerenciarMembros": true,
  "possoCriarEncontro": true
}
```

`proximosEncontros`: até 10 que ainda não terminaram, sem os cancelados (rascunho só para quem o vê). Foto da pessoa: `GET /c/:id/pessoas/:vinculoId/foto`, como na lista de membros.

### 4.4 `PATCH /c/:comunidadeId/ministerios/:ministerioId`

Permissão: `ministerio.gerenciar`. Corpo (pelo menos um campo além de `versao`; campo desconhecido dá 400):

```json
{
  "versao": 3,
  "nome": "Música e Louvor",
  "descricao": null,
  "areas": ["musica_tocar"],
  "arquivado": true
}
```

`arquivado: true` arquiva, `false` reativa. `descricao: null` apaga. Resposta: `{ "id": "…", "versao": 4 }`. Erros: 400, 403, 404, 409 `conflito` (com `atual.versao`), 409 `nome_repetido`.

### 4.5 `POST /c/:comunidadeId/ministerios/:ministerioId/membros`

Acrescentar membro e **"Trazer para o ministério"** (a partir de "Quem quer ajudar"). Permissão: `ministerio.gerenciar_membros` (a organização, ou o líder DESTE ministério). Corpo: `{ "vinculoId": "…" }`.

Resposta: `{ "vinculoId": "…", "funcao": "membro", "jaParticipava": false }`. Se a pessoa já estava (como membro ou líder), responde 200 com `jaParticipava: true` e a função atual, sem mudar nada. A pessoa recebe a notificação "Você agora faz parte do ministério X." (seção 6). Erros: 403 (líder de outro ministério, membro comum), 404 (ministério ou pessoa de fora, ou que saiu), 409 `ministerio_arquivado`.

### 4.6 `DELETE /c/:comunidadeId/ministerios/:ministerioId/membros/:vinculoId`

Tirar do ministério. Permissão: `ministerio.gerenciar_membros`; se a pessoa é **líder**, exige `ministerio.nomear_lider` (o líder tira só membros; 403). Resposta: `{ "ok": true }`. 404 se a pessoa não está no ministério.

### 4.7 `PUT /c/:comunidadeId/ministerios/:ministerioId/lideres/:vinculoId`

Nomear líder. Permissão: `ministerio.nomear_lider`. Sem corpo. Quem era membro vira líder; quem não estava entra como líder. Repetir não muda nada. Resposta: `{ "vinculoId": "…", "funcao": "lider" }`. A pessoa recebe "Você agora é líder do ministério X.". Erros: 403, 404, 409 `ministerio_arquivado`.

### 4.8 `DELETE /c/:comunidadeId/ministerios/:ministerioId/lideres/:vinculoId`

Tirar a liderança: a pessoa continua no ministério como membro. Permissão: `ministerio.nomear_lider`. Resposta: `{ "vinculoId": "…", "funcao": "membro" }`. 404 se ela não era líder.

## 5. Campos novos em rotas existentes

### 5.1 Conta e comunidade

- `GET /api/v1/eu`: cada item de `comunidades` ganha `ministerios: [{ "id", "nome", "funcao": "lider" | "membro" }]` (só ativos).
- `GET /c/:comunidadeId`: ganha `meusMinisterios: [{ "id", "nome", "funcao" }]` e `ministeriosQueLidero: ["id", …]` (este é o `ministeriosQueLidera` do `Ator`).
- `GET /c/:comunidadeId/membros`: cada pessoa ganha `ministerios: [{ "id", "nome", "funcao" }]` (só ativos). Na tela de convocar, ordene primeiro quem tem o `ministerio.id` do encontro.

### 5.2 Encontros

- `GET /c/:comunidadeId/eventos`: cada encontro ganha `ministerio: { "id", "nome", "arquivado" } | null` (null é Geral). Filtro novo `?ministerio=<id>` (só os daquele ministério) ou `?ministerio=geral` (só os sem ministério); valor que não é id nem `geral` dá 400. Ministério de outra comunidade simplesmente não traz nada.
- `GET /c/:comunidadeId/eventos/:eventoId`: ganha `ministerio` (como acima) e `possoOrganizar: boolean` (organização, ou líder do ministério deste encontro; use para mostrar Editar, Publicar, Convocar, Roteiro, Repertório, Tarefas, Notas). `notas` (notas internas) agora vem também para o líder do ministério do encontro.
- `GET /c/:comunidadeId/inicio`: cada item de `proximosEventos` ganha `ministerio: { "id", "nome" } | null`.
- `POST /c/:comunidadeId/eventos` e `POST /c/:comunidadeId/eventos/em-lote`: aceitam `ministerioId: string | null`. Sem o campo: a organização cria Geral; quem só lidera **um** ministério cria já nele; quem lidera mais de um recebe 400 `escolha_o_ministerio`. O líder não cria Geral (`null`) nem em ministério que não lidera (403). Ministério de outra comunidade: 404. Arquivado: 409.
- `PATCH /c/:comunidadeId/eventos/:eventoId`: aceita `ministerioId: string | null` (trocar o ministério). O líder só troca entre ministérios que lidera e nunca para Geral (403); a organização troca para qualquer um ou para Geral.
- `POST .../eventos/:eventoId/duplicar` e `POST .../eventos/:eventoId/copiar` ("Igual ao último"): a cópia nasce no mesmo ministério do original; o líder só copia encontros do ministério dele.
- `GET .../eventos/anteriores-para-copiar`: para o líder (que não organiza), só encontros dos ministérios dele. Cada opção ganha `ministerio: { "id", "nome" } | null`.
- `GET .../eventos/:eventoId/sugestoes-de-convocacao`: ganha `ministerio: { "id", "nome" } | null`, `doMinisterio: ["vinculoId", …]` (todos do ministério do encontro, ativos, mesmo quem nunca serviu; para a folha mostrar primeiro) e, em cada sugestão, `doMinisterio: boolean`.
- `GET .../eventos/:eventoId/repertorio/pacote`: o líder do ministério do encontro recebe o pacote como a organização.
- As demais rotas do encontro (status, excluir, etapas, atribuições e lote, tarefas, materiais, checklist, notas, anexos, repertório, avisar a banda, lembrar quem não respondeu, ao vivo, fila offline de tarefa, checklist e ao vivo) não mudaram de formato: só passam a aceitar o líder do ministério do encontro e a recusar (403) o líder de outro ministério e o líder no Geral.

### 5.3 "Quem quer ajudar"

- `GET /c/:comunidadeId/interesses`: o líder (que não organiza) agora recebe 200 com **só** as pessoas que marcaram área ligada a um ministério que ele lidera, e em `areas` e `areasNovas` **só** essas áreas. A organização continua vendo tudo. Cada pessoa ganha `ministerios: [{ "id", "nome", "jaParticipa": boolean }]`: os ministérios ativos ligados às áreas dela (para o líder, só os que ele lidera). Use para o botão "Trazer para o ministério" (rota 4.5) e para esconder o botão quando `jaParticipa`.
- `PUT /c/:comunidadeId/interesses/:vinculoId/acompanhamento` e `POST /c/:comunidadeId/interesses/limpar`: o líder pode, só para quem ele vê; pessoa fora das áreas dele dá 404 (como quem não marcou nada).

## 6. Notificações

- Tipo novo de preferência: `ministerios` ("Ministérios"), em `GET/PUT /c/:comunidadeId/notificacoes/preferencias` (a lista `tipos` já o traz). Desligado, a pessoa não recebe os avisos abaixo.
- "Você agora faz parte do ministério X." (título "Ministérios") quando alguém a acrescenta; "Você agora é líder do ministério X." quando é nomeada líder. Quem se acrescenta a si mesmo não recebe.
- Na caixa (`GET /api/v1/eu/notificacoes/caixa`), esses itens têm `tipo: "ministerios"` e `destino: { "tela": "ministerio", "comunidadeId", "ministerioId" }`, ou `destino: null` se o ministério foi arquivado ou a pessoa deixou de participar (como líder).
- O aviso "Quem quer ajudar" (tipo `interesses`) agora vai também aos líderes dos ministérios ligados às áreas que a pessoa acrescentou; o destino continua `quem_quer_ajudar`.

## 7. Sincronização (app aberto que se atualiza)

O log (`GET /c/:comunidadeId/sync/mudancas`) passa a trazer as tabelas `ministerios` e `ministerio_participantes` (para todo membro). Rascunho de encontro de ministério e mudanças em "Tenho interesse" ligadas a um ministério chegam também aos líderes dele. Ao ver `ministerio_participantes`, recarregue `GET /c/:id` (a liderança da própria pessoa pode ter mudado).

## 8. Privacidade

- Sair da comunidade, ser removido ou desativado apaga as participações; excluir a comunidade apaga os ministérios.
- `GET /api/v1/eu/exportar` ganha `ministerios: [{ "comunidadeId", "ministerio", "funcao", "desde", "arquivado" }]`.
