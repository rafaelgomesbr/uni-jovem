-- Revisão independente dos Ministérios (ADR 0010, D89 a D92), 30/11/2026. As migrações 0036 e
-- 0037 ficam como estão; o que a revisão achou entra aqui:
--
--   * PDF da música: quem lidera algum ministério grava, troca e tira o PDF da música que ele
--     mesmo cadastrou (a organização, de qualquer música, como antes).
--   * Repetição que troca de ministério: um aviso só por repetição (não um por data). A API
--     marca a troca na transação, o gatilho por encontro se cala, e a função daqui avisa uma vez,
--     apontando para a próxima data com gente convocada.
--   * Excluir a repetição: a contagem das datas que sobram não depende do que a RLS mostra.
--   * Desativado com liderança guardada: tirar a liderança vale com o vínculo em qualquer estado
--     (senão a pessoa voltaria líder ao ser reativada, sem ninguém ver).
--   * "Ficou sem líder": a organização é avisada sempre que o último líder ativo deixa de ser
--     líder (saiu, foi tirado, perdeu a liderança, foi desativado ou removido), menos quem fez.
--   * Inscrições: o líder não lê mais a linha inteira. Ele passa por uma função que já devolve o
--     telefone mascarado e sem e-mail; a política de linha volta à de 0008.
--   * "Quero participar" de novo: a pessoa lembra a liderança das áreas que já marcou, no máximo
--     uma vez a cada 24 h por área (`uj.lembrar_interesse`).
--   * Texto de pedido de oração não passa por nada disto.

-- ================================================================ 1. PDF da música do líder

-- Somada (OR) à política de 0029, que continua dando tudo à organização. O líder só alcança a
-- linha do PDF de música que ele mesmo cadastrou (`criado_por`), e só enquanto lidera.
create policy musica_pdfs_gravar_lider on uj.musica_pdfs for all to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and (select uj.nivel_gravavel_no_contexto()) >= 10
         and cardinality((select uj.ministerios_que_lidero())) > 0
         and exists (select 1 from uj.musicas m
                      where m.id = musica_pdfs.musica_id
                        and m.comunidade_id = musica_pdfs.comunidade_id
                        and m.criado_por = (select uj.conta_atual())))
  with check (comunidade_id = (select uj.comunidade_atual())
              and (select uj.nivel_gravavel_no_contexto()) >= 10
              and cardinality((select uj.ministerios_que_lidero())) > 0
              and exists (select 1 from uj.musicas m
                           where m.id = musica_pdfs.musica_id
                             and m.comunidade_id = musica_pdfs.comunidade_id
                             and m.criado_por = (select uj.conta_atual())));

-- ================================================================ 4. troca de ministério da repetição

-- Igual à de 0037, mas calada para as datas de uma repetição enquanto a API troca o ministério da
-- repetição inteira (`app.serie_em_troca_de_ministerio`): sem isso, cada data gerava um aviso. O
-- aviso único sai de `uj.avisar_troca_de_ministerio_da_serie`. A marca só cala aviso (não dá
-- acesso a nada), e a API a limpa logo depois das gravações.
create or replace function uj.avisar_encontro_que_mudou_de_ministerio() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  r record;
  nome text;
begin
  if new.ministerio_id is null or new.ministerio_id is not distinct from old.ministerio_id
     or new.status not in ('rascunho', 'publicado', 'adiado')
     or new.inicio + make_interval(mins => new.duracao_min) <= now()
     or not exists (select 1 from uj.atribuicoes a
                     where a.evento_id = new.id and a.estado <> 'recusada') then
    return null;
  end if;
  if new.serie_id is not null
     and current_setting('app.serie_em_troca_de_ministerio', true) = 'sim' then
    return null;
  end if;
  select m.nome into nome from uj.ministerios m where m.id = new.ministerio_id;
  for r in select l.conta_id from uj.lideres_ativos(array[new.ministerio_id]) l loop
    perform uj.enfileirar_notificacao(new.comunidade_id, r.conta_id, 'ministerios', 'evento',
      new.id, 'Ministérios',
      'Um encontro com pessoas convocadas passou para o ministério ' || nome || '.');
  end loop;
  return null;
