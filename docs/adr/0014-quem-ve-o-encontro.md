# ADR 0014: Quem pode ver o encontro, e a opção "só o ministério"

- **Estado:** aceita
- **Data:** 11/12/2026
- **Decisões relacionadas:** D117 em [`../DECISOES.md`](../DECISOES.md); muda a parte "Leitura não muda" do ADR 0010; ADR 0002 (isolamento)

## Contexto

O dono, usando o app em 11/12/2026: depois de criar um encontro, não achava como mudar para quem ele é. Precisava excluir e criar outro para escolher um ministério, e queria que qualquer pessoa que cria encontros pudesse decidir quem vê.

O ADR 0010 deixou todo encontro publicado à vista da igreja inteira: o ministério dizia quem **cuida**, nunca quem **vê**. O único controle era "Interna ou Pública", escondido em "Mais opções".

## Decisão

- **Uma pergunta só, "Quem pode ver?"**, logo abaixo de "De qual ministério?", ao criar e ao editar, com três respostas: **Toda a igreja** (o padrão), **Só o ministério** (aparece quando o encontro é de um ministério) e **Aberto ao público**.
- **Quem decide** é quem pode editar o encontro: a organização e os líderes do ministério dele. Muda a qualquer hora, sem excluir nada, e na repetição vale para as próximas datas.
- **Com "Só o ministério", veem:** as pessoas do ministério, quem foi convocado, quem já se inscreveu, quem recebeu um pedido de troca, quem ficou com uma tarefa, um material ou um item da lista, e a organização (admin e organizador). Para os outros o encontro não existe: fora da Agenda e do Início, e 404 pelo link.
- **No banco:** coluna `so_ministerio` em `uj.eventos` e `uj.series`. A regra mora na RLS (`eventos_ler` e `uj.evento_visivel_para_membro`, que as tabelas filhas já consultam), então vale para etapas, escala, materiais, anexos, ao vivo, repertório e cópia sem internet. Um gatilho desliga a marca quando o encontro não tem ministério ou é público.
- **A coluna `visibilidade` fica como está** (`interna` ou `publica`): os aplicativos já instalados continuam lendo os mesmos valores.

## Consequências

- O padrão não muda: nenhum encontro que existe some da agenda de ninguém.
- Quem já tinha guardado o encontro para usar sem internet continua com a cópia até ela vencer.
- O registro de mudanças da sincronização ainda leva o identificador (sem título nem data) de um encontro restrito aos membros. Com ele não se lê nada, e é o que permite ao aplicativo tirar da tela o encontro que deixou de ser visível.
- Arquivar o ministério não esconde o encontro de quem já o via.

## Alternativas rejeitadas

- **Novo valor em `visibilidade`:** os aplicativos instalados não conhecem o valor e mostrariam texto errado.
- **Escolher pessoas ou vários ministérios por encontro:** mais uma lista para entender e manter; convocar já dá acesso a quem é de fora.
- **Esconder por padrão os encontros de ministério:** foi rejeitado no ADR 0010 e continua: a agenda da igreja é de quem está nela, e restringir é uma escolha de quem cria.
