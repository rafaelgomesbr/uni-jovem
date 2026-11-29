-- 0034: Ministérios dentro da comunidade (ADR 0010, D89). Segue o padrão do
-- cabeçalho de 0001.
--
--   * A comunidade continua sendo a igreja. Dentro dela, `uj.ministerios` (Música,
--     Desbravadores, Recepção), cada um ligado a zero ou mais áreas do "Tenho
--     interesse" (ids de `packages/dominio/src/interesses.ts`; a API valida a lista,
--     o banco só limita o tamanho). Ministério não se apaga: arquiva (some das listas,
--     os encontros antigos guardam a etiqueta, e a liderança dele deixa de valer).
--   * `uj.ministerio_participantes`: vínculo × ministério, função `lider` ou `membro`.
--     "Líder" NÃO é papel (os papéis seguem admin 30, organizador 20, membro 10): é a
--     função da pessoa naquele ministério. Sair da comunidade, ser removido ou
--     desativado apaga as participações (gatilho em `uj.vinculos`).
--   * `uj.eventos.ministerio_id`: nulo é o encontro "Geral (toda a igreja)", que
--     continua só de admin e organizador.
--   * RLS de escrita de `eventos` e das tabelas filhas do encontro: nível 20 ou mais,
--     OU liderar (ministério ativo) o ministério do encontro. A política de `eventos`
--     confere a linha antiga (USING) e a nova (WITH CHECK): o líder não grava encontro
--     de outro ministério nem Geral, nem troca o de um encontro para fora dos seus.
--     A leitura ganha os rascunhos dos ministérios que a pessoa lidera (e o que é
--     deles); fora isso, todo membro continua vendo a agenda inteira (ADR 0010).
--   * Funções `security definer` dizem o que o vínculo do contexto lidera; nas
--     políticas entram como `(select ...)`, que vira InitPlan (uma vez por consulta).
--   * "Quem quer ajudar" (0032, 0033): o líder vê e acompanha quem marcou área ligada
--     a um ministério que ele lidera; o aviso de interesse vai também a esses líderes.
--   * Notificação nova (tipo `ministerios`, com preferência própria): "Você agora faz
--     parte do ministério X" e "Você agora é líder do ministério X". O nome do
--     ministério não é dado pessoal (é o departamento da igreja, que todo membro vê).
--   * Log de sincronização: as duas tabelas novas; rascunho de encontro de ministério
--     e interesse ligado a ministério chegam também ao líder (linha com `conta_alvo`).
--   * Exportar meus dados: as participações.

-- ================================================================ ministérios

create table uj.ministerios (
  id uuid primary key default gen_random_uuid(),
  comunidade_id uuid not null references uj.comunidades (id) on delete cascade,
  nome text not null check (nome = btrim(nome) and length(nome) between 2 and 60),
  descricao text check (length(descricao) <= 200),
  areas text[] not null default '{}' check (cardinality(areas) <= 40),
  arquivado_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  versao int not null default 1
);
create index ministerios_comunidade on uj.ministerios (comunidade_id, nome);
-- Dois ministérios ativos com o mesmo nome confundiriam a etiqueta do encontro.
create unique index ministerios_nome_ativo on uj.ministerios (comunidade_id, lower(nome))
  where arquivado_em is null;

create trigger ministerios_atualizado before update on uj.ministerios
  for each row execute function uj.tocar_atualizado_em();
create trigger ministerios_versao before update on uj.ministerios
  for each row execute function uj.subir_versao();
create trigger ministerios_mudanca after insert or update or delete on uj.ministerios
  for each row execute function uj.registrar_mudanca('10');

create table uj.ministerio_participantes (
  id uuid primary key default gen_random_uuid(),
  comunidade_id uuid not null references uj.comunidades (id) on delete cascade,
  ministerio_id uuid not null references uj.ministerios (id) on delete cascade,
  vinculo_id uuid not null references uj.vinculos (id) on delete cascade,
  funcao text not null default 'membro' check (funcao in ('lider', 'membro')),
  desde timestamptz not null default now(),
  unique (ministerio_id, vinculo_id)
);
create index ministerio_participantes_comunidade
  on uj.ministerio_participantes (comunidade_id, ministerio_id);
create index ministerio_participantes_vinculo on uj.ministerio_participantes (vinculo_id);

create trigger ministerio_participantes_mudanca
  after insert or update or delete on uj.ministerio_participantes
  for each row execute function uj.registrar_mudanca('10');

-- Ministério e vínculo da MESMA comunidade, vínculo ativo, ministério não arquivado.
-- Roda como dona: a pessoa que acrescenta não precisa ler o vínculo por outro caminho.
create function uj.guardar_participante() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  m uj.ministerios;
begin
  select * into m from uj.ministerios where id = new.ministerio_id;
  if not found or m.comunidade_id <> new.comunidade_id then
    raise exception 'ministerio de outra comunidade' using errcode = '23503';
  end if;
  if not exists (select 1 from uj.vinculos
                  where id = new.vinculo_id and comunidade_id = new.comunidade_id
                    and estado = 'ativo') then
    raise exception 'vinculo de outra comunidade ou inativo' using errcode = '23503';
  end if;
  if m.arquivado_em is not null then
    raise exception 'ministerio arquivado' using errcode = 'UJ111';
  end if;
  return new;
end
$$;
revoke all on function uj.guardar_participante() from public;

create trigger ministerio_participantes_guardar
  before insert or update on uj.ministerio_participantes
  for each row execute function uj.guardar_participante();

-- ---------------------------------------------------------------- o encontro ganha o ministério

alter table uj.eventos add column ministerio_id uuid references uj.ministerios (id);
create index eventos_ministerio on uj.eventos (comunidade_id, ministerio_id, inicio)
  where ministerio_id is not null;

-- Ministério da mesma comunidade; arquivado não recebe encontro novo (o que já era dele fica).
create function uj.guardar_ministerio_do_evento() returns trigger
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
     and (tg_op = 'INSERT' or new.ministerio_id is distinct from old.ministerio_id) then
    raise exception 'ministerio arquivado' using errcode = 'UJ111';
  end if;
  return new;
end
$$;
revoke all on function uj.guardar_ministerio_do_evento() from public;

create trigger eventos_ministerio_guardar before insert or update of ministerio_id on uj.eventos
  for each row execute function uj.guardar_ministerio_do_evento();

