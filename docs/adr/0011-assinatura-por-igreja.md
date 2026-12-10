# ADR 0011: Assinatura por igreja, fora do app, com interruptor desligado

- **Estado:** aceita (interruptor desligado; ligar exige o "sim" do dono). Em 10/12/2026 o gateway real (Asaas) e a página de assinatura foram implementados (D107), ainda sem ensaio no sandbox
- **Data:** 30/11/2026
- **Decisões relacionadas:** D90 (piso de R$ 100), D95 (igreja-modelo sem cobrança) e D96 em [`../DECISOES.md`](../DECISOES.md); estudo em [`../negocio/cobranca.md`](../negocio/cobranca.md); ADR 0002 (isolamento) e ADR 0006 (papéis)

## Contexto

O dono, em 30/11/2026: "faz um protótipo desse modelo mas não sobe, preciso testar o piloto". O modelo é o do estudo de cobrança: assinatura por igreja (uma comunidade com todos os ministérios), sem limite de membros, paga fora do app por link enviado ao admin, com nota no nome da igreja; quem não paga passa a só consultar e nunca perde dados.

Restrições que não mudam:

- **Lojas:** nada se vende dentro do app. Na Apple vale a 3.1.3(c) (serviço contratado pela organização), sem botão, preço ou link de pagamento no app; no Google, app só de consumo. Fora do app (e-mail, site) pode falar de preço à vontade.
- **Gasto:** teto recorrente R$ 0 (D4). Abrir CNPJ, contratar contador e criar a conta no gateway são do dono, depois do piloto.
- **Não subir:** o protótipo não pode mudar nada para as igrejas enquanto o dono não decidir.

## Decisão

- **Interruptor no banco, desligado.** `uj.configuracao_da_cobranca` (uma linha) com `ativa boolean default false`. Desligado: nenhuma comunidade fica só para consulta, nenhuma cobrança é criada e nenhum e-mail sai; a situação de cada igreja é só informativa (desligar não apaga nada). Ligar e desligar são um `update` feito pelo dono (ou por mim com o "sim" dele), registrado em auditoria com a conta informada e o papel do banco. Religar depois de uma pausa dá pelo menos 15 dias de tolerância a quem estava em atraso ou só consulta, e os avisos de atraso recomeçam.
- **Situação por comunidade** em `uj.assinaturas` (uma por comunidade): `teste`, `ativa`, `em_atraso`, `so_leitura`, `isenta`; plano `congregacao` ou `igreja`; ciclo `mensal` ou `anual`; datas `teste_ate`, `pago_ate` e `tolerancia_ate`. Comunidade nova nasce em `teste` por 60 dias (90 no piloto, marcado pelo Criador: piloto é só o teste mais longo). A igreja-modelo (D95) é `isenta`, sem prazo; tirar a isenção restaura exatamente como estava (situação, datas e a cobrança, reaberta se a tolerância dela não passou).
- **Fundador** é separado do piloto: ao ligar o interruptor pela primeira vez, toda comunidade que já existe (e, em qualquer vez, as do piloto) vira fundadora, com R$ 100 por mês ou R$ 1.200 por ano travados por 24 meses (`preco_travado_ate`). O Criador vê e muda no painel.
- **Só comunidade `ativa` está no ciclo:** suspensa (moderação) e em exclusão agendada não recebem cobrança nova, não vencem, não passam a só consulta e não recebem e-mail. Pedir a exclusão cancela a cobrança aberta; desfazer não a reabre (o ciclo segue a partir do dia).
- **Cobranças** em `uj.cobrancas` (valor em centavos, vencimento, situação `pendente`, `paga`, `vencida`, `cancelada`, identificador e link do gateway) e **avisos do gateway** em `uj.avisos_do_gateway`, com o identificador externo único: o mesmo aviso recebido duas vezes não paga duas vezes.
- **Gateway atrás de uma interface** (`GatewayDePagamento`: criar cobrança, conferir assinatura do aviso). O protótipo usa o **gateway simulado**: o link leva a uma página local "Simular pagamento", disponível só fora da produção. O adaptador do Asaas fica descrito, não implementado, até existir a conta.
- **Ciclo pela tarefa diária** (a mesma que já roda as rotinas): perto do fim do teste ou do período pago, cria a cobrança e manda o e-mail ao admin; vencida, passa a `em_atraso` com avisos; terminada a tolerância de 15 dias, `so_leitura`; o aviso de pagamento volta a `ativa` na hora. Tudo só com o interruptor ligado.
- **Só consultar de verdade, no banco.** Com o interruptor ligado e a situação `so_leitura`, `uj.nivel_gravavel_no_contexto()` devolve 0, como já acontece com a comunidade suspensa: a RLS recusa qualquer gravação, venha do app, da API ou de outro caminho. É um motivo separado da suspensão por moderação (`comunidades.estado = 'suspensa'`): pagar não tira uma suspensão, e a API responde com um código próprio (`comunidade_so_leitura`) e uma frase própria. Exceções que continuam valendo em `so_leitura` (os direitos da pessoa não dependem de pagamento), numa fonte única em `@uj/dominio` (`ACOES_QUE_VALEM_EM_SO_CONSULTA`, `valeEmSoConsulta`), usada pela API e pelo app: sair da comunidade, aceitar o termo do admin, exportar e excluir os próprios dados, excluir e desfazer a exclusão da comunidade, denunciar e resolver denúncia, bloquear e desbloquear, apagar e mudar quem vê o próprio pedido de oração, sair de um ministério e escolher as próprias notificações. Leitura nunca é recusada (a API não recusa GET nem HEAD por só consulta). O banco libera os mesmos caminhos com `uj.nivel_ativo_no_contexto()`.
- **No app, nada de dinheiro.** O membro vê "Esta comunidade está só para consulta. Fale com o administrador."; o admin vê "A assinatura da comunidade precisa de atenção. Veja o e-mail enviado ao administrador." Nenhum preço, plano, botão ou link de pagamento. Os botões de gravar somem ou travam com o motivo.
- **Painel do Criador:** ver a chave (`cobrancaAtiva`) e a situação de cada igreja (inclusive as em exclusão agendada), sem nenhum valor em dinheiro; marcar `isenta`, piloto (90 dias) e fundador; escolher plano e ciclo; e (só com o gateway simulado, fora da produção, com cobrança aberta) simular pagamento. Com o interruptor ligado, mudar e simular pedem a prova do autenticador (`segundo_fator_necessario`); desligado, basta a conta proprietária (ADR 0007). Mudar plano, ciclo, piloto ou fundador com cobrança ainda a vencer cancela a aberta, e o ciclo cria outra com o valor certo.

## Consequências

- O dono testa o piloto com tudo desligado; para ver o ciclo, liga o interruptor num ambiente local com o gateway simulado.
- Ligar na produção depende de: piloto com resposta, CNPJ, contador, conta no gateway com o adaptador real, termos de assinatura revisados (PH-11) e o "sim" do dono.
- Custo: tabelas novas com RLS (o admin lê a própria assinatura; só funções do banco gravam), a mudança em `nivel_gravavel_no_contexto`, uma rota pública de aviso do gateway com segredo e idempotência, e testes de isolamento e de "só consultar" em todas as rotas de escrita.
- Riscos: a Apple entender que não é serviço para organização (plano B no estudo, seção 3); uma igreja ficar só para consulta por engano (por isso a tolerância, os avisos e a volta imediata ao pagar).
