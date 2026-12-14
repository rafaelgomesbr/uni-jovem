-- 0056: aviso para um ministério só (D134; o "Para quem" do Novo aviso da versão C).
--
-- O aviso ganha `ministerio_id` (nulo = a comunidade toda). Quem é só membro lê o aviso de um
-- ministério apenas se participa dele; a organização (nível 20 para cima) continua lendo todos,
-- porque é ela quem publica e cuida dos avisos. O push e a caixa vão só para quem participa do
-- ministério. O ministério tem de ser da mesma comunidade e estar ativo; apagado o ministério, o
-- aviso dele vai junto (nunca vira um aviso para todos).

alter table uj.avisos
  add column ministerio_id uuid references uj.ministerios (id) on delete cascade;
create index avisos_ministerio on uj.avisos (ministerio_id) where ministerio_id is not null;

grant insert (ministerio_id), update (ministerio_id) on uj.avisos to uj_api;

-- O ministério do aviso é da mesma comunidade e não está arquivado (a API confere antes e devolve
-- 404; isto é a segunda tranca). Roda como dona: quem publica não precisa ler o ministério por
-- outro caminho.
create function uj.guardar_ministerio_do_aviso() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
begin
  if new.ministerio_id is not null
     and (tg_op = 'INSERT' or new.ministerio_id is distinct from old.ministerio_id)
     and not exists (select 1 from uj.ministerios m
                      where m.id = new.ministerio_id and m.comunidade_id = new.comunidade_id
                        and m.arquivado_em is null) then
    raise exception 'ministerio de outra comunidade ou arquivado' using errcode = '23503';
  end if;
  return new;
end
$$;
create trigger avisos_guardar_ministerio before insert or update of ministerio_id on uj.avisos
  for each row execute function uj.guardar_ministerio_do_aviso();

-- Os ministérios ativos de que o vínculo do contexto participa (líder ou não), calculados uma vez
-- por consulta para a política de leitura.
create function uj.ministerios_em_que_participo() returns uuid[]
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select coalesce(array_agg(m.id order by m.id), '{}')
      from uj.ministerio_participantes p
      join uj.ministerios m on m.id = p.ministerio_id
     where p.vinculo_id = uj.vinculo_da_conta_no_contexto()
       and m.arquivado_em is null
       and m.comunidade_id = uj.comunidade_atual()
       and uj.nivel_no_contexto() >= 10
  $$;
revoke all on function uj.ministerios_em_que_participo() from public;
grant execute on function uj.ministerios_em_que_participo() to uj_api;

drop policy avisos_ler on uj.avisos;
create policy avisos_ler on uj.avisos for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_no_contexto()) >= 20
              or ((select uj.nivel_no_contexto()) >= 10 and estado = 'publicado'
                  and (visivel_ate is null or visivel_ate > now())
                  and (ministerio_id is null
                       or ministerio_id = any ((select uj.ministerios_em_que_participo())::uuid[])))));

-- Igual à de 0011; o aviso de um ministério vai só a quem participa dele.
create or replace function uj.notificar_aviso() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  r record;
begin
  if new.estado = 'publicado' and (tg_op = 'INSERT' or old.estado <> 'publicado') then
    for r in select v.conta_id from uj.vinculos v
              where v.comunidade_id = new.comunidade_id and v.estado = 'ativo'
                and (new.ministerio_id is null
                     or exists (select 1 from uj.ministerio_participantes p
                                 where p.vinculo_id = v.id
                                   and p.ministerio_id = new.ministerio_id)) loop
      perform uj.enfileirar_notificacao(new.comunidade_id, r.conta_id, 'avisos', 'aviso', new.id,
        'Novo aviso', 'Há um aviso novo na sua comunidade. Abra o app para ler.');
    end loop;
  end if;
  return null;
end
$$;

-- "Tocar no celular" (D134): desligado, o aviso chega sem som. Quem já publicava continua com som
-- (padrão true); o app novo manda o que a pessoa escolheu.
alter table uj.avisos add column tocar boolean not null default true;
grant insert (tocar), update (tocar) on uj.avisos to uj_api;

-- Igual à de 0044, com `silencioso` nos dados: o trabalhador tira o som (APNs sem `sound`, canal
-- silencioso no Android) e não repassa a chave ao aparelho.
create or replace function uj.push_reservar(p_lote int, p_reserva_s int)
  returns table (envio_id bigint, reserva_id uuid, para_token text, para_plataforma text,
                 para_ambiente text, texto_titulo text, texto_corpo text, dados jsonb,
                 para_idioma text)
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
#variable_conflict use_column
begin
  update uj.envios_push x
     set estado = 'falhou', erro = 'reserva_vencida', reservado_ate = null, reserva_id = null
   where x.estado = 'enviando' and x.reservado_ate < now() and x.tentativas >= 5;
  update uj.envios_push x set estado = 'descartado', reservado_ate = null, reserva_id = null
    from uj.notificacoes n, uj.aparelhos_push a
   where n.id = x.notificacao_id and a.id = x.aparelho_id
     and ((x.estado = 'pendente' and x.proxima_em <= now())
          or (x.estado = 'enviando' and x.reservado_ate < now()))
     and (a.conta_id <> n.conta_id
          or n.criado_em < now() - interval '24 hours'
          or not uj.notificacao_permitida(n.conta_id, n.comunidade_id, n.tipo)
          or not exists (select 1 from uj.sessoes s
                          where s.familia = a.familia and s.conta_id = a.conta_id
                            and s.revogada_em is null and s.expira_em > now()));
  return query
    with escolhidos as (
      select y.id from uj.envios_push y
       where (y.estado = 'pendente' and y.proxima_em <= now())
          or (y.estado = 'enviando' and y.reservado_ate < now())
       order by y.id
       limit greatest(1, least(p_lote, 500))
       for update skip locked)
    update uj.envios_push x
       set estado = 'enviando', tentativas = x.tentativas + 1,
           reservado_ate = now() + make_interval(secs => greatest(10, p_reserva_s)),
           reserva_id = gen_random_uuid()
      from escolhidos s, uj.notificacoes n, uj.aparelhos_push a, uj.contas c
     where x.id = s.id and n.id = x.notificacao_id and a.id = x.aparelho_id and c.id = n.conta_id
    returning x.id, x.reserva_id, a.token, a.plataforma, a.ambiente_apns, n.titulo, n.corpo,
              jsonb_build_object('comunidadeId', n.comunidade_id, 'tipo', n.tipo,
                                 'recursoTipo', n.recurso_tipo, 'recursoId', n.recurso_id,
                                 'notificacaoId', n.id,
                                 'silencioso', n.recurso_tipo = 'aviso'
                                   and exists (select 1 from uj.avisos av
                                                where av.id = n.recurso_id and not av.tocar)),
              coalesce(c.idioma, a.idioma);
end
$$;