-- ================================================================ quem lidera o quê

-- Os ministérios ATIVOS que o vínculo do contexto lidera (vazio sem vínculo ativo, com
-- conta inativa ou fora de comunidade ativa ou suspensa).
create function uj.ministerios_que_lidero() returns uuid[]
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select coalesce(array_agg(m.id order by m.id), '{}')
      from uj.ministerio_participantes p
      join uj.ministerios m on m.id = p.ministerio_id
     where p.vinculo_id = uj.vinculo_da_conta_no_contexto()
       and p.funcao = 'lider'
       and m.arquivado_em is null
       and m.comunidade_id = uj.comunidade_atual()
       and uj.nivel_no_contexto() >= 10
  $$;

-- Os encontros dos ministérios que o vínculo do contexto lidera (para as políticas das
-- tabelas filhas: uma lista calculada uma vez por consulta, não uma busca por linha).
create function uj.eventos_que_lidero() returns uuid[]
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select coalesce(array_agg(e.id), '{}')
      from uj.eventos e
     where e.comunidade_id = uj.comunidade_atual()
       and e.ministerio_id = any (uj.ministerios_que_lidero())
  $$;

create function uj.lidera_ministerio_do_evento(p_evento uuid) returns boolean
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select exists (select 1 from uj.eventos e
                    where e.id = p_evento and e.comunidade_id = uj.comunidade_atual()
                      and e.ministerio_id = any (uj.ministerios_que_lidero()))
  $$;

-- As áreas do "Tenho interesse" ligadas aos ministérios que o vínculo do contexto lidera.
create function uj.areas_que_lidero() returns text[]
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select coalesce(array_agg(distinct a), '{}')
      from uj.ministerios m, unnest(m.areas) a
     where m.id = any (uj.ministerios_que_lidero())
  $$;

-- Para `GET /eu` (sem comunidade no contexto): os ministérios ativos da própria conta, em todas
-- as comunidades em que ela tem vínculo ativo.
create function uj.meus_ministerios()
  returns table (comunidade_id uuid, ministerio_id uuid, nome text, funcao text)
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select p.comunidade_id, m.id, m.nome, p.funcao
      from uj.ministerio_participantes p
      join uj.ministerios m on m.id = p.ministerio_id and m.arquivado_em is null
      join uj.vinculos v on v.id = p.vinculo_id and v.estado = 'ativo'
     where v.conta_id = uj.conta_atual()
     order by lower(m.nome)
  $$;

revoke all on function uj.ministerios_que_lidero(), uj.eventos_que_lidero(),
  uj.lidera_ministerio_do_evento(uuid), uj.areas_que_lidero(), uj.meus_ministerios() from public;
grant execute on function uj.ministerios_que_lidero(), uj.eventos_que_lidero(),
  uj.lidera_ministerio_do_evento(uuid), uj.areas_que_lidero(), uj.meus_ministerios() to uj_api;

-- ================================================================ RLS das tabelas novas

alter table uj.ministerios enable row level security;
alter table uj.ministerio_participantes enable row level security;

create policy ministerios_ler on uj.ministerios for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual()) and (select uj.nivel_no_contexto()) >= 10);
create policy ministerios_gravar on uj.ministerios for all to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and (select uj.nivel_gravavel_no_contexto()) >= 20)
  with check (comunidade_id = (select uj.comunidade_atual())
              and (select uj.nivel_gravavel_no_contexto()) >= 20);

create policy ministerio_participantes_ler on uj.ministerio_participantes for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual()) and (select uj.nivel_no_contexto()) >= 10);
-- A organização monta tudo; o líder só acrescenta e tira MEMBROS do próprio ministério
-- (não promove ninguém a líder, nem a si, nem tira outro líder).
create policy ministerio_participantes_gravar on uj.ministerio_participantes for all to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_gravavel_no_contexto()) >= 20
              or ((select uj.nivel_gravavel_no_contexto()) >= 10 and funcao = 'membro'
                  and ministerio_id = any ((select uj.ministerios_que_lidero())::uuid[]))))
  with check (comunidade_id = (select uj.comunidade_atual())
              and ((select uj.nivel_gravavel_no_contexto()) >= 20
                   or ((select uj.nivel_gravavel_no_contexto()) >= 10 and funcao = 'membro'
                       and ministerio_id = any ((select uj.ministerios_que_lidero())::uuid[]))));

grant select on uj.ministerios to uj_api;
grant insert (comunidade_id, nome, descricao, areas),
  update (nome, descricao, areas, arquivado_em) on uj.ministerios to uj_api;
grant select, delete on uj.ministerio_participantes to uj_api;
grant insert (comunidade_id, ministerio_id, vinculo_id, funcao),
  update (funcao) on uj.ministerio_participantes to uj_api;
grant insert (ministerio_id), update (ministerio_id) on uj.eventos to uj_api;

-- ================================================================ RLS do encontro

drop policy eventos_ler on uj.eventos;
drop policy eventos_gravar on uj.eventos;
create policy eventos_ler on uj.eventos for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_no_contexto()) >= 20
              or ((select uj.nivel_no_contexto()) >= 10
                  and (status <> 'rascunho'
                       or ministerio_id = any ((select uj.ministerios_que_lidero())::uuid[])))));
create policy eventos_gravar on uj.eventos for all to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_gravavel_no_contexto()) >= 20
              or ((select uj.nivel_gravavel_no_contexto()) >= 10
                  and ministerio_id = any ((select uj.ministerios_que_lidero())::uuid[]))))
  with check (comunidade_id = (select uj.comunidade_atual())
              and ((select uj.nivel_gravavel_no_contexto()) >= 20
                   or ((select uj.nivel_gravavel_no_contexto()) >= 10
                       and ministerio_id = any ((select uj.ministerios_que_lidero())::uuid[]))));

-- Tabelas filhas: a mesma leitura de antes (membro vê o que é de encontro publicado), mais o
-- que é dos encontros que a pessoa lidera; a escrita aceita o líder do ministério do encontro.
drop policy etapas_ler on uj.etapas;
drop policy etapas_gravar on uj.etapas;
create policy etapas_ler on uj.etapas for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_no_contexto()) >= 20
              or ((select uj.nivel_no_contexto()) >= 10
                  and (uj.evento_visivel_para_membro(evento_id)
                       or evento_id = any ((select uj.eventos_que_lidero())::uuid[])))));
