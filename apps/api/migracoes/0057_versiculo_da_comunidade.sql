-- Versículo do dia da comunidade (D138), 14/12/2026.
--
-- Até aqui o versículo do Início era o mesmo para todos na mesma data, sorteado de uma lista
-- pronta no aparelho. A versão C deixa a administração escolher, por comunidade:
--
--   * de onde vem: `sorteado` (o de sempre, da lista pronta) ou `escolhido` (a liderança escreve
--     o da semana, com a referência);
--   * se ele aparece no Início para toda a comunidade.
--
-- O texto escolhido é uma passagem bíblica que a liderança escreve para todos lerem: não é dado
-- pessoal. Ele mora na linha da comunidade e vale a RLS dela (quem lê a comunidade lê o
-- versículo; quem configura muda). O lembrete do aparelho continua sendo de cada pessoa e
-- continua no aparelho (TC-10).

alter table uj.comunidades
  add column versiculo_fonte text not null default 'sorteado'
    check (versiculo_fonte in ('sorteado', 'escolhido')),
  add column versiculo_texto text
    check (versiculo_texto is null or char_length(versiculo_texto) between 3 and 600),
  add column versiculo_referencia text
    check (versiculo_referencia is null or char_length(versiculo_referencia) between 2 and 60),
  add column versiculo_no_inicio boolean not null default true;

-- Escolhido sem texto não existe: o Início ficaria vazio.
alter table uj.comunidades add constraint comunidades_versiculo_escolhido_completo
  check (versiculo_fonte = 'sorteado'
         or (versiculo_texto is not null and versiculo_referencia is not null));

grant update (versiculo_fonte, versiculo_texto, versiculo_referencia, versiculo_no_inicio)
  on uj.comunidades to uj_api;
