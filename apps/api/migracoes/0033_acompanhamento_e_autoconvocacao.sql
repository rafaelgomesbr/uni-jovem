-- 0033: acompanhamento de quem quer ajudar e autoconvocação confirmada (D86).
-- Segue o padrão do cabeçalho de 0001.
--
--   * ACOMPANHAMENTO: cada linha de `uj.interesses` ganha um estado em palavras
--     comuns ("novo", "vou_falar", "conversamos"), quem da liderança assumiu e
--     quando, e a marca de "tirado da lista" (Limpar a lista). Nada disso apaga o
--     que a pessoa marcou: ela continua vendo os interesses dela.
--   * Só a liderança (nível 20 ou mais, comunidade gravável) muda o
--     acompanhamento, e só por funções `security definer` que conferem o nível e
--     a comunidade do contexto: a pessoa não ganha permissão de coluna nova, e a
--     RLS de 0032 fica como está (membro segue gravando só áreas e recado da
--     própria linha).
--   * VOLTA COMO NOVO: quando a pessoa acrescenta uma área, o gatilho de antes da
--     gravação devolve a linha a "novo" e à lista, e guarda em `areas_novas` o que
--     ela acrescentou desde a última vez que a liderança mexeu. Tirar área não
--     mexe no acompanhamento.
--   * NOTIFICAÇÕES (tipo novo `interesses`, com preferência própria):
--       - à liderança ativa (organizador e admin), quando a pessoa ACRESCENTA
--         área. A deduplicação de 1 h de `uj.enfileirar_notificacao` (por conta e
--         recurso) faz uma notificação por pessoa por hora; quem marcou não recebe
--         a própria;
--       - à pessoa, quando alguém da liderança marca "Vou falar com a pessoa".
--     O texto do aparelho é genérico (NOT-02, como o pedido de entrada em 0022:
--     nem nome nem área na tela bloqueada). Dentro do app, o sino mostra o
--     assunto ("Ana quer ajudar em Cozinha e Música: tocar") lido na hora por
--     `uj.interesse_da_notificacao`, só para quem ainda pode ver.
--   * AUTOCONVOCAÇÃO: quem tem nível 20 ou mais e convoca a si mesmo (convocar
--     uma pessoa, em lote, copiar o encontro com a própria equipe) já nasce
--     "confirmada": não fica "aguardando resposta" nem recebe aviso. Membro
--     comum não convoca ninguém (a matriz exige organizador), então continua com
--     o fluxo de sempre. Ao publicar o rascunho, só quem ainda não respondeu é
--     avisado.

-- ================================================================ acompanhamento

alter table uj.interesses
  add column acompanhamento text not null default 'novo'
    check (acompanhamento in ('novo', 'vou_falar', 'conversamos')),
  add column acompanhado_por uuid references uj.vinculos (id) on delete set null,
  add column acompanhado_em timestamptz,
  add column fora_da_lista_em timestamptz,
  add column areas_novas text[] not null default '{}' check (cardinality(areas_novas) <= 40),
  add constraint interesses_fora_da_lista_atendido
    check (fora_da_lista_em is null or acompanhamento = 'conversamos');
create index interesses_acompanhado_por on uj.interesses (acompanhado_por);

-- Quem já tinha marcado antes desta migração aparece como novo, com tudo o que marcou.
update uj.interesses set areas_novas = areas;

create function uj.interesses_antes_de_gravar() returns trigger
  language plpgsql
  set search_path = pg_catalog, uj
  as $$
declare
  acrescentadas text[];
begin
  if tg_op = 'INSERT' then
    new.acompanhamento := 'novo';
    new.acompanhado_por := null;
    new.acompanhado_em := null;
    new.fora_da_lista_em := null;
    new.areas_novas := new.areas;
    return new;
  end if;
  if new.areas is not distinct from old.areas then
    return new;
  end if;
  acrescentadas := array(select x from unnest(new.areas) x where not x = any (old.areas));
  if cardinality(acrescentadas) > 0 then
    -- Enquanto ninguém da liderança mexeu, as novidades se somam ("Cozinha e Música").
    new.areas_novas := array(
      select distinct x
        from unnest(case when old.acompanhamento = 'novo' and old.fora_da_lista_em is null
                         then old.areas_novas else '{}'::text[] end || acrescentadas) x
       where x = any (new.areas));
    new.acompanhamento := 'novo';
    new.acompanhado_por := null;
    new.acompanhado_em := null;
    new.fora_da_lista_em := null;
  else
    new.areas_novas := array(select x from unnest(old.areas_novas) x where x = any (new.areas));
  end if;
  return new;