create policy etapas_gravar on uj.etapas for all to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_gravavel_no_contexto()) >= 20
              or ((select uj.nivel_gravavel_no_contexto()) >= 10
                  and evento_id = any ((select uj.eventos_que_lidero())::uuid[]))))
  with check (comunidade_id = (select uj.comunidade_atual())
              and ((select uj.nivel_gravavel_no_contexto()) >= 20
                   or ((select uj.nivel_gravavel_no_contexto()) >= 10
                       and evento_id = any ((select uj.eventos_que_lidero())::uuid[]))));

drop policy atribuicoes_ler on uj.atribuicoes;
drop policy atribuicoes_gravar on uj.atribuicoes;
create policy atribuicoes_ler on uj.atribuicoes for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_no_contexto()) >= 20
              or ((select uj.nivel_no_contexto()) >= 10
                  and (uj.evento_visivel_para_membro(evento_id)
                       or evento_id = any ((select uj.eventos_que_lidero())::uuid[])))));
create policy atribuicoes_gravar on uj.atribuicoes for all to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_gravavel_no_contexto()) >= 20
              or ((select uj.nivel_gravavel_no_contexto()) >= 10
                  and evento_id = any ((select uj.eventos_que_lidero())::uuid[]))))
  with check (comunidade_id = (select uj.comunidade_atual())
              and ((select uj.nivel_gravavel_no_contexto()) >= 20
                   or ((select uj.nivel_gravavel_no_contexto()) >= 10
                       and evento_id = any ((select uj.eventos_que_lidero())::uuid[]))));

drop policy tarefas_ler on uj.tarefas;
drop policy tarefas_gravar on uj.tarefas;
create policy tarefas_ler on uj.tarefas for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_no_contexto()) >= 20
              or ((select uj.nivel_no_contexto()) >= 10
                  and (uj.evento_visivel_para_membro(evento_id)
                       or evento_id = any ((select uj.eventos_que_lidero())::uuid[])))));
create policy tarefas_gravar on uj.tarefas for all to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_gravavel_no_contexto()) >= 20
              or ((select uj.nivel_gravavel_no_contexto()) >= 10
                  and evento_id = any ((select uj.eventos_que_lidero())::uuid[]))))
  with check (comunidade_id = (select uj.comunidade_atual())
              and ((select uj.nivel_gravavel_no_contexto()) >= 20
                   or ((select uj.nivel_gravavel_no_contexto()) >= 10
                       and evento_id = any ((select uj.eventos_que_lidero())::uuid[]))));

drop policy materiais_ler on uj.materiais;
drop policy materiais_gravar on uj.materiais;
create policy materiais_ler on uj.materiais for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_no_contexto()) >= 20
              or ((select uj.nivel_no_contexto()) >= 10
                  and (uj.evento_visivel_para_membro(evento_id)
                       or evento_id = any ((select uj.eventos_que_lidero())::uuid[])))));
create policy materiais_gravar on uj.materiais for all to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_gravavel_no_contexto()) >= 20
              or ((select uj.nivel_gravavel_no_contexto()) >= 10
                  and evento_id = any ((select uj.eventos_que_lidero())::uuid[]))))
  with check (comunidade_id = (select uj.comunidade_atual())
              and ((select uj.nivel_gravavel_no_contexto()) >= 20
                   or ((select uj.nivel_gravavel_no_contexto()) >= 10
                       and evento_id = any ((select uj.eventos_que_lidero())::uuid[]))));

drop policy checklist_ler on uj.checklist_itens;
drop policy checklist_gravar on uj.checklist_itens;
create policy checklist_ler on uj.checklist_itens for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_no_contexto()) >= 20
              or ((select uj.nivel_no_contexto()) >= 10
                  and (uj.evento_visivel_para_membro(evento_id)
                       or evento_id = any ((select uj.eventos_que_lidero())::uuid[])))));
create policy checklist_gravar on uj.checklist_itens for all to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_gravavel_no_contexto()) >= 20
              or ((select uj.nivel_gravavel_no_contexto()) >= 10
                  and evento_id = any ((select uj.eventos_que_lidero())::uuid[]))))
  with check (comunidade_id = (select uj.comunidade_atual())
              and ((select uj.nivel_gravavel_no_contexto()) >= 20
                   or ((select uj.nivel_gravavel_no_contexto()) >= 10
                       and evento_id = any ((select uj.eventos_que_lidero())::uuid[]))));

-- Notas internas: só a organização e o líder do ministério do encontro leem.
drop policy notas_ler on uj.notas_internas;
drop policy notas_gravar on uj.notas_internas;
create policy notas_ler on uj.notas_internas for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_no_contexto()) >= 20
              or ((select uj.nivel_no_contexto()) >= 10
                  and evento_id = any ((select uj.eventos_que_lidero())::uuid[]))));
create policy notas_gravar on uj.notas_internas for all to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_gravavel_no_contexto()) >= 20
              or ((select uj.nivel_gravavel_no_contexto()) >= 10
                  and evento_id = any ((select uj.eventos_que_lidero())::uuid[]))))
  with check (comunidade_id = (select uj.comunidade_atual())
              and ((select uj.nivel_gravavel_no_contexto()) >= 20
                   or ((select uj.nivel_gravavel_no_contexto()) >= 10
                       and evento_id = any ((select uj.eventos_que_lidero())::uuid[])))
              and autor_conta_id = (select uj.conta_atual()));

drop policy anexos_ler on uj.anexos;
drop policy anexos_gravar on uj.anexos;
create policy anexos_ler on uj.anexos for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_no_contexto()) >= 20
              or ((select uj.nivel_no_contexto()) >= 10
                  and (uj.evento_visivel_para_membro(evento_id)
                       or evento_id = any ((select uj.eventos_que_lidero())::uuid[])))));
create policy anexos_gravar on uj.anexos for all to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_gravavel_no_contexto()) >= 20
              or ((select uj.nivel_gravavel_no_contexto()) >= 10
                  and evento_id = any ((select uj.eventos_que_lidero())::uuid[]))))
  with check (comunidade_id = (select uj.comunidade_atual())
              and ((select uj.nivel_gravavel_no_contexto()) >= 20
                   or ((select uj.nivel_gravavel_no_contexto()) >= 10
                       and evento_id = any ((select uj.eventos_que_lidero())::uuid[])))
              and criado_por = (select uj.conta_atual()));

