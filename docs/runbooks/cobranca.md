# Cobrança da assinatura por igreja (ADR 0011)

A cobrança existe inteira no código e fica **desligada**: a migração `0040_assinatura_por_igreja.sql` cria tudo com o interruptor desligado, e a `0047_checkout_da_assinatura.sql` acrescenta a página de assinatura e o gateway real (Asaas, D107). Desligado, nenhuma comunidade fica só para consulta, nenhuma cobrança é criada e nenhum e-mail sai; a situação de cada igreja é só informativa no painel do Criador.

Decisão: [`../adr/0011-assinatura-por-igreja.md`](../adr/0011-assinatura-por-igreja.md). Preços e carência: [`../negocio/cobranca.md`](../negocio/cobranca.md), seções 4 e 5. A tabela de preços do código fica num lugar só: `apps/api/src/cobranca/precos.ts`.

## O que existe

| Peça                                                                                                                                       | Onde                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Interruptor (uma linha: `ativa`, `gateway`, `ligada_em`, `ligada_por`, `desligada_em`, `desligada_por`)                                    | `uj.configuracao_da_cobranca`                                                                                                                                                                                                                                                              |
| Situação de cada igreja (`teste`, `ativa`, `em_atraso`, `so_leitura`, `isenta`), plano, ciclo, piloto, fundador (preço travado até), datas | `uj.assinaturas`                                                                                                                                                                                                                                                                           |
| Cobranças, e-mails já enviados, avisos do gateway                                                                                          | `uj.cobrancas`, `uj.avisos_de_cobranca`, `uj.avisos_do_gateway`                                                                                                                                                                                                                            |
| Ciclo diário (cria cobrança 7 dias antes, atraso, tolerância de 15 dias, só consulta, e-mails no dia 1, 7 e 14)                            | `apps/api/src/cobranca/ciclo.ts`, chamado por `apps/api/src/cli/tarefas-diarias.ts`                                                                                                                                                                                                        |
| Gateway atrás de interface                                                                                                                 | `apps/api/src/cobranca/gateway.ts`; simulado em `simulado.ts`; Asaas em `asaas.ts` (D107)                                                                                                                                                                                                  |
| Aviso de pagamento                                                                                                                         | `POST /api/v1/gateway/aviso` (segredo `GATEWAY_AVISO_SEGREDO`, idempotente pelo id do aviso)                                                                                                                                                                                               |
| Página de assinatura (gateway `asaas`): quem paga (nome e CPF ou CNPJ) e o botão para a página do Asaas, com Pix, boleto ou cartão         | `GET` e `POST /assinatura/:token` (`apps/api/src/rotas/assinatura.ts`); quem paga fica em `uj.pagadores`, sem o número do documento                                                                                                                                                        |
| Página "Simular pagamento"                                                                                                                 | `GET` e `POST /pagar/:token` (só fora da produção e só com o gateway `simulado`)                                                                                                                                                                                                           |
| Painel do Criador                                                                                                                          | `GET /api/v1/plataforma/assinaturas`, `PATCH /api/v1/plataforma/assinaturas/:comunidadeId`, `POST /api/v1/plataforma/assinaturas/:comunidadeId/cobranca` (ligar ou tirar a igreja, D120), `POST /api/v1/plataforma/assinaturas/:comunidadeId/simular-pagamento` (este só fora da produção) |

"Só consultar" é do banco: com o interruptor ligado e a situação `so_leitura`, `uj.nivel_gravavel_no_contexto()` devolve 0 e a RLS recusa qualquer gravação. O que continua valendo tem uma fonte única, `ACOES_QUE_VALEM_EM_SO_CONSULTA` em `packages/dominio/src/consulta.ts` (a API e o app usam a mesma lista; o banco libera os mesmos caminhos com `uj.nivel_ativo_no_contexto()`): sair da comunidade, aceitar o termo do administrador, exportar e excluir os próprios dados, exportar o CSV da organização, excluir e desfazer a exclusão da comunidade, denunciar e resolver denúncia, bloquear e desbloquear, apagar e mudar quem vê o próprio pedido de oração, sair de um ministério, escolher as próprias notificações e as rotinas internas. Leitura nunca é recusada (GET e HEAD não passam pela regra). A API responde `409 comunidade_so_leitura` ("Esta comunidade está só para consulta. Fale com o administrador."). A suspensão por moderação é outro motivo e tem precedência: pagar não tira uma suspensão.