end
$$;
revoke all on function uj.avisar_encontro_que_mudou_de_ministerio() from public;

-- Um aviso por líder do ministério de destino, quando alguma data futura da repetição (a partir
-- de `p_desde`) tem gente convocada; o recurso é a próxima dessas datas. Só quem pode gravar a
-- repetição no ministério de destino chama (a organização ou quem o lidera).
create function uj.avisar_troca_de_ministerio_da_serie(p_series uuid[], p_ministerio uuid,
                                                       p_desde timestamptz) returns void
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  alvo uuid;
  nome text;
  r record;
begin
  if p_ministerio is null then
    return;
  end if;
  if not (uj.nivel_gravavel_no_contexto() >= 20
          or (uj.nivel_gravavel_no_contexto() >= 10
              and p_ministerio = any (uj.ministerios_que_lidero()))) then
    raise exception 'sem permissao' using errcode = '42501';
  end if;
  select e.id into alvo
    from uj.eventos e
   where e.serie_id = any (p_series) and e.comunidade_id = uj.comunidade_atual()
     and e.ministerio_id = p_ministerio and e.ocorrencia_original >= p_desde
     and e.status in ('rascunho', 'publicado', 'adiado')
     and e.inicio + make_interval(mins => e.duracao_min) > now()
     and exists (select 1 from uj.atribuicoes a
                  where a.evento_id = e.id and a.estado <> 'recusada')
   order by e.inicio
   limit 1;
  if alvo is null then
    return;
  end if;
  select m.nome into nome from uj.ministerios m
   where m.id = p_ministerio and m.comunidade_id = uj.comunidade_atual();
  for r in select l.conta_id from uj.lideres_ativos(array[p_ministerio]) l loop
    perform uj.enfileirar_notificacao(uj.comunidade_atual(), r.conta_id, 'ministerios', 'evento',
      alvo, 'Ministérios',
      'Um encontro que se repete, com pessoas convocadas, passou para o ministério ' || nome || '.');
  end loop;
end
$$;
revoke all on function uj.avisar_troca_de_ministerio_da_serie(uuid[], uuid, timestamptz) from public;
grant execute on function uj.avisar_troca_de_ministerio_da_serie(uuid[], uuid, timestamptz)
  to uj_api;

-- ================================================================ 8. excluir a repetição

-- Quantas datas da repetição sobram, publicadas e em rascunho, contando também as que a RLS
-- esconde de quem chama (a data passada avulsa para outro ministério). Sem esta contagem, o líder
-- via zero e a exclusão estourava a chave estrangeira. Só números, só da comunidade do contexto.
create function uj.ocorrencias_restantes_da_serie(p_serie uuid)
  returns table (publicadas int, rascunhos int)
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select count(*) filter (where e.status <> 'rascunho')::int,
           count(*) filter (where e.status = 'rascunho')::int
      from uj.eventos e
     where e.serie_id = p_serie
       and e.comunidade_id = uj.comunidade_atual()
       and uj.nivel_no_contexto() >= 10
  $$;
revoke all on function uj.ocorrencias_restantes_da_serie(uuid) from public;
grant execute on function uj.ocorrencias_restantes_da_serie(uuid) to uj_api;

-- ================================================================ 5. liderança guardada

-- Igual à de 0035, com uma exceção: tirar a liderança (líder vira membro) vale com o vínculo em
-- qualquer estado. A participação de quem foi desativado fica guardada (0037); sem a exceção, a
-- organização não conseguia tirar a liderança dela, e a pessoa voltava líder ao ser reativada.
create or replace function uj.guardar_participante() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  m uj.ministerios;
  so_tira_lideranca boolean := tg_op = 'UPDATE' and new.vinculo_id = old.vinculo_id
                               and old.funcao = 'lider' and new.funcao = 'membro';
