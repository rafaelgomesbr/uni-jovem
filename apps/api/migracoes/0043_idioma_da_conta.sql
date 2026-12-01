-- Idioma de cada pessoa (F25, D102), 01/12/2026.
--
--   * `uj.contas.idioma`: 'pt-BR', 'en' ou 'es'; nulo = seguir o idioma do celular. É da pessoa,
--     não do aparelho nem da comunidade: vale em todos os aparelhos em que ela entrar.
--   * Mora em `uj.contas`, não em `uj.preferencias_conta`: o `GET /api/v1/eu` já lê a linha da
--     conta, e o envio de push e de e-mail (que vão precisar do idioma) já junta `uj.contas` para
--     achar o nome e o e-mail; `uj.preferencias_conta` só ganha linha quando a pessoa mexe no
--     versículo, e ali o idioma dependeria de um `left join` com padrão em todo lugar.
--   * A própria conta grava (a política `contas_api_editar` de 0001 já limita à linha dela), como
--     o avatar (0016) e o aniversário (0039).
--   * Excluir a conta apaga a escolha junto com o resto da identidade.

alter table uj.contas
  add column idioma text,
  add constraint contas_idioma_valido check (idioma is null or idioma in ('pt-BR', 'en', 'es'));

grant update (idioma) on uj.contas to uj_api;

-- Igual à de 0039, apagando também o idioma.
create or replace function uj.limpar_identidade_ao_anonimizar() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
begin
  if new.estado = 'anonimizada' and old.estado is distinct from 'anonimizada' then
    new.avatar_icone := null;
    new.avatar_cor := null;
    new.aniversario_dia := null;
    new.aniversario_mes := null;
    new.mostrar_aniversario := false;
    new.idioma := null;
    delete from uj.contas_provedores where conta_id = new.id;
    delete from uj.fotos_contas where conta_id = new.id;
  end if;
  return new;
end
$$;
