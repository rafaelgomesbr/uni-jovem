-- "Todo domingo de manhã" de "Minha escala" (D141, completa a D140).
--
-- Quem tem um compromisso que se repete (trabalho no turno da noite, faculdade no sábado de manhã)
-- diz uma vez só: "não posso todo domingo de manhã". A liderança vê isso ao montar o encontro,
-- como já vê os dias avulsos. O período usa o fuso da comunidade: manhã antes das 12h, tarde das
-- 12h às 18h, noite a partir das 18h. Um dia marcado como "posso" (disponivel = true) vence a
-- regra da semana naquele dia.

create table uj.indisponibilidades_semanais (
  id uuid primary key default gen_random_uuid(),
  comunidade_id uuid not null references uj.comunidades (id) on delete cascade,
  vinculo_id uuid not null references uj.vinculos (id) on delete cascade,
  dia_semana smallint not null check (dia_semana between 0 and 6),
  periodo text not null check (periodo in ('manha', 'tarde', 'noite')),
  criado_em timestamptz not null default now(),
  unique (vinculo_id, dia_semana, periodo)
);

create index indisponibilidades_semanais_comunidade on uj.indisponibilidades_semanais (comunidade_id, vinculo_id);

create trigger indisponibilidades_semanais_mudanca
  after insert or update or delete on uj.indisponibilidades_semanais
  for each row execute function uj.registrar_mudanca('20');

alter table uj.indisponibilidades_semanais enable row level security;

-- Como a disponibilidade por dia: a pessoa vê e grava a sua; organizadores veem a de todos.
create policy indisponibilidades_semanais_ler on uj.indisponibilidades_semanais for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_no_contexto()) >= 20
              or vinculo_id = (select uj.vinculo_da_conta_no_contexto())));
create policy indisponibilidades_semanais_gravar on uj.indisponibilidades_semanais for all to uj_api
  using (comunidade_id = (select uj.comunidade_atual()) and (select uj.nivel_gravavel_no_contexto()) >= 10
         and vinculo_id = (select uj.vinculo_da_conta_no_contexto()))
  with check (comunidade_id = (select uj.comunidade_atual()) and (select uj.nivel_gravavel_no_contexto()) >= 10
         and vinculo_id = (select uj.vinculo_da_conta_no_contexto()));

grant select, insert, delete on uj.indisponibilidades_semanais to uj_api;

-- O período de um horário no fuso do encontro (manhã, tarde ou noite).
create function uj.periodo_no_fuso(p_inicio timestamptz, p_fuso text) returns text
  language sql stable
  set search_path = pg_catalog, uj
  as $$
    select case
             when extract(hour from p_inicio at time zone p_fuso) < 12 then 'manha'
             when extract(hour from p_inicio at time zone p_fuso) < 18 then 'tarde'
             else 'noite'
           end
  $$;

-- Exportação (direito de acesso): as regras da semana da própria conta, em todas as comunidades.
-- Fica fora de exportar_meus_dados para não copiar aquela função inteira; a rota junta as duas.
create function uj.minhas_regras_semanais() returns jsonb
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select coalesce(jsonb_agg(jsonb_build_object('comunidadeId', s.comunidade_id,
                      'diaDaSemana', s.dia_semana, 'periodo', s.periodo, 'criadaEm', s.criado_em)
                      order by s.comunidade_id, s.dia_semana, s.periodo), '[]')
      from uj.indisponibilidades_semanais s
      join uj.vinculos v on v.id = s.vinculo_id
     where v.conta_id = uj.conta_atual()
  $$;

-- Sair ou ser removido da comunidade apaga também as regras da semana (cópia da 0019 com uma
-- linha a mais).
create or replace function uj.desligar_vinculo(p_vinculo uuid, p_trocar_autoria boolean) returns void
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  v uj.vinculos;
  i record;
  fantasma uuid;