end
$$;
revoke all on function uj.interesses_antes_de_gravar() from public;

create trigger interesses_antes_de_gravar before insert or update on uj.interesses
  for each row execute function uj.interesses_antes_de_gravar();

-- "Novo", "Vou falar com a pessoa" ou "Já conversamos". Falso: a pessoa não tem
-- interesse marcado nesta comunidade (ou não é dela): a API responde 404.
create function uj.acompanhar_interesse(p_vinculo uuid, p_estado text) returns boolean
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  eu uuid := uj.vinculo_da_conta_no_contexto();
  i uj.interesses;
begin
  if uj.nivel_gravavel_no_contexto() < 20 or eu is null then
    raise exception 'sem permissao' using errcode = '42501';
  end if;
  if p_estado not in ('novo', 'vou_falar', 'conversamos') then
    raise exception 'estado invalido' using errcode = '23514';
  end if;
  select x.* into i from uj.interesses x
    join uj.vinculos v on v.id = x.vinculo_id and v.estado = 'ativo'
   where x.comunidade_id = uj.comunidade_atual() and x.vinculo_id = p_vinculo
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

-- "Limpar a lista": tira da lista quem a liderança marcou "Já conversamos", entre
-- os vínculos que a tela mostrava. Devolve quem saiu.
create function uj.limpar_interesses_atendidos(p_vinculos uuid[]) returns setof uuid
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
begin
  if uj.nivel_gravavel_no_contexto() < 20 then
    raise exception 'sem permissao' using errcode = '42501';
  end if;
  return query
    update uj.interesses x set fora_da_lista_em = now()
     where x.comunidade_id = uj.comunidade_atual() and x.vinculo_id = any (p_vinculos)
       and x.acompanhamento = 'conversamos' and x.fora_da_lista_em is null
    returning x.vinculo_id;
end
$$;

-- ================================================================ notificações

alter table uj.notificacoes drop constraint notificacoes_tipo_check;
alter table uj.notificacoes add constraint notificacoes_tipo_check
  check (tipo in ('eventos', 'escalas', 'inscricoes', 'tarefas', 'substituicoes',
                  'alteracoes_importantes', 'avisos', 'pedido_de_entrada', 'pedido_decidido',
                  'interesses'));
alter table uj.preferencias_notificacao drop constraint preferencias_notificacao_tipo_check;
alter table uj.preferencias_notificacao add constraint preferencias_notificacao_tipo_check
  check (tipo in ('todos', 'eventos', 'escalas', 'inscricoes', 'tarefas', 'substituicoes',
                  'alteracoes_importantes', 'avisos', 'interesses'));

-- A pessoa acrescentou área: avisa a liderança ativa, menos ela mesma.
create function uj.avisar_interesse_novo() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  r record;
begin
  if cardinality(new.areas) = 0 then
    return null;
  end if;
  if tg_op = 'UPDATE'
     and not exists (select 1 from unnest(new.areas) x where not x = any (old.areas)) then
    return null;
  end if;
  for r in select v.conta_id from uj.vinculos v
            where v.comunidade_id = new.comunidade_id and v.estado = 'ativo'
              and v.papel in ('organizador', 'admin') and v.id <> new.vinculo_id loop
    perform uj.enfileirar_notificacao(new.comunidade_id, r.conta_id, 'interesses', 'interesse',
      new.id, 'Quem quer ajudar', 'Uma pessoa marcou áreas em que quer ajudar. Toque para ver.');
  end loop;
  return null;
end
$$;
revoke all on function uj.avisar_interesse_novo() from public;

