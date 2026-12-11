-- "As pessoas precisam se inscrever?" (D118), 11/12/2026.
--
-- Até a 0049, todo encontro aceitava inscrição, e o culto comum mostrava "Ninguém se inscreveu" e um
-- botão de se inscrever que ninguém precisava tocar. Agora a resposta fica guardada, por encontro e
-- por repetição. O padrão é não.

alter table uj.eventos add column com_inscricao boolean not null default false;
alter table uj.series add column com_inscricao boolean not null default false;

grant insert (com_inscricao), update (com_inscricao) on uj.eventos, uj.series to uj_api;

-- O que já usava inscrição continua usando: ninguém perde lista, vaga nem página aberta. Os gatilhos
-- ficam parados aqui para isto não contar como edição (versão) nem avisar ninguém.
alter table uj.eventos disable trigger user;
update uj.eventos e set com_inscricao = true
 where e.visibilidade = 'publica' or e.capacidade is not null or e.inscricao_ate is not null
    or exists (select 1 from uj.inscricoes i where i.evento_id = e.id);
alter table uj.eventos enable trigger user;

alter table uj.series disable trigger user;
update uj.series set com_inscricao = true where visibilidade = 'publica' or capacidade is not null;
alter table uj.series enable trigger user;

-- Vagas e prazo só existem com inscrição. O app que ainda não conhece a pergunta manda só as vagas:
-- a marca sobe junto.
create function uj.ajustar_com_inscricao() returns trigger
  language plpgsql
  set search_path = pg_catalog, uj
  as $$
begin
  if new.capacidade is not null then
    new.com_inscricao := true;
  end if;
  if tg_table_name = 'eventos' then
    if new.inscricao_ate is not null then
      new.com_inscricao := true;
    end if;
  end if;
  return new;
end
$$;
revoke all on function uj.ajustar_com_inscricao() from public;

create trigger z_eventos_com_inscricao before insert or update on uj.eventos
  for each row execute function uj.ajustar_com_inscricao();
create trigger z_series_com_inscricao before insert or update on uj.series
  for each row execute function uj.ajustar_com_inscricao();

-- Igual à de 0049, mais: a versão do app que ainda mostra "Inscrever-me" em todo encontro continua
-- funcionando, e a lista aparece para a organização em vez de a inscrição ficar escondida.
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
  if not e.com_inscricao then
    update uj.eventos set com_inscricao = true where id = e.id;
  end if;
  select nome into nome_da_conta from uj.contas where id = uj.conta_atual();
  return query
    insert into uj.inscricoes (comunidade_id, evento_id, origem, vinculo_id, nome, estado)
    values (e.comunidade_id, e.id, 'membro', eu, nome_da_conta, novo_estado)
    returning id, inscricoes.estado, inscricoes.codigo_checkin;
end
$$;

-- Igual à de 0022, mais `com_inscricao`: a página aberta sem inscrição é só o convite, sem formulário.
drop function uj.evento_publico(text);
create function uj.evento_publico(p_id_publico text)
  returns table (titulo text, descricao text, categoria text, inicio timestamptz, duracao_min int,
                 fuso text, status text, motivo_status text, informacoes_uteis text,
                 local_nome text, local_tipo text, local_endereco text, local_latitude double precision,
                 local_longitude double precision, comunidade_nome text, comunidade_cor text,
                 capacidade int, vagas_restantes int, lista_de_espera boolean,
                 inscricoes_abertas boolean, retencao_dias int, com_inscricao boolean)
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select e.titulo, e.descricao, e.categoria, e.inicio, e.duracao_min, e.fuso, e.status,
           case when e.status in ('cancelado', 'adiado') then e.motivo_status end,
           e.informacoes_uteis, l.nome, l.tipo,
           case when l.tipo = 'externo' then l.endereco end,
           case when l.tipo = 'externo' then l.latitude end,
           case when l.tipo = 'externo' then l.longitude end,
           c.nome, c.cor, e.capacidade,
           case when e.capacidade is null then null
                else greatest(0, e.capacidade - (select count(*) from uj.inscricoes i
                                                  where i.evento_id = e.id and i.estado = 'confirmada'))::int end,
           e.lista_de_espera,
           e.com_inscricao and e.status = 'publicado' and e.inicio > now()
             and (e.inscricao_ate is null or e.inscricao_ate > now()),
           c.retencao_inscricoes_dias, e.com_inscricao
      from uj.eventos e
      join uj.comunidades c on c.id = e.comunidade_id
      left join uj.locais l on l.id = e.local_id
     where e.id_publico = p_id_publico and e.visibilidade = 'publica'
       and e.status in ('publicado', 'adiado', 'cancelado', 'encerrado')
       and c.estado = 'ativa' and c.verificacao = 'verificada'
  $$;
revoke all on function uj.evento_publico(text) from public;
grant execute on function uj.evento_publico(text) to uj_api;

-- Igual à de 0022, mais a recusa quando o encontro não pede inscrição.
create or replace function uj.inscrever_publico(p_id_publico text, p_nome text, p_telefone text,
                                                p_email text, p_token_hash bytea, p_texto text,
                                                p_versao int, p_idade_confirmada boolean)
  returns table (inscricao_id uuid, estado text, codigo_checkin text, ja_existia boolean)
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
#variable_conflict use_column
declare
  e uj.eventos;
  novo_estado text;
  nova uj.inscricoes;
begin
  if p_idade_confirmada is not true or p_texto <> 'TC-04' then
    raise exception 'idade nao confirmada' using errcode = 'UJ035';
  end if;
  select ev.* into e from uj.eventos ev join uj.comunidades c on c.id = ev.comunidade_id
   where ev.id_publico = p_id_publico and ev.visibilidade = 'publica' and ev.status = 'publicado'
     and ev.com_inscricao
     and ev.inicio > now() and (ev.inscricao_ate is null or ev.inscricao_ate > now())
     and c.estado = 'ativa' and c.verificacao = 'verificada'
   for update of ev;
  if not found then
    raise exception 'inscricoes indisponiveis' using errcode = 'UJ030';
  end if;
  if exists (select 1 from uj.inscricoes
              where evento_id = e.id and telefone = p_telefone and estado <> 'cancelada'
                and uj.nome_normalizado(nome) = uj.nome_normalizado(p_nome)) then
    return query select null::uuid, null::text, null::text, true;
    return;
  end if;
  if (select count(*) from uj.inscricoes
       where evento_id = e.id and telefone = p_telefone and estado <> 'cancelada') >= 10 then
    raise exception 'teto por whatsapp' using errcode = 'UJ036';
  end if;
  novo_estado := uj.estado_para_nova_inscricao(e.id);
  if novo_estado is null then
    raise exception 'evento lotado' using errcode = 'UJ031';
  end if;
  insert into uj.inscricoes (comunidade_id, evento_id, origem, nome, telefone, email, estado,
                             token_cancelamento_hash, consentimento_em)
    values (e.comunidade_id, e.id, 'publica', btrim(p_nome), p_telefone, lower(p_email), novo_estado,
            p_token_hash, now())
  returning * into nova;
  insert into uj.consentimentos (inscricao_id, comunidade_id, texto_id, versao, forma,
                                 confirmacao_adicional)
    values (nova.id, e.comunidade_id, p_texto, p_versao, 'pagina_publica', true);
  return query select nova.id, nova.estado, nova.codigo_checkin, false;
end
$$;