begin
  select * into m from uj.ministerios where id = new.ministerio_id;
  if not found or m.comunidade_id <> new.comunidade_id then
    raise exception 'ministerio de outra comunidade' using errcode = '23503';
  end if;
  if not exists (select 1 from uj.vinculos
                  where id = new.vinculo_id and comunidade_id = new.comunidade_id
                    and (estado = 'ativo' or so_tira_lideranca)) then
    raise exception 'vinculo de outra comunidade ou inativo' using errcode = '23503';
  end if;
  if m.arquivado_em is not null and (tg_op = 'INSERT' or new.funcao = 'lider') then
    raise exception 'ministerio arquivado' using errcode = 'UJ111';
  end if;
  return new;
end
$$;
revoke all on function uj.guardar_participante() from public;

-- ================================================================ 12. ficou sem líder

-- A organização (menos quem causou, que a fila já pula, e menos a própria pessoa) fica sabendo
-- que o ministério ativo ficou sem nenhum líder ativo, para nomear outro.
create function uj.avisar_ministerio_sem_lider(p_ministerio uuid, p_vinculo uuid) returns void
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  m uj.ministerios;
  r record;
begin
  select * into m from uj.ministerios where id = p_ministerio;
  if m.id is null or m.arquivado_em is not null then
    return;
  end if;
  if exists (select 1 from uj.lideres_ativos(array[m.id]) l where l.vinculo_id <> p_vinculo) then
    return;
  end if;
  for r in select v.conta_id from uj.vinculos v
            where v.comunidade_id = m.comunidade_id and v.estado = 'ativo'
              and v.papel in ('organizador', 'admin') and v.id <> p_vinculo loop
    perform uj.enfileirar_notificacao(m.comunidade_id, r.conta_id, 'ministerios', 'ministerio',
      m.id, 'Ministérios', 'O ministério ' || m.nome || ' ficou sem líder.');
  end loop;
end
$$;
revoke all on function uj.avisar_ministerio_sem_lider(uuid, uuid) from public;

-- Igual à de 0037, mas "ficou sem líder" sai em toda saída de líder ativo (por conta própria ou
-- tirado por outra pessoa). Quem já não estava ativo (desativado, removido, saiu da comunidade)
-- não conta aqui: o gatilho de `uj.vinculos` abaixo avisou quando o vínculo deixou de ser ativo.
create or replace function uj.avisar_saida_do_ministerio() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  m uj.ministerios;
  pessoa uj.vinculos;
begin
  select * into m from uj.ministerios where id = old.ministerio_id;
  select * into pessoa from uj.vinculos where id = old.vinculo_id;
  -- Comunidade ou ministério sendo apagados: nada a avisar.
  if m.id is null or pessoa.id is null then
    return null;
  end if;
  if pessoa.estado = 'ativo' and pessoa.conta_id is distinct from uj.conta_atual() then
    -- Recurso novo a cada vez: a deduplicação de 1 h da fila não engole a saída logo depois
    -- da entrada ("Você agora faz parte"). Sem destino no app (ela não está mais lá).
    perform uj.enfileirar_notificacao(old.comunidade_id, pessoa.conta_id, 'ministerios',
      'ministerio_saida', gen_random_uuid(), 'Ministérios',
      'Você não faz mais parte do ministério ' || m.nome || '.');
  end if;
  if old.funcao = 'lider' and pessoa.estado = 'ativo' then
    perform uj.avisar_ministerio_sem_lider(m.id, old.vinculo_id);
  end if;
  return null;
end
$$;
revoke all on function uj.avisar_saida_do_ministerio() from public;

