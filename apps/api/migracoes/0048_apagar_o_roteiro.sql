-- "Apagar o roteiro inteiro" (D115): a convocação para uma etapa passa para a equipe do encontro
-- (etapa_id nulo) antes de a etapa sair; apagar a etapa levaria a pessoa junto (0004, on delete
-- cascade). A política `atribuicoes_gravar` (0034) e a trava `uj.guardar_filho_de_evento` seguem
-- valendo: só a organização ou quem lidera o ministério do encontro, e nunca a etapa de outro.
grant update (etapa_id) on uj.atribuicoes to uj_api;