begin
  select * into v from uj.vinculos where id = p_vinculo for update;
  if not found then
    return;
  end if;

  delete from uj.pedidos_oracao where comunidade_id = v.comunidade_id and autor_conta_id = v.conta_id;
  delete from uj.intercessoes where comunidade_id = v.comunidade_id and conta_id = v.conta_id;
  delete from uj.disponibilidades where vinculo_id = v.id;
  delete from uj.indisponibilidades_semanais where vinculo_id = v.id;
  delete from uj.bloqueios
   where comunidade_id = v.comunidade_id
     and (conta_id = v.conta_id or bloqueada_conta_id = v.conta_id);

  update uj.substituicoes set estado = 'cancelada', resolvida_em = now()
   where pedida_por = v.id and estado = 'aberta';
  update uj.substituicoes set motivo = null where pedida_por = v.id and motivo is not null;
  update uj.substituicoes set para_vinculo_id = null
   where para_vinculo_id = v.id and estado = 'aberta';
  update uj.atribuicoes a set estado = 'pendente'
    from uj.substituicoes s
   where s.atribuicao_id = a.id and s.pedida_por = v.id and a.estado = 'substituicao_pedida';
  delete from uj.atribuicoes a using uj.eventos e
   where e.id = a.evento_id and a.vinculo_id = v.id and e.inicio > now();

  for i in select ins.id, ins.evento_id, ins.estado from uj.inscricoes ins
             join uj.eventos e on e.id = ins.evento_id
            where ins.vinculo_id = v.id and ins.estado <> 'cancelada' and e.inicio > now() loop
    perform 1 from uj.eventos where id = i.evento_id for update;
    update uj.inscricoes set estado = 'cancelada', cancelada_em = now() where id = i.id;
    if i.estado = 'confirmada' then
      perform uj.promover_da_espera(i.evento_id);
    end if;
  end loop;
  update uj.inscricoes set nome = 'Pessoa removida' where vinculo_id = v.id;

  update uj.musicos set nome = 'Pessoa removida', observacoes = null, vinculo_id = null
   where vinculo_id = v.id;
  update uj.palestrantes set nome = 'Pessoa removida', observacoes = null, vinculo_id = null
   where vinculo_id = v.id;

  delete from uj.exportacoes where comunidade_id = v.comunidade_id and dono_conta_id = v.conta_id;
  delete from uj.notificacoes where comunidade_id = v.comunidade_id and conta_id = v.conta_id;
  delete from uj.preferencias_notificacao
   where comunidade_id = v.comunidade_id and conta_id = v.conta_id;
  update uj.consentimentos set revogado_em = now()
   where comunidade_id = v.comunidade_id and conta_id = v.conta_id and revogado_em is null;

  if p_trocar_autoria then
    fantasma := gen_random_uuid();
    insert into uj.contas (id, nome, email, estado, anonimizada_em)
      values (fantasma, 'Pessoa removida', 'removida-' || fantasma || '@anonimizada.invalid',
              'anonimizada', now());
    update uj.eventos set criado_por = fantasma
     where comunidade_id = v.comunidade_id and criado_por = v.conta_id;
    update uj.series set criado_por = fantasma
     where comunidade_id = v.comunidade_id and criado_por = v.conta_id;
    update uj.modelos set criado_por = fantasma
     where comunidade_id = v.comunidade_id and criado_por = v.conta_id;
    update uj.tarefas set concluida_por = fantasma
     where comunidade_id = v.comunidade_id and concluida_por = v.conta_id;
    update uj.checklist_itens set marcado_por = fantasma
     where comunidade_id = v.comunidade_id and marcado_por = v.conta_id;
    update uj.notas_internas set autor_conta_id = fantasma
     where comunidade_id = v.comunidade_id and autor_conta_id = v.conta_id;
    update uj.anexos set criado_por = fantasma
     where comunidade_id = v.comunidade_id and criado_por = v.conta_id;
    update uj.sugestoes set autor_conta_id = fantasma
     where comunidade_id = v.comunidade_id and autor_conta_id = v.conta_id;
    update uj.sugestoes set respondida_por = fantasma
     where comunidade_id = v.comunidade_id and respondida_por = v.conta_id;
    update uj.avisos set criado_por = fantasma
     where comunidade_id = v.comunidade_id and criado_por = v.conta_id;
    update uj.musicas set criado_por = fantasma
     where comunidade_id = v.comunidade_id and criado_por = v.conta_id;
    update uj.musicos set criado_por = fantasma
     where comunidade_id = v.comunidade_id and criado_por = v.conta_id;
    update uj.palestrantes set criado_por = fantasma
     where comunidade_id = v.comunidade_id and criado_por = v.conta_id;
    update uj.dinamicas set criado_por = fantasma
     where comunidade_id = v.comunidade_id and criado_por = v.conta_id;
    update uj.denuncias set denunciante_conta_id = fantasma
     where comunidade_id = v.comunidade_id and denunciante_conta_id = v.conta_id;
    update uj.denuncias set resolvida_por = fantasma
     where comunidade_id = v.comunidade_id and resolvida_por = v.conta_id;
    update uj.vinculos set conta_id = fantasma, designacoes = '{}', anonimizado_em = now()
     where id = v.id;
  else
    update uj.vinculos set designacoes = '{}' where id = v.id and designacoes <> '{}';
  end if;
end
$$;

revoke execute on all functions in schema uj from public;
grant execute on function uj.periodo_no_fuso(timestamptz, text) to uj_api;
grant execute on function uj.minhas_regras_semanais() to uj_api;