-- Igual à de 0037 (recurso próprio para "Você não é mais líder"), e a organização fica sabendo se
-- era o último líder ativo. Liderança guardada de quem está desativado não conta (já não valia).
create or replace function uj.avisar_lideranca_retirada() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  nome text;
  conta uuid;
begin
  if not (old.funcao = 'lider' and new.funcao = 'membro') then
    return null;
  end if;
  select m.nome into nome from uj.ministerios m where m.id = new.ministerio_id;
  select v.conta_id into conta from uj.vinculos v where v.id = new.vinculo_id and v.estado = 'ativo';
  if conta is null then
    return null;
  end if;
  perform uj.enfileirar_notificacao(new.comunidade_id, conta,
    'ministerios', 'ministerio_saida', gen_random_uuid(), 'Ministérios',
    'Você não é mais líder do ministério ' || nome || '.');
  perform uj.avisar_ministerio_sem_lider(new.ministerio_id, new.vinculo_id);
  return null;
end
$$;
revoke all on function uj.avisar_lideranca_retirada() from public;

-- O vínculo deixa de ser ativo (desativado, removido, saiu): cada ministério que ele liderava e
-- que fica sem líder ativo avisa a organização. O nome começa antes de "vinculos_sem_ministerios"
-- (gatilhos AFTER disparam em ordem de nome): a participação ainda existe quando este roda.
create function uj.avisar_lideranca_do_vinculo_inativo() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  r record;
begin
  for r in select p.ministerio_id from uj.ministerio_participantes p
            where p.vinculo_id = new.id and p.funcao = 'lider' loop
    perform uj.avisar_ministerio_sem_lider(r.ministerio_id, new.id);
  end loop;
  return null;
end
$$;
revoke all on function uj.avisar_lideranca_do_vinculo_inativo() from public;

create trigger vinculos_avisar_ministerios_sem_lider after update of estado on uj.vinculos
  for each row when (old.estado = 'ativo' and new.estado <> 'ativo')
  execute function uj.avisar_lideranca_do_vinculo_inativo();

-- ================================================================ 10. inscrições e o líder

-- A linha inteira (com e-mail e telefone de quem se inscreveu pelo link público) volta a ser só da
-- organização e da própria pessoa, como em 0008. O líder lê pela função abaixo.
drop policy inscricoes_ler on uj.inscricoes;
create policy inscricoes_ler on uj.inscricoes for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_no_contexto()) >= 20
              or vinculo_id = (select uj.vinculo_da_conta_no_contexto())));

-- As inscrições de um encontro para quem o conduz (a organização ou o líder do ministério dele),
-- já sem contato: telefone mascarado (os 4 últimos dígitos, como `mascararTelefone` da API) e
-- e-mail nulo. Para conduzir o encontro e fazer o check-in, o nome e o código bastam.
create function uj.inscricoes_do_encontro(p_evento uuid)
  returns table (id uuid, evento_id uuid, origem text, vinculo_id uuid, nome text, telefone text,
                 email text, estado text, codigo_checkin text, criado_em timestamptz,
                 promovida_em timestamptz)
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select i.id, i.evento_id, i.origem, i.vinculo_id, i.nome,
           case when i.telefone is null then null else '•••• ' || right(i.telefone, 4) end,
           null::text, i.estado, i.codigo_checkin, i.criado_em, i.promovida_em
      from uj.inscricoes i
     where i.evento_id = p_evento
       and i.comunidade_id = uj.comunidade_atual()
       and (uj.nivel_no_contexto() >= 20
            or (uj.nivel_no_contexto() >= 10 and uj.lidera_ministerio_do_evento(p_evento)))
  $$;
revoke all on function uj.inscricoes_do_encontro(uuid) from public;
grant execute on function uj.inscricoes_do_encontro(uuid) to uj_api;

-- ================================================================ 11. lembrar a liderança

