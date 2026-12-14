-- Aviso da vez e "Comecei agora" no ao vivo (versão C, D131), 14/12/2026.
--
-- Na versão C do design, quem conduz a próxima etapa do roteiro recebe um aviso alguns minutos
-- antes da vez dela (1, 2 ou 5, escolhidos no roteiro) e vê o cronômetro no celular. E quem
-- conduz a etapa marca, do próprio celular, que começou a sua parte ("Comecei agora") ou que
-- terminou ("Terminei"). Até aqui só a organização e o líder do ministério mexiam no andamento.
--
--   * `uj.eventos.aviso_da_vez_min`: quantos minutos antes avisar (1, 2 ou 5; 2 por padrão).
--   * `uj.andamentos.aviso_da_vez_etapa_id`: a etapa cujo aviso já saiu (o aviso sai uma vez).
--   * `uj.avisar_a_vez()`: o relógio da API (papel uj_auth) chama a cada 15 s. O texto do push é
--     genérico (sem título do encontro nem da etapa), como os outros gatilhos.
--   * `uj.passar_a_vez(evento, etapa)`: quem está escalado na etapa de agora ou na seguinte passa o
--     andamento para a seguinte. Não mexe em quem conduz (a concessão continua da organização) e
--     só vale se a etapa de agora ainda for a que a pessoa viu, para dois toques não pularem duas.

alter table uj.eventos add column aviso_da_vez_min int not null default 2
  check (aviso_da_vez_min in (1, 2, 5));
grant update (aviso_da_vez_min) on uj.eventos to uj_api;

alter table uj.andamentos add column aviso_da_vez_etapa_id uuid
  references uj.etapas (id) on delete set null;
create index andamentos_aviso_da_vez on uj.andamentos (aviso_da_vez_etapa_id);

-- ================================================================ o aviso da vez

create function uj.avisar_a_vez() returns int
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  a record;
  pessoa record;
  n int := 0;
begin
  for a in
    select an.evento_id, an.comunidade_id, prox.id as proxima_id, e.aviso_da_vez_min as minutos
      from uj.andamentos an
      join uj.eventos e on e.id = an.evento_id
      join uj.etapas atual on atual.id = an.etapa_atual_id
      join lateral (select x.id from uj.etapas x
                     where x.evento_id = an.evento_id and x.ordem > atual.ordem
                     order by x.ordem limit 1) prox on true
     where an.situacao = 'em_andamento'
       and an.etapa_iniciada_em is not null
       -- Andamento esquecido aberto há horas não dispara aviso de madrugada.
       and an.etapa_iniciada_em > now() - interval '6 hours'
       and now() >= an.etapa_iniciada_em
                    + make_interval(mins => atual.duracao_min - e.aviso_da_vez_min)
       and an.aviso_da_vez_etapa_id is distinct from prox.id
       for update of an skip locked
  loop
    update uj.andamentos set aviso_da_vez_etapa_id = a.proxima_id where evento_id = a.evento_id;
    for pessoa in
      select distinct v.conta_id
        from uj.atribuicoes t join uj.vinculos v on v.id = t.vinculo_id
       where t.etapa_id = a.proxima_id and t.estado <> 'recusada' and v.estado = 'ativo'
    loop
      perform uj.enfileirar_notificacao(a.comunidade_id, pessoa.conta_id, 'escalas', 'etapa',
        a.proxima_id, 'Sua vez está chegando',
        'Em ' || a.minutos || ' min começa a sua parte no encontro. Abra o app para ver o cronômetro.');
      n := n + 1;
    end loop;
  end loop;
  return n;
end
$$;
revoke all on function uj.avisar_a_vez() from public;
grant execute on function uj.avisar_a_vez() to uj_auth;

-- ================================================================ "Comecei agora" e "Terminei"

-- 'ok', 'mudou' (a etapa de agora já não é a que a pessoa viu, ou o encontro parou) ou
-- 'nao_e_sua' (a pessoa não está escalada na etapa de agora nem na seguinte).
create function uj.passar_a_vez(p_evento uuid, p_etapa uuid) returns text
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  eu uuid := uj.vinculo_da_conta_no_contexto();
  an uj.andamentos;
  atual uj.etapas;
  proxima_id uuid;
  agora timestamptz := now();
begin
  if eu is null or uj.nivel_gravavel_no_contexto() < 10 then
    return 'nao_e_sua';
  end if;
  select * into an from uj.andamentos
   where evento_id = p_evento and comunidade_id = uj.comunidade_atual() for update;
  if not found or an.situacao <> 'em_andamento' or an.etapa_atual_id is distinct from p_etapa then
    return 'mudou';
  end if;
  select * into atual from uj.etapas where id = p_etapa;
  select x.id into proxima_id from uj.etapas x
   where x.evento_id = p_evento and x.ordem > atual.ordem order by x.ordem limit 1;
  if not exists (select 1 from uj.atribuicoes t
                  where t.vinculo_id = eu and t.estado <> 'recusada'
                    and (t.etapa_id = p_etapa or t.etapa_id = proxima_id)) then
    return 'nao_e_sua';
  end if;
  -- A última etapa não tem "Terminei": quem encerra o encontro é a organização.
  if proxima_id is null then
    return 'mudou';
  end if;
  update uj.andamentos
     set etapa_atual_id = proxima_id, etapa_iniciada_em = agora, versao = an.versao + 1
   where evento_id = p_evento;
  insert into uj.andamento_comandos (comunidade_id, evento_id, comando, etapa_id, vinculo_id,
                                     ocorrido_em, versao_resultante)
    values (an.comunidade_id, p_evento, 'avancar', proxima_id, eu, agora, an.versao + 1);
  return 'ok';
end
$$;
revoke all on function uj.passar_a_vez(uuid, uuid) from public;
grant execute on function uj.passar_a_vez(uuid, uuid) to uj_api;
