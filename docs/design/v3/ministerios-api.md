# Ministérios: contrato da API para o app (ADR 0010, D89)

Atualizado em 29/11/2026, com as migrações `apps/api/migracoes/0034_ministerios.sql` a `0037_pontas_dos_ministerios.sql` e as rotas de `apps/api/src/rotas/ministerios.ts`. As mudanças da 0037 (pontas dos ministérios e revisão de segurança) vêm marcadas com "0037". A etapa do app depende só deste documento. Toda rota vive em `/api/v1/c/:comunidadeId/...`, exige sessão (`Authorization: Bearer`) e vínculo ativo na comunidade do caminho; de outra comunidade, a resposta é sempre **404**.

## 1. O modelo em uma tela

- A comunidade continua sendo a igreja. Dentro dela há **ministérios** (Música, Recepção, Desbravadores), cada um com **líderes** e **membros**, e ligado a zero ou mais áreas do "Tenho interesse" (`packages/dominio/src/interesses.ts`).
- "Líder do ministério" **não é papel**. Os papéis continuam admin, organizador e membro. O líder ganha poderes **só nos encontros do ministério dele**; encontro sem ministério é **Geral (toda a igreja)** e continua só de admin e organizador.
- Todo membro vê a agenda inteira, menos os encontros marcados como "só o ministério" (`soMinisterio`, [ADR 0014](../../adr/0014-quem-ve-o-encontro.md)), que só as pessoas do ministério, quem foi convocado e a organização veem (os rascunhos de um ministério aparecem também para os líderes dele). O ministério aparece como etiqueta no encontro e como filtro na Agenda.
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
| `ministerio.sair` (0037: sair do ministério por conta própria, inclusive o líder)       | membro ou acima, só o próprio                                                       |
| `inscricao.ler_lista`, `presenca.ler`, `presenca.registrar` (0037: lista e check-in)    | organizador ou acima; L                                                             |
| `conteudo.cadastrar` (0037: música nova na biblioteca, sem editar nem apagar)           | organizador ou acima; quem lidera algum ministério                                  |
| `modelo.ler` (0037: usar os modelos da comunidade)                                      | organizador ou acima; quem lidera algum ministério                                  |

Continua **só da organização**, mesmo para o líder: limpar os próximos encontros, criar e apagar modelos (`modelo.gerenciar`), locais, cancelar a inscrição de outra pessoa (`inscricao.cancelar`), editar e apagar música e o resto da biblioteca (`conteudo.gerenciar`), avisos, relatórios. Ninguém se nomeia líder, nem a organização a si mesma (403; o banco recusa o mesmo).

No app, as ações "em algum ministério" (fora de um encontro) usam `usePodeEmAlgumMinisterio()` de `apps/app/src/funcionalidades/comunidade/permissoes.ts`: por exemplo `podeEmAlgum('conteudo', 'cadastrar')` para "Cadastrar música" e `podeEmAlgum('modelo', 'ler')` para a lista de modelos. Dentro de um encontro, `usePode(encontro)` (ou `possoOrganizar`).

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

