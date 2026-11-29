# Revisão completa de pré-lançamento (29/11/2026)

- **Pedido do dono:** "revisão completa pré-lançamento, de funcionalidades, de tudo que é possível explorar bugs e pontas soltas".
- **Como foi feita:** dois revisores em paralelo, só leitura.
  - QA de ponta a ponta na prévia local (Playwright; 390 e 320 de largura; claro e escuro; admin, organizador, membro, admin de outra comunidade e conta nova por convite).
  - Revisão de código (contrato entre app e API, textos e termos, bugs lógicos, isolamento, permissões, dados pessoais).
- **Veredicto:** aprovado com ressalvas. Nada crítico. Isolamento entre comunidades confirmado na tela e na API (404); visibilidade dos pedidos de oração correta; telas de líder bloqueadas para membro.
- **Fora da revisão:** o Início e o "Tenho interesse", feitos no mesmo dia (D85), têm testes próprios; QR com câmera, push, iOS e Android nativos, VoiceOver, TalkBack, 2FA e recuperar senha precisam de aparelho ou e-mail.

## 1. Corrigido no mesmo dia (E39)

Ver o resumo em [`../STATUS.md`](../STATUS.md). Os itens: Desfazer ao sair da conta e na recusa 4xx, Desfazer de 5 s na web, barra de ação solta opaca, pergunta de idade em Criar comunidade, campos novos no `/eu` (idade, senha, Termos aceitos), motivos de proteção a menores na denúncia, ao vivo encerrado no meio, adiantado em horas e dias, "Etapa anterior", Novo aviso bloqueado para membro, segmentos com 48 de toque, nome acessível nos campos de data e hora da web, dia do mês seguinte em "Posso ajudar", caminhos nos textos, plurais e termos técnicos.

## 2. Pendente, por prioridade

### Alto

| #   | Onde                                         | O que acontece                                                                                      | Correção sugerida                                                                                     |
| --- | -------------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| A1  | `app/estado/sessao.tsx` (sair)               | Sair sem rede não desliga o push no servidor: o aparelho segue recebendo avisos da conta que saiu.  | Guardar um "sair pendente" e enviar quando a rede voltar, ou desregistrar o push no aparelho ao sair. |
| A2  | Texto do consentimento da entrada (TC-03 v4) | Diz "na aba Comunidade, em Sair de ..."; o membro não tem "Sair" ali (fica em Perfil, Comunidades). | Corrigir o caminho numa versão nova do texto (TC-03 v5), junto da revisão jurídica (PH-11).           |

### Médio

| #   | Onde                                                    | O que acontece                                                                                                                                          | Correção sugerida                                                              |
| --- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| M1  | "Igual ao último encontro"                              | O rascunho criado ao abrir fica na Agenda de toda a organização se a pessoa sai sem salvar (fechando a aba); conta nos alertas de "já existe encontro". | Rascunho provisório invisível aos outros, ou limpeza no servidor por prazo.    |
| M2  | `api/rotas/sincronizacao.ts:441`                        | Uma comunidade suspensa trava a sincronização sem internet das outras comunidades da pessoa.                                                            | Tratar o erro por comunidade e marcar as operações como recusadas, com motivo. |
| M3  | `app/funcionalidades/inscricoes/MinhaInscricao.tsx`     | Não lê o servidor: ao reabrir o app, quem já se inscreveu vê "Inscrever-me" e não acha o QR.                                                            | Preencher a partir de `GET /inscricoes/eu`.                                    |
| M4  | `app/funcionalidades/convite/TelaConvite.tsx:187`       | "Você já faz parte" por coincidência de nome e cor de comunidade.                                                                                       | Comparar pelo id, ou deixar a API responder `ja_participa`.                    |
| M5  | `api/rotas/comunidades.ts` (`/eu`)                      | Lista comunidades fora do ar; cada tela responde "Não encontramos".                                                                                     | Filtrar pelo estado, sem quebrar o "Desfazer a exclusão".                      |
| M6  | Editar pedido de oração                                 | Num 409, o formulário se refaz e o texto digitado se perde.                                                                                             | Tirar a versão da `key` e oferecer "Recarregar".                               |
| M7  | Sugestões, avisos e etapas                              | Depois de um 409 de versão nada recarrega e cada nova tentativa dá 409.                                                                                 | No conflito, recarregar ou mostrar "Ver a versão atual".                       |
| M8  | `app/funcionalidades/aoVivo/TelaAoVivo.tsx:258`         | "Encerrar" pode mostrar encerrado quando o servidor recusou.                                                                                            | `mutateAsync` e zerar `encerrando` no erro.                                    |
| M9  | `app/funcionalidades/plataforma/TelaNovaComunidade.tsx` | O fuso escolhido se perde quando outra pessoa vai administrar.                                                                                          | Mandar `fuso` no `POST`.                                                       |
| M10 | Largura 320                                             | Em Pedidos de oração o "Mais" sai da tela; "+ Novo encontro" encosta na borda; a aba vira "Comunid...".                                                 | Quebrar a linha ou encurtar os rótulos em tela estreita.                       |
| M11 | Leitor de cifra                                         | A cifra não aparece na primeira tela (controles antes dela); o tom aparece duas vezes.                                                                  | Cifra primeiro e controles numa barra compacta.                                |
| M12 | Ao vivo                                                 | "RESTANTE 19:50" parece hora; três formatos para a mesma informação.                                                                                    | Um número só: "Faltam 19 min".                                                 |
| M13 | Termos da interface                                     | "Quem vai" e "Quem serve"; "papel" e "função" trocados; quatro nomes para notificações; cinco nomes para a liderança.                                   | Um termo por conceito, num glossário curto.                                    |
| M14 | Check-in                                                | Qualquer erro, até sem rede, diz "Confira as letras e os números".                                                                                      | Usar a mensagem do erro.                                                       |

