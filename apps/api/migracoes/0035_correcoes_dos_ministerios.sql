-- Correções da revisão de segurança dos Ministérios (ADR 0010, D89), 29/11/2026.

-- ---------------------------------------------------------------- M1: o líder edita os itens do próprio encontro
-- A 0034 abriu o RLS e a matriz de tarefas, materiais e checklist para o líder do ministério,
-- mas este gatilho (de 0004) ainda recusava título, responsável e prazo a quem tem nível
-- abaixo de 20. `evento_id` não tem privilégio de UPDATE: `new.evento_id` é o encontro de verdade.
create or replace function uj.limitar_acao_pessoal() returns trigger
  language plpgsql
  set search_path = pg_catalog, uj
  as $$
begin
  if current_user = 'uj_dono' then
    return new;
  end if;
  -- Quem concluiu/marcou é sempre a conta do contexto, para qualquer papel.
  if tg_table_name = 'tarefas' then
    new.concluida_por := case when new.concluida_em is null then null else uj.conta_atual() end;
  elsif tg_table_name = 'checklist_itens' then
    new.marcado_por := case when new.marcado_em is null then null else uj.conta_atual() end;
  end if;
  if (select uj.nivel_gravavel_no_contexto()) >= 20
     or ((select uj.nivel_gravavel_no_contexto()) >= 10
         and uj.lidera_ministerio_do_evento(new.evento_id)) then
    return new;
  end if;
  if tg_table_name = 'tarefas' then
    if (new.titulo, new.descricao, new.responsavel_vinculo_id, new.prazo)
       is distinct from (old.titulo, old.descricao, old.responsavel_vinculo_id, old.prazo) then
      raise exception 'so organizadores editam a tarefa' using errcode = '42501';
    end if;
    new.concluida_por := case when new.concluida_em is null then null else uj.conta_atual() end;
  elsif tg_table_name = 'checklist_itens' then
    if (new.tipo, new.texto, new.ordem, new.responsavel_vinculo_id)
       is distinct from (old.tipo, old.texto, old.ordem, old.responsavel_vinculo_id) then
      raise exception 'so organizadores editam o item' using errcode = '42501';
    end if;
    new.marcado_por := case when new.marcado_em is null then null else uj.conta_atual() end;
  elsif tg_table_name = 'materiais' then
    if (new.nome, new.quantidade, new.responsavel_vinculo_id)
       is distinct from (old.nome, old.quantidade, old.responsavel_vinculo_id) then
      raise exception 'so organizadores editam o material' using errcode = '42501';
    end if;
  end if;
  return new;
end
$$;

-- ---------------------------------------------------------------- B4: tirar a liderança de ministério arquivado
-- Arquivado não recebe gente nova nem líder novo; tirar a liderança (virar membro) continua
-- possível, senão o líder voltaria com poder ao reativar.
create or replace function uj.guardar_participante() returns trigger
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
  if m.arquivado_em is not null and (tg_op = 'INSERT' or new.funcao = 'lider') then
    raise exception 'ministerio arquivado' using errcode = 'UJ111';
  end if;
  return new;
end
$$;
revoke all on function uj.guardar_participante() from public;

-- ---------------------------------------------------------------- B1: o sino do líder só com as áreas dele
-- Igual à de 0034, mas quem lê só por liderar um ministério (sem organizar) vê apenas as áreas
-- ligadas aos ministérios ativos que lidera naquela comunidade, como em `GET /interesses`.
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
    ),
    quem as (
      select n.id,
             exists (select 1 from uj.vinculos l
                      where l.conta_id = n.conta_id and l.comunidade_id = n.comunidade_id
                        and l.estado = 'ativo' and l.papel in ('organizador', 'admin')) as organiza,
             coalesce((select array_agg(distinct a)
                         from uj.vinculos l
                         join uj.ministerio_participantes p
                           on p.vinculo_id = l.id and p.funcao = 'lider'
                         join uj.ministerios m on m.id = p.ministerio_id and m.arquivado_em is null,
                              unnest(m.areas) a
                        where l.conta_id = n.conta_id and l.comunidade_id = n.comunidade_id
                          and l.estado = 'ativo'), '{}') as lideradas
        from n
    )
    select case when a.estado = 'anonimizada' then 'Pessoa removida' else a.nome end,
           case when v.conta_id = n.conta_id then
                  case when cardinality(i.areas_novas) = 0 then i.areas else i.areas_novas end
                when q.organiza then
                  case when cardinality(i.areas_novas) = 0 then i.areas else i.areas_novas end
                else array(select x
                             from unnest(case when cardinality(i.areas_novas) = 0 then i.areas
                                              else i.areas_novas end) x
                            where x = any (q.lideradas))
           end,
           v.conta_id = n.conta_id,
           case when v.conta_id = n.conta_id and i.acompanhamento = 'vou_falar' then
             (select l.nome from uj.vinculos lv join uj.contas l on l.id = lv.conta_id
               where lv.id = i.acompanhado_por and lv.estado = 'ativo' and l.estado = 'ativa')
           end
      from n
      join quem q on q.id = n.id
      join uj.interesses i on i.id = n.recurso_id and i.comunidade_id = n.comunidade_id
      join uj.vinculos v on v.id = i.vinculo_id and v.estado = 'ativo'
      join uj.contas a on a.id = v.conta_id
     where v.conta_id = n.conta_id
        or q.organiza
        or q.lideradas && i.areas
  $$;