drop policy repertorio_itens_ler on uj.repertorio_itens;
drop policy repertorio_itens_gravar on uj.repertorio_itens;
create policy repertorio_itens_ler on uj.repertorio_itens for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_no_contexto()) >= 20
              or ((select uj.nivel_no_contexto()) >= 10
                  and (uj.evento_visivel_para_membro(evento_id)
                       or evento_id = any ((select uj.eventos_que_lidero())::uuid[])))));
create policy repertorio_itens_gravar on uj.repertorio_itens for all to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_gravavel_no_contexto()) >= 20
              or ((select uj.nivel_gravavel_no_contexto()) >= 10
                  and evento_id = any ((select uj.eventos_que_lidero())::uuid[]))))
  with check (comunidade_id = (select uj.comunidade_atual())
              and ((select uj.nivel_gravavel_no_contexto()) >= 20
                   or ((select uj.nivel_gravavel_no_contexto()) >= 10
                       and evento_id = any ((select uj.eventos_que_lidero())::uuid[]))));

-- Ao vivo: conduzir o encontro do próprio ministério.
drop policy andamentos_ler on uj.andamentos;
drop policy andamentos_gravar on uj.andamentos;
create policy andamentos_ler on uj.andamentos for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_no_contexto()) >= 20
              or ((select uj.nivel_no_contexto()) >= 10
                  and (uj.evento_visivel_para_membro(evento_id)
                       or evento_id = any ((select uj.eventos_que_lidero())::uuid[])))));
create policy andamentos_gravar on uj.andamentos for all to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_gravavel_no_contexto()) >= 20
              or ((select uj.nivel_gravavel_no_contexto()) >= 10
                  and evento_id = any ((select uj.eventos_que_lidero())::uuid[]))))
  with check (comunidade_id = (select uj.comunidade_atual())
              and ((select uj.nivel_gravavel_no_contexto()) >= 20
                   or ((select uj.nivel_gravavel_no_contexto()) >= 10
                       and evento_id = any ((select uj.eventos_que_lidero())::uuid[]))));

drop policy andamento_comandos_ler on uj.andamento_comandos;
drop policy andamento_comandos_inserir on uj.andamento_comandos;
create policy andamento_comandos_ler on uj.andamento_comandos for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_no_contexto()) >= 20
              or ((select uj.nivel_no_contexto()) >= 10
                  and (uj.evento_visivel_para_membro(evento_id)
                       or evento_id = any ((select uj.eventos_que_lidero())::uuid[])))));
create policy andamento_comandos_inserir on uj.andamento_comandos for insert to uj_api
  with check (comunidade_id = (select uj.comunidade_atual())
              and ((select uj.nivel_gravavel_no_contexto()) >= 20
                   or ((select uj.nivel_gravavel_no_contexto()) >= 10
                       and evento_id = any ((select uj.eventos_que_lidero())::uuid[])))
              and vinculo_id = (select uj.vinculo_da_conta_no_contexto()));

-- ================================================================ funções do encontro

-- Igual à de 0033; quem lidera o ministério do encontro e se convoca também já está confirmado.
create or replace function uj.confirmar_autoconvocacao() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
begin
  if new.estado = 'pendente'
     and (tg_op = 'INSERT' or new.vinculo_id is distinct from old.vinculo_id)
     and new.vinculo_id = uj.vinculo_da_conta_no_contexto()
     and (uj.nivel_gravavel_no_contexto() >= 20
          or (uj.nivel_gravavel_no_contexto() >= 10
              and uj.lidera_ministerio_do_evento(new.evento_id))) then
    new.estado := 'confirmada';
  end if;
  return new;
end
$$;

-- Igual à de 0027 (corpo atual); o líder do ministério do encontro também avisa a banda.
create or replace function uj.avisar_banda(p_evento uuid, p_atribuicoes uuid[]) returns integer
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  ev uj.eventos;
  r record;
  enviadas int;
begin
  if uj.nivel_gravavel_no_contexto() < 20
     and not (uj.nivel_gravavel_no_contexto() >= 10 and uj.lidera_ministerio_do_evento(p_evento)) then
    raise exception 'sem permissao' using errcode = '42501';
  end if;
  select * into ev from uj.eventos where id = p_evento and comunidade_id = uj.comunidade_atual();
  if not found then
    raise exception 'encontro nao encontrado' using errcode = 'UJ101';
  end if;
  if ev.status <> 'publicado' or ev.inicio + make_interval(mins => ev.duracao_min) <= now() then
    raise exception 'encontro nao publicado ou ja terminou' using errcode = 'UJ102';
  end if;
  -- Só quem ainda pode tocar (não recusou) e só convocações deste encontro e desta comunidade.
  for r in select v.conta_id from uj.atribuicoes a join uj.vinculos v on v.id = a.vinculo_id
            where a.evento_id = ev.id and a.comunidade_id = ev.comunidade_id
              and a.id = any (p_atribuicoes) and a.estado <> 'recusada'
            group by v.conta_id loop
    perform uj.enfileirar_notificacao(ev.comunidade_id, r.conta_id, 'escalas', 'evento', ev.id,
      'Repertório atualizado', 'O repertório do louvor foi atualizado. Abra o app para ver.');
  end loop;
  -- As criadas nesta transação têm o instante dela: é quem de fato vai receber.
  select count(*) into enviadas from uj.notificacoes
   where recurso_id = ev.id and tipo = 'escalas' and titulo = 'Repertório atualizado'
     and criado_em = now();
  return enviadas;
end
$$;

-- Igual à atual (0023); o líder do ministério do encontro também lembra quem não respondeu.
create or replace function uj.lembrar_pendentes(p_evento uuid, p_simular boolean default false)
  returns table (pendentes integer, lembraveis integer, lembradas integer)
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  ev uj.eventos;
  r record;
  n_pendentes int := 0;
  n_lembraveis int := 0;
