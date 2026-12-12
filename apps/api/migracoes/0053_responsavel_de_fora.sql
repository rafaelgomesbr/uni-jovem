-- Responsável de fora do app em cada etapa do roteiro (D122), 12/12/2026.
--
-- Na programação de aniversário da igreja (sábado, 12/12/2026), boa parte das etapas era conduzida
-- por quem não tem conta no app: o pastor convidado da Associação, "diáconos", "Equipe de Louvor".
-- A etapa continua a escalar pessoas do app (uj.atribuicoes); este campo é só um nome em texto
-- livre, ao lado delas. Não é dado sensível: é o mesmo nome que vai impresso no roteiro.

alter table uj.etapas
  add column responsavel_de_fora text
    check (responsavel_de_fora is null or length(btrim(responsavel_de_fora)) between 1 and 80);

grant insert (responsavel_de_fora), update (responsavel_de_fora) on uj.etapas to uj_api;