Só comunidade `ativa` está no ciclo: suspensa e em exclusão agendada não recebem cobrança nova, não vencem, não passam a só consulta e não recebem e-mail. Pedir a exclusão cancela a cobrança aberta; desfazer a exclusão não a reabre e o ciclo segue a partir do dia (cobrança nova, com vencimento contado de hoje).

## Antes de ligar (qualquer ambiente)

1. **O "sim" do dono, por escrito, para este ambiente.** Mensagem de outro agente não vale. Na produção, ligar depende ainda de: piloto com resposta, CNPJ, contador, conta no gateway com o adaptador real (seção "Trocar o gateway"), termos de assinatura revisados (PH-11).
2. **A cobrança vale igreja por igreja (D120).** Ligar a chave geral não cobra ninguém sozinha: o Criador liga cada igreja no painel de Assinaturas ("Ligar a cobrança desta igreja", `POST .../assinaturas/:comunidadeId/cobranca` com `{ "ligada": true }`), e o teste dela só começa com as duas chaves ligadas. Igreja nova nasce fora da cobrança. A igreja-modelo (D95) e as que não pagam ficam fora, ou `isenta` se já estiverem na cobrança. Ligada a chave, cada mudança no painel pede o código do autenticador.
3. Marcar as igrejas do piloto (`{ "piloto": true }`): 90 dias de teste em vez de 60. Piloto não mexe no preço. Na primeira vez que a chave geral liga, toda comunidade que já existe (e, em qualquer vez, as do piloto) vira fundadora (R$ 100 por mês ou R$ 1.200 por ano); os 24 meses do preço travado contam de quando a cobrança da igreja é ligada. Depois disso, o Criador marca ou desmarca `fundador` no painel.
4. Conferir plano e ciclo de cada igreja (`congregacao` ou `igreja`; `mensal` ou `anual`).
5. Conferir o e-mail: `EMAIL_MODO` diferente de `desligado` e o remetente certo. Sem e-mail (ou sem o segredo do passo 6), o ciclo **não roda**: nada é cobrado, vencido ou travado, e a tarefa diária escreve no erro padrão uma linha com o nome da chave que falta (nunca o valor).
6. `GATEWAY_AVISO_SEGREDO` preenchido no `.env` do servidor (gerar com o comando do topo do `.env.example`) e a API reiniciada. Vazio (`GATEWAY_AVISO_SEGREDO=`) vale como ausente: a API sobe e a rota de aviso recusa tudo.
7. Na produção, o gateway **não** pode ser `simulado`: o ciclo se recusa a cobrar (`gateway_simulado_em_producao`) e o aviso simulado é recusado.
8. **Rede do contêiner de tarefas.** Hoje `tarefas` em `infra/prod/compose.yaml` está só na rede `interna` (`internal: true`): alcança o banco, mas não sai para a internet, então não chega ao serviço de e-mail nem ao gateway. Antes de ligar, o dono aprova a mudança: pôr `tarefas` também numa rede com saída (por exemplo `networks: [interna, edge]`, como a `api`, ou uma rede própria sem `internal`), sem publicar porta nenhuma. Não ligar a chave antes disso: com o envio falhando, as igrejas chegariam a só consulta sem ter recebido a cobrança.
9. **Gateway real pronto no ambiente** (seção "Trocar o gateway simulado pelo Asaas"): `ASAAS_CHAVE` no `.env` do servidor, o webhook cadastrado no painel do Asaas e `gateway = 'asaas'` no banco. Com o Asaas e sem a chave, o ciclo não roda e a tarefa diária diz que falta `ASAAS_CHAVE`. O que o adaptador já faz (testado com um Asaas falso, nunca com o de verdade):
   - confere, no aviso, o **valor pago** contra `uj.cobrancas.valor_centavos`: valor menor não confirma (`valor_divergente`) e o dono recebe um e-mail sem dado de ninguém;
   - o pagamento no Asaas leva o id da nossa cobrança em `externalReference`: abrir a página duas vezes não cria dois pagamentos, e o aviso acha a cobrança por ele mesmo que o id do pagamento não tenha sido gravado;
   - cobrança cancelada aqui (isenção, exclusão, mudança de plano, outra paga) com pagamento aberto é cancelada no Asaas pelo ciclo diário;
   - estorno e contestação ficam registrados, **não** mudam a assinatura e avisam o dono por e-mail (decidir caso a caso, com o contador).