`pessoas` conta líderes e membros com vínculo ativo (quem está desativado não conta, 0037). `minhaFuncao`: `"lider"`, `"membro"` ou `null`.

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
  "encontrosFuturos": 3,
  "minhaFuncao": "lider",
  "possoGerenciar": false,
  "possoNomearLider": false,
  "possoGerenciarMembros": true,
  "possoCriarEncontro": true
}
```

`proximosEncontros`: até 10 que ainda não terminaram, sem os cancelados (rascunho só para quem o vê). `encontrosFuturos` (0037): quantos encontros do ministério ainda vão começar (rascunho, publicado ou adiado); use na confirmação de arquivar ("Este ministério tem 3 encontros marcados. Passar para o Geral?"). Líderes e membros: só quem tem vínculo ativo (desativado não aparece). Foto da pessoa: `GET /c/:id/pessoas/:vinculoId/foto`, como na lista de membros.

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

0037: com `arquivado: true`, o corpo aceita `futurosParaOGeral: boolean` (padrão `false`). Com `true`, na mesma transação, os encontros futuros do ministério (rascunho, publicado ou adiado, início no futuro) e as repetições ativas dele passam para o Geral, e a resposta traz `encontrosParaOGeral: number` e `seriesParaOGeral: number`. Com `false`, ficam no ministério arquivado (a etiqueta continua; só a organização mexe neles). `futurosParaOGeral` sozinho, sem outro campo, dá 400.

### 4.5 `POST /c/:comunidadeId/ministerios/:ministerioId/membros`

Acrescentar membro e **"Trazer para o ministério"** (a partir de "Quem quer ajudar"). Permissão: `ministerio.gerenciar_membros` (a organização, ou o líder DESTE ministério). Corpo: `{ "vinculoId": "…" }`.

Resposta: `{ "vinculoId": "…", "funcao": "membro", "jaParticipava": false }`. Se a pessoa já estava (como membro ou líder), responde 200 com `jaParticipava: true` e a função atual, sem mudar nada. A pessoa recebe a notificação "Você agora faz parte do ministério X." (seção 6). Erros: 403 (líder de outro ministério, membro comum), 404 (ministério ou pessoa de fora, ou que saiu), 409 `ministerio_arquivado`.

### 4.6 `DELETE /c/:comunidadeId/ministerios/:ministerioId/membros/:vinculoId`

Tirar do ministério. Permissão: `ministerio.gerenciar_membros`; se a pessoa é **líder**, exige `ministerio.nomear_lider` (o líder tira só membros; 403). Resposta: `{ "ok": true }`. 404 se a pessoa não está no ministério.

0037, **sair do ministério**: a própria pessoa (membro ou líder) usa esta mesma rota com o **próprio** `vinculoId` (permissão `ministerio.sair`; vale também em ministério arquivado). Se era o último líder ativo, a organização recebe "O ministério X ficou sem líder." (preferência "Ministérios"). Quem é tirado por outra pessoa recebe "Você não faz mais parte do ministério X." (seção 6). O líder pode tirar do ministério dele um membro que é organizador ou admin: participar de ministério não é papel, e a pessoa continua organizando a comunidade.

### 4.7 `PUT /c/:comunidadeId/ministerios/:ministerioId/lideres/:vinculoId`

Nomear líder. Permissão: `ministerio.nomear_lider`. Sem corpo. Quem era membro vira líder; quem não estava entra como líder. Repetir não muda nada. Resposta: `{ "vinculoId": "…", "funcao": "lider" }`. A pessoa recebe "Você agora é líder do ministério X.". Erros: 403 (inclusive quando o `vinculoId` é o da própria pessoa: ninguém se nomeia líder, 0037), 404, 409 `ministerio_arquivado`.

### 4.8 `DELETE /c/:comunidadeId/ministerios/:ministerioId/lideres/:vinculoId`

Tirar a liderança: a pessoa continua no ministério como membro. Permissão: `ministerio.nomear_lider`. Resposta: `{ "vinculoId": "…", "funcao": "membro" }`. 404 se ela não era líder. A pessoa recebe "Você não é mais líder do ministério X." (0037).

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
- `POST .../eventos/:eventoId/duplicar` e `POST .../eventos/:eventoId/copiar` ("Igual ao último"): a cópia nasce no mesmo ministério do original; o líder só copia encontros do ministério dele. 0037: se o ministério do original está **arquivado** (só a organização chega aqui com ele), a cópia nasce no **Geral** e a resposta ganha `ministerioArquivado: { "nome": "Coral" }`; mostre "O ministério Coral foi arquivado; a cópia ficou no Geral." Sem o campo, a cópia ficou no ministério do original.
- 0037 (S5): ministério de outra comunidade no corpo (`ministerioId` de `POST /eventos`, `POST /eventos/em-lote`, `PATCH /eventos/:id`, `POST /series`, `PATCH /series/:id`) dá **404** antes de qualquer 403, como um id trocado no caminho.
- 0037: `GET .../modelos` também para quem lidera algum ministério (`modelo.ler`); criar e apagar modelo continua da organização (403). O líder cria o encontro do ministério dele com `modelo` (id do modelo da comunidade ou chave do app).
- 0037 (M8), inscrições e check-in do encontro do ministério: `GET .../eventos/:eventoId/inscricoes`, `GET .../checkin`, `GET .../presencas`, `POST .../presencas`, `DELETE .../presencas/:presencaId` e a fila offline `presenca.registrar` aceitam o líder do ministério do encontro (403 em outro ministério e no Geral; 404 no rascunho que ele não vê). Para o líder, em `inscricoes`, o `telefone` vem mascarado (como no check-in) e o `email` vem `null`; a organização continua recebendo o contato inteiro. O líder já configurava capacidade, prazo, lista de espera e visibilidade pelo `PATCH /eventos/:id` (`evento.editar`); cancelar a inscrição de outra pessoa continua da organização.
- 0037 (S7): `GET .../eventos/:eventoId/pacote-offline`: `evento` ganha `ministerioId: string | null` e `possoOrganizar: boolean` (a organização, ou o líder do ministério deste encontro); `checkin` (inscritos e membros para o check-in sem internet) vem para quem tem `possoOrganizar`, `null` para os demais.
- 0037 (S2): `GET .../inicio`: no `momento`, rascunho só vira o cartão para quem organiza aquele encontro (a organização ou o líder do ministério dele). `momento.evento` ganha `possoOrganizar: boolean`; quando `true`, `momento.lider` (o cartão de liderança: convocados, quem falta responder, lembrar) e `momento.inscricao.inscritos` vêm preenchidos também para o líder do ministério do encontro.
- `GET .../eventos/anteriores-para-copiar`: para o líder (que não organiza), só encontros dos ministérios dele. Cada opção ganha `ministerio: { "id", "nome" } | null`.
- `GET .../eventos/:eventoId/sugestoes-de-convocacao`: ganha `ministerio: { "id", "nome" } | null`, `doMinisterio: ["vinculoId", …]` (todos do ministério do encontro, ativos, mesmo quem nunca serviu; para a folha mostrar primeiro) e, em cada sugestão, `doMinisterio: boolean`.
- `GET .../eventos/:eventoId/repertorio/pacote`: o líder do ministério do encontro recebe o pacote como a organização.
- As demais rotas do encontro (status, excluir, etapas, atribuições e lote, tarefas, materiais, checklist, notas, anexos, repertório, avisar a banda, lembrar quem não respondeu, ao vivo, fila offline de tarefa, checklist e ao vivo) não mudaram de formato: só passam a aceitar o líder do ministério do encontro e a recusar (403) o líder de outro ministério e o líder no Geral.

### 5.3 "Quem quer ajudar"

- `GET /c/:comunidadeId/interesses`: o líder (que não organiza) agora recebe 200 com **só** as pessoas que marcaram área ligada a um ministério que ele lidera, e em `areas` e `areasNovas` **só** essas áreas. A organização continua vendo tudo. Cada pessoa ganha `ministerios: [{ "id", "nome", "jaParticipa": boolean }]`: os ministérios ativos ligados às áreas dela (para o líder, só os que ele lidera). Use para o botão "Trazer para o ministério" (rota 4.5) e para esconder o botão quando `jaParticipa`.
- `PUT /c/:comunidadeId/interesses/:vinculoId/acompanhamento` e `POST /c/:comunidadeId/interesses/limpar`: o líder pode, só para quem ele vê; pessoa fora das áreas dele dá 404 (como quem não marcou nada).
- 0037 (M4): em `GET /c/:comunidadeId/interesses`, o líder passa a receber o `whatsapp` das pessoas da lista dele (as que marcaram área ligada a um ministério ativo que ele lidera). Só o WhatsApp: e-mail e o resto do contato continuam só da organização. Use para o botão "Falar no WhatsApp".
- 0037 (M6): "Trazer para o ministério" (rota 4.5, ou nomear líder) de quem estava "Novo" ou "Vou falar" numa área ligada ao ministério marca o acompanhamento como "Já conversamos", por quem trouxe. Recarregue a lista depois de trazer.

### 5.4 Biblioteca de músicas (0037, A1)

- `POST /c/:comunidadeId/conteudos/musicas` e `POST .../eventos/:eventoId/repertorio/nova-musica` ("Cadastrar direto"): quem lidera algum ministério também cadastra (permissão `conteudo.cadastrar`; no app, `usePodeEmAlgumMinisterio()` e `podeEmAlgum('conteudo', 'cadastrar')`). No "Cadastrar direto", o encontro precisa ser do ministério que a pessoa lidera (403 no Geral e em outro). Editar (`PATCH`), apagar, os músicos da música, o PDF e os outros tipos de conteúdo continuam da organização (403).

## 6. Notificações

- Tipo novo de preferência: `ministerios` ("Ministérios"), em `GET/PUT /c/:comunidadeId/notificacoes/preferencias` (a lista `tipos` já o traz). Desligado, a pessoa não recebe os avisos abaixo.
- "Você agora faz parte do ministério X." (título "Ministérios") quando alguém a acrescenta; "Você agora é líder do ministério X." quando é nomeada líder. Quem se acrescenta a si mesmo não recebe.
- Na caixa (`GET /api/v1/eu/notificacoes/caixa`), esses itens têm `tipo: "ministerios"` e `destino: { "tela": "ministerio", "comunidadeId", "ministerioId" }`, ou `destino: null` se o ministério foi arquivado ou a pessoa deixou de participar (como líder).
- O aviso "Quem quer ajudar" (tipo `interesses`) agora vai também aos líderes dos ministérios ligados às áreas que a pessoa acrescentou; o destino continua `quem_quer_ajudar`.
- 0037, avisos novos de tipo `ministerios` (respeitam a preferência "Ministérios"; nunca com texto de pedido de oração):
  - "Você não faz mais parte do ministério X." quando outra pessoa a tira do ministério (quem sai sozinho não recebe). `destino: null`.
  - "Você não é mais líder do ministério X." quando a organização tira a liderança. Abre o ministério (`destino.tela = "ministerio"`).
  - "O ministério X ficou sem líder." para a organização, quando o último líder ativo sai por conta própria. Abre o ministério.
  - "Um encontro com pessoas convocadas passou para o ministério X." para os líderes do ministério de destino, quando um encontro que ainda vai acontecer e tem convocados muda de ministério. `destino: { "tela": "evento", "eventoId" }` (ou `null` enquanto for rascunho).
- 0037 (A2): "Convocação recusada" (tipo `escalas`) e "Há um pedido de substituição numa escala sem ninguém para assumir." (tipo `substituicoes`) vão aos **líderes ativos do ministério do encontro**; a organização só recebe quando o encontro é Geral, o ministério está arquivado ou sem líder ativo (ou quando quem recusou é o único líder). Ninguém recebe aviso do próprio ato.

## 7. Sincronização (app aberto que se atualiza)

O log (`GET /c/:comunidadeId/sync/mudancas`) passa a trazer as tabelas `ministerios` e `ministerio_participantes` (para todo membro). Rascunho de encontro de ministério e mudanças em "Tenho interesse" ligadas a um ministério chegam também aos líderes dele. Ao ver `ministerio_participantes`, recarregue `GET /c/:id` (a liderança da própria pessoa pode ter mudado).

0037: chegam também ao líder (que é membro) as mudanças que antes só a organização recebia e que ele agora lê: `notas_internas` dos encontros do ministério dele, `repertorio_itens` de encontro dele em rascunho, `inscricoes` e `presencas` dos encontros dele, `series` (repetições) do ministério dele e `modelos` (para quem lidera algum ministério). Líder de ministério arquivado deixa de receber.

## 8. Privacidade

- Sair da comunidade ou ser removido apaga as participações; excluir a comunidade apaga os ministérios. 0037: **desativar não apaga**. Enquanto o vínculo está desativado, a participação fica guardada e sem efeito (não aparece em listas nem contagens, não dá liderança); reativar devolve participação e liderança.

- `GET /api/v1/eu/exportar` ganha `ministerios: [{ "comunidadeId", "ministerio", "funcao", "desde", "arquivado" }]`.
