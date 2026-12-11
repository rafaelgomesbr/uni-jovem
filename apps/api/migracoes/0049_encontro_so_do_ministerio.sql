-- Encontro visto só pelo ministério (ADR 0014, D117), 11/12/2026.
--
-- Até a 0047, o ministério dizia quem CUIDA do encontro, e a igreja inteira continuava vendo. O
-- dono pediu para escolher quem vê: `so_ministerio` é essa escolha, por encontro e por repetição.
-- O padrão continua "toda a igreja". Com ele ligado, veem: as pessoas do ministério, quem foi
-- convocado, se inscreveu, recebeu um pedido de troca ou ficou com uma tarefa, e a organização (admin e organizador, como sempre).

alter table uj.eventos add column so_ministerio boolean not null default false;
alter table uj.series add column so_ministerio boolean not null default false;

grant insert (so_ministerio), update (so_ministerio) on uj.eventos, uj.series to uj_api;

-- Sem ministério não há a quem restringir, e encontro aberto ao público é de todos: nos dois casos a
-- marca cai sozinha (passar o encontro para o Geral, por exemplo). O nome começa com "z" para rodar
-- depois dos gatilhos que preenchem o ministério.
create function uj.ajustar_so_ministerio() returns trigger
  language plpgsql
  set search_path = pg_catalog, uj
  as $$
begin
  if new.ministerio_id is null or new.visibilidade = 'publica' then
    new.so_ministerio := false;
  end if;
  return new;
end
$$;
revoke all on function uj.ajustar_so_ministerio() from public;

create trigger z_eventos_so_ministerio before insert or update on uj.eventos
  for each row execute function uj.ajustar_so_ministerio();
create trigger z_series_so_ministerio before insert or update on uj.series
  for each row execute function uj.ajustar_so_ministerio();

-- A pessoa do contexto está entre as que veem um encontro restrito? Recebe o ministério junto com o
-- id para a política de `uj.eventos` não ler a própria tabela. Ministério arquivado continua valendo:
-- arquivar não pode sumir com o encontro da agenda de quem já o via.
create function uj.sou_do_encontro_restrito(p_evento uuid, p_ministerio uuid) returns boolean
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select exists (select 1 from uj.ministerio_participantes p
                    where p.ministerio_id = p_ministerio
                      and p.vinculo_id = uj.vinculo_da_conta_no_contexto())
        or exists (select 1 from uj.atribuicoes a
                    where a.evento_id = p_evento
                      and a.vinculo_id = uj.vinculo_da_conta_no_contexto())
        or exists (select 1 from uj.inscricoes i
                    where i.evento_id = p_evento and i.estado <> 'cancelada'
                      and i.vinculo_id = uj.vinculo_da_conta_no_contexto())
        -- Pedido de troca dirigido a ela: precisa ver o encontro para responder.
        or exists (select 1 from uj.substituicoes s
                     join uj.atribuicoes a on a.id = s.atribuicao_id
                    where a.evento_id = p_evento and s.estado = 'aberta'
                      and s.para_vinculo_id = uj.vinculo_da_conta_no_contexto())
        -- Ficou com uma tarefa, um material ou um item da lista: precisa ver onde.
        or exists (select 1 from uj.tarefas t
                    where t.evento_id = p_evento
                      and t.responsavel_vinculo_id = uj.vinculo_da_conta_no_contexto())
        or exists (select 1 from uj.materiais t
                    where t.evento_id = p_evento
                      and t.responsavel_vinculo_id = uj.vinculo_da_conta_no_contexto())
        or exists (select 1 from uj.checklist_itens t
                    where t.evento_id = p_evento
                      and t.responsavel_vinculo_id = uj.vinculo_da_conta_no_contexto())
  $$;
revoke all on function uj.sou_do_encontro_restrito(uuid, uuid) from public;
grant execute on function uj.sou_do_encontro_restrito(uuid, uuid) to uj_api;

drop policy eventos_ler on uj.eventos;
create policy eventos_ler on uj.eventos for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_no_contexto()) >= 20
              or ((select uj.nivel_no_contexto()) >= 10
                  and ((status <> 'rascunho'
                        and (not so_ministerio or uj.sou_do_encontro_restrito(id, ministerio_id)))
                       or ministerio_id = any ((select uj.ministerios_que_lidero())::uuid[])))));