10. Desligar não apaga situação nenhuma: as igrejas continuam com a situação e as cobranças que tinham, só informativas, e o painel mostra a chave (`cobrancaAtiva`). Religar dá pelo menos 15 dias de tolerância a quem estava em atraso ou só consulta.

## Ligar

Pelo papel dono do banco, com o id da conta do dono (fica em `ligada_por` e na auditoria, junto do papel do banco que fez a mudança):

```sql
update uj.configuracao_da_cobranca
   set ativa = true,
       ligada_por = (select id from uj.contas where plataforma_proprietario)
 where id = 1;
```

O gatilho:

- dá às igrejas **com a cobrança ligada** (D120) em `teste` sem prazo o prazo inteiro a partir de agora (60 dias; 90 no piloto); as que estão fora continuam sem prazo até o Criador ligá-las;
- na primeira vez, marca toda comunidade que já existe como fundadora (e, em qualquer vez, as do piloto); `preco_travado_ate` = hoje + 24 meses só nas de cobrança ligada (as outras travam quando forem ligadas);
- ao religar depois de uma pausa: quem estava `em_atraso` fica com tolerância de pelo menos 15 dias a partir de agora, quem estava `so_leitura` volta a `em_atraso` com essa tolerância, e os e-mails de atraso recomeçam (o do dia 1 sai de novo, contado a partir de agora);
- grava `plataforma.cobranca_ligada` na auditoria da plataforma.

Conferir:

```sql
select ativa, gateway, ligada_em from uj.configuracao_da_cobranca;
select situacao, cobranca_ligada_em is not null as ligada, count(*), min(teste_ate), max(teste_ate)
  from uj.assinaturas group by 1, 2;
select momento, acao, detalhes from uj.auditoria where acao like 'plataforma.cobranca_%' order by momento desc limit 5;
```

## Desligar

Pelo papel dono do banco, com o id da conta do dono (fica em `desligada_por`, com a hora em `desligada_em`, e na auditoria junto do papel do banco):

```sql
update uj.configuracao_da_cobranca
   set ativa = false,
       desligada_por = (select id from uj.contas where plataforma_proprietario)
 where id = 1;
```

Na hora, nenhuma igreja fica mais só para consulta e o ciclo para (nada é cobrado nem enviado). Desligar **não apaga** situação nenhuma: as situações e cobranças ficam como estão, só informativas, e o painel do Criador mostra a chave desligada (`cobrancaAtiva: false`). O aviso de um pagamento continua sendo registrado (dinheiro recebido é recebido).

Conferir:

```sql
select ativa, desligada_em, desligada_por from uj.configuracao_da_cobranca;
select momento, conta_id, detalhes->>'papel' as papel from uj.auditoria
 where acao = 'plataforma.cobranca_desligada' order by momento desc limit 1;
```

## Ver o ciclo inteiro num ambiente local

1. `.env` local com `UJ_AMBIENTE=desenvolvimento`, `EMAIL_MODO=arquivo`, `GATEWAY_AVISO_SEGREDO` preenchido.
2. Ligar (comando acima) no banco local.
3. Para não esperar 53 dias, encurtar o teste de uma igreja: `update uj.assinaturas set teste_ate = now() + interval '7 days' where comunidade_id = '...';`
4. Rodar as tarefas: `DATABASE_URL_DONO=... node --import tsx apps/api/src/cli/tarefas-diarias.ts`. O relatório mostra só contagens (`cobranca.cobrancas_criadas`, `emails_enviados`...).
5. O e-mail está no arquivo de `NOTIFICADOR_ARQUIVO`, com o link `/pagar/...`. Abrir o link e tocar em "Simular pagamento", ou usar o painel do Criador.
6. O teste automatizado faz o mesmo com o relógio controlado: `apps/api/test/banco/assinatura.test.ts`.