### Baixo

- Duplo toque em "Próxima etapa" mostra "O andamento mudou" duas vezes, culpando outra pessoa.
- Erro de página ao encerrar o ao vivo na web: "The wake lock ... has not activated yet".
- O avatar de iniciais tem cores diferentes na prévia de "Escolher avatar" e na barra de abas.
- Rótulos acessíveis genéricos: "Aceitar" e "Não posso ir" na Agenda sem dizer o encontro; "Segurança." no Perfil do membro.
- Organizador abre a ficha de um membro e lê um aviso sobre administradores sem nenhuma ação.
- Título vazio: "Encontro" no Novo encontro, erro em "Dados do encontro".
- Novo encontro: erros antigos continuam na tela depois de corrigidos, até o próximo envio.
- O botão "Ver quem vai" não faz nada quando já se está na aba Quem vai.
- "Lembrar o 1", "Lembrar os 4", "Mais que os 1 h previstos".
- Gênero fixo em "agora é Organizador", "BEM-VINDO", "Administrador".
- Pedido "Somente eu" mostra "Estou orando".
- Calendário: o nome do mês aparece duas vezes; os dias do mês vizinho têm o mesmo estilo; "hoje" na mesma cor dos pontos.
- Rotas da API sem uso no app (convite e cadastro em duas etapas, duplicar, atribuições, auditoria, notificações da comunidade, membros da Plataforma): apagar ou registrar como reservadas.
- Código morto: `TelaEntrarComConvite`, `chamadasV3.pacoteDoRepertorio` e `naoLidasDoSino`.
- Ministérios, modo sem internet do líder: as mudanças de notas internas e do repertório em rascunho do encontro do ministério são registradas com nível 20 no log de sincronização, e o líder com papel de membro não as recebe no aparelho (lê na hora pela API). Acrescentar linhas `conta_alvo` para os líderes, como a 0034 fez para os eventos (D91).
- ~~Testes de banco no Windows~~ (resolvido em 29/11/2026): o `npm run verificar` parava com "No test files found" porque a porta sorteada para o Postgres embutido caía numa faixa reservada pelo Windows ("could not bind ... Permission denied"); `apps/api/test/apoio/postgres-global.ts` agora tenta até 3 portas e mostra o log da falha.
- `CLAUDE.md` (seção 8) diz "RLS forçada"; o projeto usa RLS habilitada sem `FORCE` (ADR 0002). Corrigir o texto (pedido ao dono: o arquivo é das regras).

## 3. O que se explicou sem mudança

- **"A resposta com Desfazer some se o app fecha durante a contagem":** no celular, ir para o fundo envia na hora; na web, fechar a aba envia com `keepalive`. O QA fechou o navegador inteiro por automação, o que não dispara esses eventos. Fica para confirmar em aparelho.