create trigger interesses_avisar after insert or update of areas on uj.interesses
  for each row execute function uj.avisar_interesse_novo();

-- O assunto da notificação de interesse, para o sino (só dentro do app). Para a
-- liderança: o nome da pessoa e as áreas novas, enquanto quem lê ainda organiza
-- a comunidade. Para a própria pessoa: as áreas dela e quem vai falar com ela.
-- Nada quando a linha sumiu (a pessoa desmarcou tudo ou saiu).
create function uj.interesse_da_notificacao(p_notificacao uuid)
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
  $$;

revoke all on function uj.acompanhar_interesse(uuid, text), uj.limpar_interesses_atendidos(uuid[]),
  uj.interesse_da_notificacao(uuid) from public;
grant execute on function uj.acompanhar_interesse(uuid, text), uj.limpar_interesses_atendidos(uuid[]),
  uj.interesse_da_notificacao(uuid) to uj_api;

-- ================================================================ autoconvocação

-- Quem organiza e convoca a si mesmo já está confirmado (vale para toda forma de
-- convocar, porque todas gravam aqui). Sem contexto (rotinas, semente), nada muda.
create function uj.confirmar_autoconvocacao() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
begin
  if new.estado = 'pendente'
     and (tg_op = 'INSERT' or new.vinculo_id is distinct from old.vinculo_id)
     and new.vinculo_id = uj.vinculo_da_conta_no_contexto()
     and uj.nivel_gravavel_no_contexto() >= 20 then
    new.estado := 'confirmada';
  end if;
  return new;
end
$$;
revoke all on function uj.confirmar_autoconvocacao() from public;

create trigger atribuicoes_autoconvocacao before insert or update of vinculo_id on uj.atribuicoes
  for each row execute function uj.confirmar_autoconvocacao();

-- Igual à de 0025; ao publicar, só quem ainda não respondeu recebe "Nova convocação"
-- (quem se convocou já está confirmado e não precisa responder nada).
create or replace function uj.notificar_evento() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  r record;
begin
  if new.status is not distinct from old.status then
    return null;
  end if;
  if new.status in ('cancelado', 'adiado') and old.status <> 'rascunho' then
    for r in select conta_id from uj.contas_do_evento(new.id) loop
      perform uj.enfileirar_notificacao(new.comunidade_id, r.conta_id, 'alteracoes_importantes',
        'evento', new.id,
        case new.status when 'cancelado' then 'Encontro cancelado' else 'Encontro adiado' end,
        case new.status
          when 'cancelado' then 'Um encontro de que você participa foi cancelado. Abra o app para ver o motivo.'
          else 'Um encontro de que você participa foi adiado. Abra o app para ver os detalhes.' end);
    end loop;
  elsif new.status = 'publicado' and old.status = 'rascunho' and new.inicio > now() then
    -- Convocações feitas no rascunho só são anunciadas quando o encontro é publicado.
    for r in select a.id, v.conta_id from uj.atribuicoes a join uj.vinculos v on v.id = a.vinculo_id
              where a.evento_id = new.id and a.estado = 'pendente' loop
      perform uj.enfileirar_notificacao(new.comunidade_id, r.conta_id, 'escalas', 'atribuicao', r.id,
        'Nova convocação', 'Você foi convocado para servir. Abra o app para responder.');
    end loop;
  end if;
  return null;
end
$$;

-- Igual à de 0023; convocação que já nasce confirmada não pede resposta a ninguém.
create or replace function uj.notificar_atribuicao() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
begin
  if (tg_op = 'INSERT' or new.vinculo_id <> old.vinculo_id)
     and new.estado = 'pendente'
     and exists (select 1 from uj.eventos e
                  where e.id = new.evento_id and e.status = 'publicado' and e.inicio > now()) then
    perform uj.enfileirar_notificacao(new.comunidade_id,
      (select conta_id from uj.vinculos where id = new.vinculo_id), 'escalas', 'atribuicao', new.id,
      'Nova convocação', 'Você foi convocado para servir. Abra o app para responder.');
  end if;
  return null;
end
$$;