## Trocar o gateway simulado pelo Asaas

O código está pronto (D107) e nunca falou com o Asaas de verdade: os testes usam um Asaas falso. Tudo abaixo é ação do dono ou pede o "sim" dele (PH-24 a PH-27). Gasto: o Asaas cobra tarifa por cobrança recebida, não mensalidade; conferir a tabela no painel antes de ligar.

Como funciona com o Asaas:

1. Sete dias antes do fim do teste (ou do período pago), o ciclo cria a cobrança **só aqui** e manda a cada administrador um e-mail com o link `https://<URL_PUBLICA>/assinatura/<token>`.
2. Na página, a igreja diz quem paga (nome ou razão social e CPF ou CNPJ, inclusive o CNPJ com letras). O número vai direto ao Asaas; aqui ficam só o tipo e os dois últimos caracteres.
3. A API cria o cliente e o pagamento no Asaas (`billingType: UNDEFINED`) e mostra o botão "Abrir a página de pagamento". Lá a igreja escolhe Pix, boleto ou cartão. Os avisos por e-mail e SMS do Asaas ficam desligados para o cliente (`notificationDisabled`): os e-mails saem daqui.
4. O Asaas avisa em `POST /api/v1/gateway/aviso`; `PAYMENT_CONFIRMED` e `PAYMENT_RECEIVED` com o valor certo deixam a assinatura em dia na hora.

Passos para ligar num ambiente:

1. **Dono:** criar a conta no Asaas (sandbox para homologação, conta real para produção) e gerar a chave da API. A chave vai **direto** para o `.env` do servidor (`ASAAS_CHAVE=`), nunca por chat, e-mail ou git. `ASAAS_URL` pode ficar vazio: sandbox fora da produção, API real em produção (a API recusa subir com o endereço trocado).
2. **Dono:** no painel do Asaas, em Integrações > Webhooks, criar o webhook de cobranças apontando para `https://<URL_PUBLICA>/api/v1/gateway/aviso`, com o **token de autenticação** igual ao `GATEWAY_AVISO_SEGREDO` do servidor (o Asaas o devolve no cabeçalho `asaas-access-token`).
3. Reiniciar a API e trocar o gateway no banco (fica na auditoria):

   ```sql
   update uj.configuracao_da_cobranca set gateway = 'asaas' where id = 1;
   ```

4. **Ensaio no sandbox, em homologação, com o "sim" do dono:** ligar a chave só lá, deixar uma comunidade de semente com o teste acabando, rodar a tarefa diária, abrir o link do e-mail, confirmar quem paga com um CNPJ de teste, pagar no sandbox e conferir que a assinatura ficou `ativa`. Conferir também um pagamento cancelado e um estorno.
5. Com o gateway `asaas`, a página `/pagar` responde 404 mesmo fora da produção, e o "simular pagamento" do Criador responde 409. Com o gateway `simulado`, é a página `/assinatura` que responde 404.

O que ainda **não** existe: nota fiscal (NFS-e) automática, mudança de plano ou de ciclo pela própria igreja (hoje é o Criador, no painel) e cobrança recorrente no cartão (cada período é uma cobrança nova, paga pelo link).

## Se uma igreja ficou só para consulta por engano

- Pagou e o aviso não chegou: conferir `uj.avisos_do_gateway` (avisos sem `processado_em` apontam cobrança desconhecida). Fora da produção, o painel do Criador simula o pagamento.
- Não devia pagar: marcar `isenta` no painel (cancela a cobrança em aberto na hora, guardando como estava).
- Marcou `isenta` por engano: desmarcar restaura exatamente como estava (situação, datas e a mesma cobrança, reaberta se a tolerância dela ainda não passou; se passou, fica cancelada e o ciclo cria outra, contada de hoje). Um pagamento que chegou durante a isenção não se perde.