begin
  if uj.nivel_gravavel_no_contexto() < 20
     and not (uj.nivel_gravavel_no_contexto() >= 10 and uj.lidera_ministerio_do_evento(p_evento)) then
    raise exception 'sem permissao' using errcode = '42501';
  end if;
  select * into ev from uj.eventos where id = p_evento and comunidade_id = uj.comunidade_atual();
  if not found then
    raise exception 'encontro nao encontrado' using errcode = 'UJ101';
  end if;
  if ev.status not in ('publicado', 'adiado')
     or ev.inicio + make_interval(mins => ev.duracao_min) <= now() then
    raise exception 'encontro nao publicado ou ja terminou' using errcode = 'UJ102';
  end if;
  -- Uma linha por PESSOA (quem tem duas convocações pendentes recebe um lembrete só).
  for r in select distinct v.conta_id
             from uj.atribuicoes a join uj.vinculos v on v.id = a.vinculo_id
            where a.evento_id = ev.id and a.comunidade_id = ev.comunidade_id
              and a.estado = 'pendente' and v.estado = 'ativo' loop
    -- Quem pede o lembrete não conta (nem é avisado) mesmo que também esteja pendente.
    if r.conta_id is not distinct from uj.conta_atual() then
      continue;
    end if;
    n_pendentes := n_pendentes + 1;
    -- Quem já foi lembrado nas últimas 24 h espera.
    if exists (select 1 from uj.notificacoes n
                where n.conta_id = r.conta_id and n.recurso_id = ev.id
                  and n.titulo = 'Falta responder' and n.criado_em > now() - interval '24 hours') then
      continue;
    end if;
    n_lembraveis := n_lembraveis + 1;
    if not p_simular then
      perform uj.enfileirar_notificacao(ev.comunidade_id, r.conta_id, 'escalas', 'evento', ev.id,
        'Falta responder', 'Você ainda não respondeu a uma convocação. Abra o app para responder.');
    end if;
  end loop;
  if p_simular then
    return query select n_pendentes, n_lembraveis, 0;
    return;
  end if;
  -- As criadas nesta transação têm o instante dela: é quem de fato vai receber
  -- (preferência desligada, cota do dia e deduplicação de 1 h ficam de fora).
  return query select n_pendentes, n_lembraveis,
    (select count(*)::int from uj.notificacoes n
      where n.recurso_id = ev.id and n.titulo = 'Falta responder' and n.criado_em = now());
end
$$;

-- Igual à de 0013; rascunho de encontro de ministério também chega aos líderes dele (que
-- leem o rascunho pela política nova). Na troca de ministério, os líderes dos dois.
create or replace function uj.registrar_mudanca_de_evento() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  linha record;
  ministerios uuid[];
begin
  if tg_op = 'DELETE' then linha := old; else linha := new; end if;
  insert into uj.mudancas (comunidade_id, tabela, registro_id, operacao, nivel_minimo)
    values (linha.comunidade_id, 'eventos', linha.id, left(tg_op, 1),
            case when linha.status = 'rascunho' then 20 else 10 end);
  ministerios := array_remove(array[linha.ministerio_id], null);
  if tg_op = 'UPDATE' then
    if old.status <> 'rascunho' and new.status <> 'rascunho' then
      ministerios := '{}';
    elsif old.ministerio_id is not null and old.ministerio_id is distinct from new.ministerio_id then
      ministerios := ministerios || old.ministerio_id;
    end if;
  elsif linha.status <> 'rascunho' then
    ministerios := '{}';
  end if;
  if cardinality(ministerios) > 0 then
    insert into uj.mudancas (comunidade_id, tabela, registro_id, operacao, nivel_minimo, conta_alvo)
      select distinct linha.comunidade_id, 'eventos', linha.id, left(tg_op, 1), 10, v.conta_id
        from uj.ministerio_participantes p
        join uj.vinculos v on v.id = p.vinculo_id and v.estado = 'ativo' and v.papel = 'membro'
       where p.ministerio_id = any (ministerios) and p.funcao = 'lider';
  end if;
  return null;
end
$$;

-- ================================================================ fim do vínculo

-- Quem sai da comunidade (ou é removido ou desativado) deixa os ministérios. Roda como dona.
create function uj.apagar_participacoes_do_vinculo() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
begin
  delete from uj.ministerio_participantes where vinculo_id = new.id;
  return null;
end
$$;
revoke all on function uj.apagar_participacoes_do_vinculo() from public;

create trigger vinculos_sem_ministerios after update of estado on uj.vinculos
  for each row when (new.estado <> 'ativo' and old.estado = 'ativo')
  execute function uj.apagar_participacoes_do_vinculo();

-- ================================================================ notificações

alter table uj.notificacoes drop constraint notificacoes_tipo_check;
alter table uj.notificacoes add constraint notificacoes_tipo_check
  check (tipo in ('eventos', 'escalas', 'inscricoes', 'tarefas', 'substituicoes',
                  'alteracoes_importantes', 'avisos', 'pedido_de_entrada', 'pedido_decidido',
                  'interesses', 'ministerios'));
alter table uj.preferencias_notificacao drop constraint preferencias_notificacao_tipo_check;
alter table uj.preferencias_notificacao add constraint preferencias_notificacao_tipo_check
  check (tipo in ('todos', 'eventos', 'escalas', 'inscricoes', 'tarefas', 'substituicoes',
                  'alteracoes_importantes', 'avisos', 'interesses', 'ministerios'));

-- "Você agora faz parte" ao entrar; "Você agora é líder" ao ser nomeado (entrando já como
-- líder ou promovido). A de líder usa a participação como recurso, para a deduplicação de 1 h
-- de `uj.enfileirar_notificacao` não engolir a promoção logo depois da entrada. Quem se
-- acrescenta não recebe (a fila pula a própria conta).
create function uj.avisar_participacao() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  nome text;
  conta uuid;
begin
  if tg_op = 'UPDATE' and not (new.funcao = 'lider' and old.funcao <> 'lider') then
    return null;
  end if;
  select m.nome into nome from uj.ministerios m where m.id = new.ministerio_id;
  select v.conta_id into conta from uj.vinculos v where v.id = new.vinculo_id;
  if new.funcao = 'lider' then
    perform uj.enfileirar_notificacao(new.comunidade_id, conta, 'ministerios', 'ministerio_lider',
      new.id, 'Ministérios', 'Você agora é líder do ministério ' || nome || '.');
  else
    perform uj.enfileirar_notificacao(new.comunidade_id, conta, 'ministerios', 'ministerio',
      new.ministerio_id, 'Ministérios', 'Você agora faz parte do ministério ' || nome || '.');
  end if;
  return null;
