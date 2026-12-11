# ADR 0010: Ministérios dentro da comunidade, com líder que organiza só o seu

- **Estado:** aceita
- **Data:** 29/11/2026
- **Decisões relacionadas:** D85, D86 e D89 em [`../DECISOES.md`](../DECISOES.md); ADR 0002 (isolamento) e ADR 0006 (papéis)

## Contexto

O dono, em 29/11/2026: "o app hoje é dividido por comunidades; eu manteria a proposta de uma comunidade ser uma igreja. Mas temos diversos departamentos dentro de uma mesma comunidade e hoje quem é membro vê tudo, os organizadores veem tudo; não existe uma separação de departamentos onde cada organizador seria responsável pelo seu departamento e convocaria os membros desse departamento". Respondeu "Departamentos OK" à proposta de Ministérios.

Hoje o papel vive no vínculo e vale para a comunidade inteira (ADR 0006): só admin (30) e organizador (20) mexem em encontros e escalas. Numa igreja, quem cuida da Música, dos Desbravadores ou da Escola Sabatina infantil quase nunca é "organizador da igreja inteira", e dar esse papel a cada líder deixaria todos mexendo em tudo.

## Decisão

- **A comunidade continua sendo a igreja.** Dentro dela existem **Ministérios** (a palavra que a igreja já usa). O catálogo do "Tenho interesse" (`packages/dominio/src/interesses.ts`) sugere os nomes; a igreja pode criar um com outro nome. Cada ministério pode estar ligado a uma ou mais áreas do "Tenho interesse".
- **Participação:** vínculo × ministério, com função `lider` ou `membro`. Uma pessoa pode estar em vários ministérios. Sair da comunidade (ou ser removida) apaga as participações; desativar guarda e reativar devolve (D92).
- **Papéis globais não mudam** (admin 30, organizador 20, membro 10). "Líder do ministério" **não é papel**: é atributo da participação, como as designações. Admin e organizador continuam podendo tudo o que podem hoje em toda a comunidade.
- **O que o líder do ministério ganha, só nos encontros do seu ministério:** criar (já marcado com o ministério), editar, publicar, cancelar ou adiar, excluir, montar o roteiro (etapas), convocar e tirar da escala, cuidar do repertório e dos materiais do encontro. Nunca muda um encontro para um ministério que não lidera nem para "Geral".
- **Quem monta os ministérios:** admin e organizador criam, renomeiam e arquivam ministérios e nomeiam líderes. O líder acrescenta e tira membros do próprio ministério. Ninguém se torna líder sozinho.
- **Leitura não muda** (revisto em 11/12/2026 pelo [ADR 0014](0014-quem-ve-o-encontro.md): o padrão é o mesmo, mas quem cuida do encontro pode deixá-lo à vista só do ministério)**:** todo membro continua vendo a agenda inteira da igreja. Separar o que cada um vê deixaria o app confuso para os idosos (memória "fácil de usar") e quebraria o "Sua semana". O ministério aparece como etiqueta no encontro e como filtro na Agenda.
- **Encontro sem ministério** é "Geral (toda a igreja)" e continua só de admin e organizador.
- **Convocar:** o líder pode convocar qualquer pessoa da comunidade para o encontro do seu ministério; a lista mostra primeiro os membros do ministério.
- **"Tenho interesse":** quem marca uma área ligada a um ministério aparece também para os líderes desse ministério ("Quem quer ajudar" filtrado), que podem "Trazer para o ministério". O aviso de interesse vai para admin, organizadores e os líderes dos ministérios ligados às áreas novas.
- **Duas camadas, como sempre:** a matriz em `packages/dominio` ganha a exigência "líder do ministério do registro", e as políticas RLS de escrita de encontros e das tabelas filhas aceitam `nível >= 20` **ou** "lidera o ministério do encontro" (função `security definer` que lê a participação ativa do vínculo do contexto). Rotas novas seguem `/api/v1/c/:comunidadeId/...`, com teste de isolamento (404 entre comunidades) e teste de que o líder de um ministério não mexe no encontro de outro nem no "Geral".

## Consequências

- Cada igreja ganha líderes com autonomia sem virar todo mundo organizador. O admin continua vendo e podendo tudo.
- O custo é alto: tabelas novas, uma exigência nova na matriz, revisão das políticas de escrita de encontros, etapas, escalas, repertório, materiais, checklists e anexos, e testes que percorrem "líder do ministério A tentando mexer no B". Vira uma fase própria (F22).
- A exportação de dados da pessoa e o mapa de dados ganham as participações.

## Alternativas rejeitadas

- **Comunidade = departamento:** a mesma igreja viraria várias comunidades, com trocas constantes no seletor, avisos repetidos e nenhuma visão da igreja inteira.
- **Papel novo "líder" com nível próprio na hierarquia:** um nível só não diz de qual ministério a pessoa cuida, e confundiria a regra de quem concede o quê.
- **Esconder dos membros os encontros dos outros ministérios:** confuso para quem serve em mais de um lugar e para os idosos; a agenda da igreja é pública para quem está nela.
