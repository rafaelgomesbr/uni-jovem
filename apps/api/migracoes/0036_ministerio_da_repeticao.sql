-- Repetição (série) com ministério (ADR 0010, D92), 29/11/2026.
--
-- Até a 0035, o encontro que se repete nascia sempre no Geral: `uj.series` não tinha
-- ministério, e as ocorrências eram criadas sem ele. Agora a série guarda o ministério,
-- passa para cada ocorrência nova e o líder do ministério cria, edita e encerra a repetição
-- do ministério dele (como já faz com o encontro avulso). Nulo continua sendo o Geral.

alter table uj.series add column ministerio_id uuid references uj.ministerios (id);
create index series_ministerio on uj.series (comunidade_id, ministerio_id)
  where ministerio_id is not null;

grant insert (ministerio_id), update (ministerio_id) on uj.series to uj_api;

-- Mesma regra do encontro: ministério da mesma comunidade; arquivado não recebe repetição nova
-- (a que já era dele fica, e as ocorrências novas continuam nascendo nele).
create function uj.guardar_ministerio_da_serie() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  m uj.ministerios;
begin
  if new.ministerio_id is null then
    return new;
  end if;
  select * into m from uj.ministerios where id = new.ministerio_id;
  if not found or m.comunidade_id <> new.comunidade_id then
    raise exception 'ministerio de outra comunidade' using errcode = '23503';
  end if;
  -- Dividir a série ("esta e as próximas") cria uma série nova com o ministério da antiga; a
  -- API marca na transação qual série está dividindo (`app.serie_dividida`), e a parte nova
  -- de uma série de ministério arquivado continua nele, como as ocorrências.
  if m.arquivado_em is not null
     and (tg_op = 'INSERT' or new.ministerio_id is distinct from old.ministerio_id)
     and not (tg_op = 'INSERT'
              and exists (select 1 from uj.series s
                           where s.id::text = current_setting('app.serie_dividida', true)
                             and s.comunidade_id = new.comunidade_id
                             and s.ministerio_id = new.ministerio_id)) then
    raise exception 'ministerio arquivado' using errcode = 'UJ111';
  end if;
  return new;
end
$$;
revoke all on function uj.guardar_ministerio_da_serie() from public;

create trigger series_ministerio_guardar before insert or update of ministerio_id on uj.series
  for each row execute function uj.guardar_ministerio_da_serie();

-- A ocorrência que nasce da materialização herda o ministério da série. Feito no banco para
-- valer também na tarefa noturna (`materializarTodas`, como uj_dono) e em qualquer caminho.
-- Só no INSERT com `serie_id`: depois disso, a ocorrência é um encontro como outro qualquer.
create function uj.herdar_ministerio_da_serie() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
begin
  if new.serie_id is not null and new.ministerio_id is null then
    select s.ministerio_id into new.ministerio_id
      from uj.series s
     where s.id = new.serie_id and s.comunidade_id = new.comunidade_id;
  end if;
  return new;
end
$$;
revoke all on function uj.herdar_ministerio_da_serie() from public;

-- A guarda do encontro (de 0034) recusa ministério arquivado num INSERT. A ocorrência de uma
-- repetição já existente continua nascendo no ministério da série, mesmo arquivado ("o que já
-- era dele fica"); senão a tarefa noturna falharia na série inteira.
create or replace function uj.guardar_ministerio_do_evento() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  m uj.ministerios;
begin
  if new.ministerio_id is null then
    return new;
  end if;
  select * into m from uj.ministerios where id = new.ministerio_id;
  if not found or m.comunidade_id <> new.comunidade_id then
    raise exception 'ministerio de outra comunidade' using errcode = '23503';
  end if;
  if m.arquivado_em is not null
     and (tg_op = 'INSERT' or new.ministerio_id is distinct from old.ministerio_id)
     and not (tg_op = 'INSERT' and new.serie_id is not null
              and exists (select 1 from uj.series s
                           where s.id = new.serie_id and s.ministerio_id = new.ministerio_id)) then
    raise exception 'ministerio arquivado' using errcode = 'UJ111';
  end if;
  return new;
end
$$;
revoke all on function uj.guardar_ministerio_do_evento() from public;

-- O nome começa antes de "eventos_ministerio_guardar" na ordem alfabética: o Postgres dispara
-- os gatilhos BEFORE em ordem de nome, e a guarda do ministério precisa ver o valor herdado.
create trigger eventos_herdar_ministerio before insert on uj.eventos
  for each row execute function uj.herdar_ministerio_da_serie();

-- RLS da série: a organização como antes; o líder lê e grava a série do ministério que lidera.
drop policy series_ler on uj.series;
drop policy series_gravar on uj.series;
create policy series_ler on uj.series for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_no_contexto()) >= 20
              or ((select uj.nivel_no_contexto()) >= 10
                  and ministerio_id = any ((select uj.ministerios_que_lidero())::uuid[]))));
create policy series_gravar on uj.series for all to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_gravavel_no_contexto()) >= 20
              or ((select uj.nivel_gravavel_no_contexto()) >= 10
                  and ministerio_id = any ((select uj.ministerios_que_lidero())::uuid[]))))
  with check (comunidade_id = (select uj.comunidade_atual())
              and ((select uj.nivel_gravavel_no_contexto()) >= 20
                   or ((select uj.nivel_gravavel_no_contexto()) >= 10
                       and ministerio_id = any ((select uj.ministerios_que_lidero())::uuid[]))));