end
$$;
revoke all on function uj.avisar_participacao() from public;

create trigger ministerio_participantes_avisar
  after insert or update of funcao on uj.ministerio_participantes
  for each row execute function uj.avisar_participacao();

-- Igual à de 0020; a notificação de ministério abre o ministério, enquanto ele estiver ativo
-- (a de líder, pela participação, enquanto ela existir).
create or replace function uj.alvo_da_notificacao(p_notificacao uuid) returns uuid
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select case n.recurso_tipo
             when 'aviso' then
               (select a.id from uj.avisos a
                 where a.id = n.recurso_id and a.comunidade_id = n.comunidade_id
                   and a.estado = 'publicado')
             when 'evento' then
               (select e.id from uj.eventos e
                 where e.id = n.recurso_id and e.comunidade_id = n.comunidade_id
                   and e.status <> 'rascunho')
             when 'inscricao' then
               (select e.id from uj.inscricoes i join uj.eventos e on e.id = i.evento_id
                 where i.id = n.recurso_id and e.comunidade_id = n.comunidade_id
                   and e.status <> 'rascunho')
             when 'ministerio' then
               (select m.id from uj.ministerios m
                 where m.id = n.recurso_id and m.comunidade_id = n.comunidade_id
                   and m.arquivado_em is null)
             when 'ministerio_lider' then
               (select m.id from uj.ministerio_participantes p
                  join uj.ministerios m on m.id = p.ministerio_id
                 where p.id = n.recurso_id and m.comunidade_id = n.comunidade_id
                   and m.arquivado_em is null)
           end
      from uj.notificacoes n
     where n.id = p_notificacao
       and n.conta_id = uj.conta_atual()
       and n.comunidade_id = any (uj.comunidades_da_caixa())
  $$;

-- ================================================================ "Quem quer ajudar" e o líder

-- O líder lê a linha de quem marcou uma área ligada a um ministério que ele lidera.
drop policy interesses_ler on uj.interesses;
create policy interesses_ler on uj.interesses for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_no_contexto()) >= 20
              or vinculo_id = (select uj.vinculo_da_conta_no_contexto())
              or ((select uj.nivel_no_contexto()) >= 10
                  and areas && (select uj.areas_que_lidero()))));

-- Igual à de 0033; o líder acompanha quem marcou área de um ministério dele (os demais: falso,
-- e a API responde 404, como para quem não marcou nada).
create or replace function uj.acompanhar_interesse(p_vinculo uuid, p_estado text) returns boolean
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  eu uuid := uj.vinculo_da_conta_no_contexto();
  organiza boolean := uj.nivel_gravavel_no_contexto() >= 20;
  minhas text[] := uj.areas_que_lidero();
  i uj.interesses;
begin
  if eu is null or uj.nivel_gravavel_no_contexto() < 10
     or (not organiza and cardinality(minhas) = 0) then
    raise exception 'sem permissao' using errcode = '42501';
  end if;
  if p_estado not in ('novo', 'vou_falar', 'conversamos') then
    raise exception 'estado invalido' using errcode = '23514';
  end if;
  select x.* into i from uj.interesses x
    join uj.vinculos v on v.id = x.vinculo_id and v.estado = 'ativo'
   where x.comunidade_id = uj.comunidade_atual() and x.vinculo_id = p_vinculo
     and (organiza or x.areas && minhas)
     for update of x;
  if not found then
    return false;
  end if;
  if i.acompanhamento = p_estado then
    return true;
  end if;
  update uj.interesses
     set acompanhamento = p_estado,
         acompanhado_por = case when p_estado = 'novo' then null else eu end,
         acompanhado_em = case when p_estado = 'novo' then null else now() end,
         fora_da_lista_em = null
   where id = i.id;
  if p_estado = 'vou_falar' then
    perform uj.enfileirar_notificacao(i.comunidade_id,
      (select conta_id from uj.vinculos where id = i.vinculo_id), 'interesses', 'interesse', i.id,
      'Sobre o seu interesse', 'A liderança viu seu interesse em ajudar e vai falar com você.');
  end if;
  return true;
end
$$;

-- Igual à de 0033; o líder limpa só quem ele vê.
create or replace function uj.limpar_interesses_atendidos(p_vinculos uuid[]) returns setof uuid
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  organiza boolean := uj.nivel_gravavel_no_contexto() >= 20;
  minhas text[] := uj.areas_que_lidero();
begin
  if uj.nivel_gravavel_no_contexto() < 10 or (not organiza and cardinality(minhas) = 0) then
    raise exception 'sem permissao' using errcode = '42501';
  end if;
  return query
    update uj.interesses x set fora_da_lista_em = now()
     where x.comunidade_id = uj.comunidade_atual() and x.vinculo_id = any (p_vinculos)
       and x.acompanhamento = 'conversamos' and x.fora_da_lista_em is null
       and (organiza or x.areas && minhas)
    returning x.vinculo_id;
end
$$;

-- Igual à de 0033; o aviso vai também aos líderes dos ministérios ligados às áreas NOVAS.
create or replace function uj.avisar_interesse_novo() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  r record;
  acrescentadas text[];
begin
  if cardinality(new.areas) = 0 then
    return null;
  end if;
  if tg_op = 'UPDATE' then
    acrescentadas := array(select x from unnest(new.areas) x where not x = any (old.areas));
  else
    acrescentadas := new.areas;
  end if;
  if cardinality(acrescentadas) = 0 then
    return null;
  end if;
  for r in select v.conta_id from uj.vinculos v
            where v.comunidade_id = new.comunidade_id and v.estado = 'ativo'
              and v.papel in ('organizador', 'admin') and v.id <> new.vinculo_id
           union
           select v.conta_id from uj.ministerio_participantes p
             join uj.ministerios m on m.id = p.ministerio_id and m.arquivado_em is null
             join uj.vinculos v on v.id = p.vinculo_id and v.estado = 'ativo'
            where p.comunidade_id = new.comunidade_id and p.funcao = 'lider'
              and m.areas && acrescentadas and v.id <> new.vinculo_id loop
    perform uj.enfileirar_notificacao(new.comunidade_id, r.conta_id, 'interesses', 'interesse',
      new.id, 'Quem quer ajudar', 'Uma pessoa marcou áreas em que quer ajudar. Toque para ver.');
  end loop;
  return null;