-- As tabelas filhas (etapas, escala, tarefas, materiais, checklist, anexos, ao vivo, repertório) já
-- perguntam aqui: a restrição vale para todas de uma vez.
create or replace function uj.evento_visivel_para_membro(p_evento uuid) returns boolean
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select exists (select 1 from uj.eventos e
                    where e.id = p_evento and e.status <> 'rascunho'
                      and (not e.so_ministerio
                           or uj.sou_do_encontro_restrito(e.id, e.ministerio_id)))
  $$;

-- Funções que leem o encontro por conta própria: quem não vê o encontro não se inscreve nele nem
-- assume escala dele, e a resposta é a mesma de um encontro que não existe.

create or replace function uj.inscrever_membro(p_evento uuid)
  returns table (inscricao_id uuid, estado text, codigo_checkin text)
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
#variable_conflict use_column
declare
  e uj.eventos;
  eu uuid := uj.vinculo_da_conta_no_contexto();
  existente uj.inscricoes;
  novo_estado text;
  nome_da_conta text;
begin
  if uj.nivel_gravavel_no_contexto() < 10 or eu is null then
    raise exception 'sem permissao' using errcode = '42501';
  end if;
  select * into e from uj.eventos
   where id = p_evento and comunidade_id = uj.comunidade_atual() and status <> 'rascunho'
     and (uj.nivel_no_contexto() >= 20 or uj.evento_visivel_para_membro(id))
   for update;
  if not found then
    raise exception 'evento nao encontrado' using errcode = 'UJ034';
  end if;
  if e.status <> 'publicado' or e.inicio <= now() or (e.inscricao_ate is not null and e.inscricao_ate <= now()) then
    raise exception 'inscricoes indisponiveis' using errcode = 'UJ030';
  end if;
  select * into existente from uj.inscricoes where evento_id = e.id and vinculo_id = eu and estado <> 'cancelada';
  if found then
    return query select existente.id, existente.estado, existente.codigo_checkin;
    return;
  end if;
  novo_estado := uj.estado_para_nova_inscricao(e.id);
  if novo_estado is null then
    raise exception 'evento lotado' using errcode = 'UJ031';
  end if;
  select nome into nome_da_conta from uj.contas where id = uj.conta_atual();
  return query
    insert into uj.inscricoes (comunidade_id, evento_id, origem, vinculo_id, nome, estado)
    values (e.comunidade_id, e.id, 'membro', eu, nome_da_conta, novo_estado)
    returning id, inscricoes.estado, inscricoes.codigo_checkin;
end
$$;

create or replace function uj.assumir_substituicao(p_substituicao uuid) returns uuid
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  s uj.substituicoes;
  eu uuid := uj.vinculo_da_conta_no_contexto();
begin
  if uj.nivel_gravavel_no_contexto() < 10 or eu is null then
    raise exception 'sem permissao' using errcode = '42501';
  end if;
  select * into s from uj.substituicoes
   where id = p_substituicao and comunidade_id = uj.comunidade_atual() for update;
  if not found
     or (uj.nivel_no_contexto() < 20
         and not exists (select 1 from uj.atribuicoes a
                          where a.id = s.atribuicao_id and uj.evento_visivel_para_membro(a.evento_id))) then
    raise exception 'substituicao nao encontrada' using errcode = 'UJ024';
  end if;
  if s.estado <> 'aberta' or (s.para_vinculo_id is not null and s.para_vinculo_id <> eu) then
    raise exception 'substituicao indisponivel' using errcode = 'UJ022';
  end if;
  if s.pedida_por = eu then
    raise exception 'nao pode assumir a propria' using errcode = 'UJ023';
  end if;
  update uj.atribuicoes set vinculo_id = eu, estado = 'confirmada' where id = s.atribuicao_id;
  update uj.substituicoes set estado = 'assumida', assumida_por = eu, resolvida_em = now() where id = s.id;
  insert into uj.auditoria (conta_id, comunidade_id, acao, recurso_tipo, recurso_id, detalhes)
    values (uj.conta_atual(), s.comunidade_id, 'escala.substituicao_assumida', 'substituicao', s.id::text,
            jsonb_build_object('de', s.pedida_por, 'para', eu));
  return s.atribuicao_id;
end
$$;