-- Quando a liderança foi avisada pela última vez de cada área da pessoa (a área e o instante). Serve
-- só ao limite de um aviso por pessoa e área a cada 24 h; nenhum papel lê ou grava direto.
alter table uj.interesses
  add column avisos_por_area jsonb not null default '{}'
    check (jsonb_typeof(avisos_por_area) = 'object');

-- Igual à de 0033, e cada área acrescentada (que já avisa a liderança) conta como avisada agora.
create or replace function uj.interesses_antes_de_gravar() returns trigger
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
    new.avisos_por_area := coalesce((select jsonb_object_agg(a, now()) from unnest(new.areas) a),
                                    '{}');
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
    new.avisos_por_area := old.avisos_por_area
                           || (select jsonb_object_agg(a, now()) from unnest(acrescentadas) a);
  else
    new.areas_novas := array(select x from unnest(old.areas_novas) x where x = any (new.areas));
  end if;
  return new;
end
$$;
revoke all on function uj.interesses_antes_de_gravar() from public;

-- "Quero participar" numa área que a pessoa já tinha marcado: o acompanhamento volta a "Novo"
-- (e à lista) e a liderança recebe o MESMO aviso de quando ela marca área nova (de 0034:
-- organização e líderes dos ministérios ligados às áreas). Só as áreas da própria pessoa, e cada
-- área no máximo uma vez a cada 24 h. Falso: nada a avisar (sem interesse, área que ela não
-- marcou ou avisada há menos de 24 h). O recado livre (`observacao`) nunca vai no aviso.
create function uj.lembrar_interesse(p_areas text[]) returns boolean
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  eu uuid := uj.vinculo_da_conta_no_contexto();
  i uj.interesses;
  lembradas text[];
  r record;
begin
  if eu is null or uj.nivel_gravavel_no_contexto() < 10 then
    raise exception 'sem permissao' using errcode = '42501';
  end if;
  select x.* into i from uj.interesses x
   where x.comunidade_id = uj.comunidade_atual() and x.vinculo_id = eu
     for update;
  if not found then
    return false;
  end if;
  lembradas := array(
    select distinct a from unnest(p_areas) a
     where a = any (i.areas)
       and coalesce((i.avisos_por_area ->> a)::timestamptz, '-infinity'::timestamptz)
           <= now() - interval '24 hours');
  if cardinality(lembradas) = 0 then
    return false;
  end if;
  update uj.interesses x
     set acompanhamento = 'novo', acompanhado_por = null, acompanhado_em = null,
         fora_da_lista_em = null,
         areas_novas = array(
           select distinct a
             from unnest(case when i.acompanhamento = 'novo' and i.fora_da_lista_em is null
                              then i.areas_novas else '{}'::text[] end || lembradas) a
            where a = any (i.areas)),
         avisos_por_area = i.avisos_por_area
                           || (select jsonb_object_agg(a, now()) from unnest(lembradas) a)
   where x.id = i.id;
  for r in select v.conta_id from uj.vinculos v
            where v.comunidade_id = i.comunidade_id and v.estado = 'ativo'
              and v.papel in ('organizador', 'admin') and v.id <> i.vinculo_id
           union
           select v.conta_id from uj.ministerio_participantes p
             join uj.ministerios m on m.id = p.ministerio_id and m.arquivado_em is null
             join uj.vinculos v on v.id = p.vinculo_id and v.estado = 'ativo'
            where p.comunidade_id = i.comunidade_id and p.funcao = 'lider'
              and m.areas && lembradas and v.id <> i.vinculo_id loop
    perform uj.enfileirar_notificacao(i.comunidade_id, r.conta_id, 'interesses', 'interesse',
      i.id, 'Quem quer ajudar', 'Uma pessoa marcou áreas em que quer ajudar. Toque para ver.');
  end loop;
  return true;
end
$$;
revoke all on function uj.lembrar_interesse(text[]) from public;
grant execute on function uj.lembrar_interesse(text[]) to uj_api;