end
$$;

-- Igual à de 0033; o líder que recebeu o aviso vê o assunto enquanto ainda lidera um
-- ministério ligado a alguma área da pessoa.
create or replace function uj.interesse_da_notificacao(p_notificacao uuid)
  returns table (nome text, areas text[], para_mim boolean, quem_vai_falar text)
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    with n as (
      select n.* from uj.notificacoes n
       where n.id = p_notificacao and n.recurso_tipo = 'interesse'
         and n.conta_id = uj.conta_atual()
         and n.comunidade_id = any (uj.comunidades_da_caixa())
    )
    select case when a.estado = 'anonimizada' then 'Pessoa removida' else a.nome end,
           case when v.conta_id = n.conta_id or cardinality(i.areas_novas) = 0 then i.areas
                else i.areas_novas end,
           v.conta_id = n.conta_id,
           case when v.conta_id = n.conta_id and i.acompanhamento = 'vou_falar' then
             (select l.nome from uj.vinculos lv join uj.contas l on l.id = lv.conta_id
               where lv.id = i.acompanhado_por and lv.estado = 'ativo' and l.estado = 'ativa')
           end
      from n
      join uj.interesses i on i.id = n.recurso_id and i.comunidade_id = n.comunidade_id
      join uj.vinculos v on v.id = i.vinculo_id and v.estado = 'ativo'
      join uj.contas a on a.id = v.conta_id
     where v.conta_id = n.conta_id
        or exists (select 1 from uj.vinculos l
                    where l.conta_id = n.conta_id and l.comunidade_id = n.comunidade_id
                      and l.estado = 'ativo' and l.papel in ('organizador', 'admin'))
        or exists (select 1 from uj.vinculos l
                     join uj.ministerio_participantes p on p.vinculo_id = l.id and p.funcao = 'lider'
                     join uj.ministerios m on m.id = p.ministerio_id and m.arquivado_em is null
                    where l.conta_id = n.conta_id and l.comunidade_id = n.comunidade_id
                      and l.estado = 'ativo' and m.areas && i.areas)
  $$;

-- O líder (membro) não recebe a linha de nível 20 do log de interesses: ganha uma linha
-- só dele quando a mudança é de alguém com área de um ministério que ele lidera.
create function uj.registrar_mudanca_de_interesse_para_lideres() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  linha record;
  todas text[];
begin
  if tg_op = 'DELETE' then linha := old; else linha := new; end if;
  todas := linha.areas || case when tg_op = 'UPDATE' then old.areas else '{}'::text[] end;
  insert into uj.mudancas (comunidade_id, tabela, registro_id, operacao, nivel_minimo, conta_alvo)
    select distinct linha.comunidade_id, 'interesses', linha.id, left(tg_op, 1), 10, v.conta_id
      from uj.ministerio_participantes p
      join uj.ministerios m on m.id = p.ministerio_id and m.arquivado_em is null
      join uj.vinculos v on v.id = p.vinculo_id and v.estado = 'ativo' and v.papel = 'membro'
     where p.comunidade_id = linha.comunidade_id and p.funcao = 'lider'
       and m.areas && todas and v.id <> linha.vinculo_id;
  return null;
end
$$;
revoke all on function uj.registrar_mudanca_de_interesse_para_lideres() from public;

create trigger interesses_mudanca_para_lideres after insert or update or delete on uj.interesses
  for each row execute function uj.registrar_mudanca_de_interesse_para_lideres();

-- ================================================================ exportar meus dados

-- Igual à de 0032, com as participações em ministérios.
create or replace function uj.exportar_meus_dados() returns jsonb
  language plpgsql stable security definer
  set search_path = pg_catalog, uj
  as $$
declare
  eu uuid := uj.conta_atual();
  vs uuid[];
  r jsonb;
begin
  if eu is null or not exists (select 1 from uj.contas where id = eu and estado = 'ativa') then
    raise exception 'conta invalida' using errcode = 'UJ004';
  end if;
  select coalesce(array_agg(id), '{}') into vs from uj.vinculos where conta_id = eu;
  select jsonb_build_object(
    'conta', (select jsonb_build_object('id', a.id, 'nome', a.nome, 'email', a.email,
                'whatsapp', a.whatsapp, 'faixaEtaria', a.faixa_etaria,
                'emailVerificadoEm', a.email_verificado_em, 'doisFatores', a.totp_ativado_em is not null,
                'criador', a.plataforma_proprietario, 'criadoEm', a.criado_em,
                'foto', (select jsonb_build_object('tipo', f.tipo, 'bytes', octet_length(f.conteudo),
                           'atualizadaEm', f.atualizado_em)
                           from uj.fotos_contas f where f.conta_id = a.id))
                from uj.contas a where a.id = eu),
    'preferencias', jsonb_build_object(
      'conta', (select to_jsonb(p) - 'conta_id' from uj.preferencias_conta p where p.conta_id = eu),
      'notificacoes', coalesce((select jsonb_agg(jsonb_build_object('comunidadeId', p.comunidade_id,
                         'tipo', p.tipo, 'ativo', p.ativo)) from uj.preferencias_notificacao p
                         where p.conta_id = eu), '[]')),
    'consentimentos', coalesce((select jsonb_agg(jsonb_build_object('texto', c.texto_id,
                         'versao', c.versao, 'comunidadeId', c.comunidade_id, 'forma', c.forma,
                         'faixaEtaria', c.faixa_etaria, 'confirmacaoAdicional', c.confirmacao_adicional,
                         'concedidoEm', c.concedido_em, 'revogadoEm', c.revogado_em)
                         order by c.concedido_em) from uj.consentimentos c where c.conta_id = eu), '[]'),
    'comunidades', coalesce((select jsonb_agg(jsonb_build_object('vinculoId', v.id,
                         'comunidadeId', v.comunidade_id, 'comunidade', m.nome, 'papel', v.papel,
                         'estado', v.estado, 'designacoes', v.designacoes, 'desde', v.criado_em,
                         'removidoEm', v.removido_em) order by m.nome)
                         from uj.vinculos v join uj.comunidades m on m.id = v.comunidade_id
                        where v.conta_id = eu), '[]'),
    'ministerios', coalesce((select jsonb_agg(jsonb_build_object('comunidadeId', p.comunidade_id,
                         'ministerio', m.nome, 'funcao', p.funcao, 'desde', p.desde,
                         'arquivado', m.arquivado_em is not null) order by p.desde)
                         from uj.ministerio_participantes p
                         join uj.ministerios m on m.id = p.ministerio_id
                        where p.vinculo_id = any (vs)), '[]'),
    'escalas', coalesce((select jsonb_agg(jsonb_build_object('comunidadeId', a.comunidade_id,
                         'evento', e.titulo, 'inicio', e.inicio, 'etapa', t.titulo, 'funcao', a.funcao,
                         'estado', a.estado) order by e.inicio)
                         from uj.atribuicoes a join uj.eventos e on e.id = a.evento_id
                         left join uj.etapas t on t.id = a.etapa_id
                        where a.vinculo_id = any (vs)), '[]'),
    'substituicoes', coalesce((select jsonb_agg(jsonb_build_object('comunidadeId', s.comunidade_id,
                         'pedidaPorMim', s.pedida_por = any (vs), 'assumidaPorMim', s.assumida_por = any (vs),
                         'motivo', case when s.pedida_por = any (vs) then s.motivo end,
                         'estado', s.estado, 'criadoEm', s.criado_em, 'resolvidaEm', s.resolvida_em)
                         order by s.criado_em) from uj.substituicoes s
                        where s.pedida_por = any (vs) or s.assumida_por = any (vs)), '[]'),
    'disponibilidades', coalesce((select jsonb_agg(jsonb_build_object('comunidadeId', d.comunidade_id,
                         'data', d.data, 'disponivel', d.disponivel, 'observacao', d.observacao)
                         order by d.data) from uj.disponibilidades d where d.vinculo_id = any (vs)), '[]'),
    'interesses', coalesce((select jsonb_agg(jsonb_build_object('comunidadeId', x.comunidade_id,
                         'areas', x.areas, 'observacao', x.observacao, 'atualizadoEm', x.atualizado_em)
                         order by x.atualizado_em) from uj.interesses x where x.vinculo_id = any (vs)), '[]'),
    'inscricoes', coalesce((select jsonb_agg(jsonb_build_object('comunidadeId', i.comunidade_id,
                         'evento', e.titulo, 'inicio', e.inicio, 'estado', i.estado,
                         'criadoEm', i.criado_em, 'canceladaEm', i.cancelada_em)
                         order by i.criado_em) from uj.inscricoes i join uj.eventos e on e.id = i.evento_id
                        where i.vinculo_id = any (vs)), '[]'),
    'presencas', coalesce((select jsonb_agg(jsonb_build_object('comunidadeId', p.comunidade_id,
                         'evento', e.titulo, 'ocorridaEm', p.ocorrida_em, 'origem', p.origem)
                         order by p.ocorrida_em) from uj.presencas p join uj.eventos e on e.id = p.evento_id
                        where p.vinculo_id = any (vs)
                           or p.inscricao_id in (select id from uj.inscricoes where vinculo_id = any (vs))), '[]'),
    'pedidosDeOracao', coalesce((select jsonb_agg(jsonb_build_object('id', p.id,
                         'comunidadeId', p.comunidade_id, 'textoCifrado', encode(p.texto_cifrado, 'base64'),
                         'visibilidade', p.visibilidade, 'anonimo', p.anonimo, 'respondidoEm', p.respondido_em,
                         'criadoEm', p.criado_em,
                         'pessoasOrando', (select count(*) from uj.intercessoes i where i.pedido_id = p.id))
                         order by p.criado_em) from uj.pedidos_oracao p where p.autor_conta_id = eu), '[]'),
    'intercessoes', coalesce((select jsonb_agg(jsonb_build_object('comunidadeId', i.comunidade_id,
                         'pedidoId', i.pedido_id, 'criadoEm', i.criado_em) order by i.criado_em)
                         from uj.intercessoes i where i.conta_id = eu), '[]'),
    'sugestoes', coalesce((select jsonb_agg(jsonb_build_object('comunidadeId', s.comunidade_id,
                         'titulo', s.titulo, 'texto', s.texto, 'anonima', s.anonima, 'status', s.status,
                         'resposta', s.resposta, 'criadoEm', s.criado_em) order by s.criado_em)
                         from uj.sugestoes s where s.autor_conta_id = eu), '[]'),
    'avisos', coalesce((select jsonb_agg(jsonb_build_object('comunidadeId', x.comunidade_id,
                         'titulo', x.titulo, 'texto', x.texto, 'estado', x.estado, 'criadoEm', x.criado_em)
                         order by x.criado_em) from uj.avisos x where x.criado_por = eu), '[]'),
    'notasInternas', coalesce((select jsonb_agg(jsonb_build_object('comunidadeId', n.comunidade_id,
                         'evento', e.titulo, 'texto', n.texto, 'criadoEm', n.criado_em) order by n.criado_em)
                         from uj.notas_internas n join uj.eventos e on e.id = n.evento_id
                        where n.autor_conta_id = eu), '[]'),
    'denuncias', coalesce((select jsonb_agg(jsonb_build_object('comunidadeId', d.comunidade_id,
                         'tipo', d.recurso_tipo, 'motivo', d.motivo, 'detalhe', d.detalhe,
                         'estado', d.estado, 'criadoEm', d.criado_em) order by d.criado_em)
                         from uj.denuncias d where d.denunciante_conta_id = eu), '[]'),
    'sessoes', coalesce((select jsonb_agg(jsonb_build_object('aparelho', s.aparelho,
                         'plataforma', s.plataforma, 'criadoEm', s.criado_em, 'ultimoUso', s.ultimo_uso_em,
                         'revogadaEm', s.revogada_em) order by s.criado_em)
                         from uj.sessoes s where s.conta_id = eu and s.substituida_em is null), '[]'),
    'aparelhosDeNotificacao', coalesce((select jsonb_agg(jsonb_build_object('plataforma', p.plataforma,
                         'criadoEm', p.criado_em)) from uj.aparelhos_push p where p.conta_id = eu), '[]'),
    'auditoria', coalesce((select jsonb_agg(jsonb_build_object('momento', x.momento,
                         'comunidadeId', x.comunidade_id, 'acao', x.acao, 'recursoTipo', x.recurso_tipo)
                         order by x.momento) from uj.auditoria x where x.conta_id = eu), '[]')
  ) into r;
  return r;
end
$$;
