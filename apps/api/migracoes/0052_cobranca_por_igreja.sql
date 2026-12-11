-- Cobrança ligada igreja por igreja (D120), 11/12/2026.
--
-- Até a 0050, ligar o interruptor geral dava o prazo do teste a todas as igrejas de uma vez, e a
-- igreja nova já nascia contando. Agora o interruptor geral é só a trava (produção, gateway e
-- configuração prontos) e o Criador escolhe, no painel, em quais igrejas a cobrança vale. O teste
-- (60 dias, 90 no piloto) só começa a contar com as duas chaves ligadas. Fica gravado quando e
-- por quem a cobrança da igreja foi ligada; os e-mails já enviados aparecem no painel.

alter table uj.assinaturas
  add column cobranca_ligada_em timestamptz,
  add column cobranca_ligada_por uuid references uj.contas (id) on delete set null;

-- Onde a cobrança já andava (teste contando, pagou, atrasou, ou isenta depois disso), ela continua:
-- conta como ligada, pela conta que ligou o interruptor geral.
update uj.assinaturas a
   set cobranca_ligada_em = coalesce(a.teste_desde, a.atualizado_em),
       cobranca_ligada_por = (select ligada_por from uj.configuracao_da_cobranca where id = 1)
 where a.teste_ate is not null
    or a.situacao in ('ativa', 'em_atraso', 'so_leitura')
    or (a.situacao = 'isenta'
        and (a.pago_ate is not null or a.antes_da_isencao->>'teste_desde' is not null));

-- A cobrança cancelada porque o Criador tirou a igreja da cobrança ainda no teste.
alter table uj.cobrancas drop constraint cobrancas_motivo_do_cancelamento_check;
alter table uj.cobrancas add constraint cobrancas_motivo_do_cancelamento_check
  check (motivo_do_cancelamento in ('isencao', 'exclusao', 'mudanca', 'substituida', 'desligada'));

-- ================================================================ igreja nova

-- Nasce em teste, sem prazo, fora da cobrança: o prazo só começa quando o Criador a liga.
create or replace function uj.criar_assinatura_da_comunidade() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
begin
  insert into uj.assinaturas (comunidade_id) values (new.id)
    on conflict (comunidade_id) do nothing;
  return null;
end
$$;

-- ================================================================ interruptor geral

-- Igual à 0040, com uma diferença: o prazo do teste e o preço travado de fundador só começam nas
-- igrejas com a cobrança ligada. Na primeira vez, toda comunidade que já existe continua virando
-- fundadora (o preço trava quando a cobrança dela for ligada).
create or replace function uj.ao_mudar_a_cobranca() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  primeira boolean := old.ligada_em is null;
  quem uuid;
begin
  new.atualizado_em := now();
  if new.ativa and not old.ativa then
    new.ligada_em := now();
    quem := new.ligada_por;

    update uj.assinaturas
       set teste_desde = now(),
           teste_ate = now() + make_interval(days => uj.dias_de_teste(piloto)),
           atualizado_em = now()
     where situacao = 'teste' and teste_ate is null and cobranca_ligada_em is not null;

    update uj.assinaturas set fundador = true, atualizado_em = now()
     where not fundador and (primeira or piloto);
    update uj.assinaturas set preco_travado_ate = uj.preco_travado_a_partir_de_hoje()
     where fundador and preco_travado_ate is null and cobranca_ligada_em is not null;

    update uj.assinaturas
       set situacao = 'em_atraso',
           tolerancia_ate = greatest(tolerancia_ate, now() + interval '15 days'),
           atualizado_em = now()
     where situacao in ('em_atraso', 'so_leitura');
    delete from uj.avisos_de_cobranca v using uj.cobrancas c
     where v.cobranca_id = c.id and c.situacao in ('pendente', 'vencida')
       and v.tipo in ('atraso_1', 'atraso_7', 'atraso_14', 'so_leitura');
  elsif old.ativa and not new.ativa then
    new.desligada_em := now();
    quem := new.desligada_por;
  end if;

  if new.ativa is distinct from old.ativa or new.gateway is distinct from old.gateway then
    insert into uj.auditoria (conta_id, comunidade_id, acao, recurso_tipo, detalhes)
      values (quem, null,
              case when new.ativa is not distinct from old.ativa then 'plataforma.gateway_trocado'
                   when new.ativa then 'plataforma.cobranca_ligada'
                   else 'plataforma.cobranca_desligada' end,
              'configuracao_da_cobranca',
              jsonb_build_object('gateway', new.gateway, 'antes', old.ativa, 'depois', new.ativa,
                                 'papel', current_user::text, 'sessao', session_user::text));
  end if;
  return new;
end
$$;

-- ================================================================ ciclo

-- Igual à 0040, só com as igrejas de cobrança ligada.
create or replace function uj.assinaturas_para_cobrar(p_agora timestamptz, p_antecedencia interval)
  returns table (comunidade_id uuid, plano text, ciclo text, fundador boolean,
                 preco_travado_ate text, vencimento timestamptz, sequencia int)
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select a.comunidade_id, a.plano, a.ciclo, a.fundador, a.preco_travado_ate::text,
           case when a.situacao in ('em_atraso', 'so_leitura') then p_agora + p_antecedencia
                else greatest(coalesce(r.ref, p_agora), p_agora + p_antecedencia) end,
           (select count(*)::int + 1 from uj.cobrancas c where c.comunidade_id = a.comunidade_id)
      from uj.assinaturas a
      join uj.comunidades m on m.id = a.comunidade_id and m.estado = 'ativa'
      cross join lateral (select case a.situacao when 'teste' then a.teste_ate
                                                 else a.pago_ate end as ref) r
     where uj.cobranca_ligada()
       and a.cobranca_ligada_em is not null
       and a.situacao <> 'isenta'
       and (a.situacao in ('em_atraso', 'so_leitura')
            or (a.situacao = 'teste' and r.ref <= p_agora + p_antecedencia)
            or (a.situacao = 'ativa' and coalesce(r.ref, p_agora) <= p_agora + p_antecedencia))
       and not exists (select 1 from uj.cobrancas c
                        where c.comunidade_id = a.comunidade_id
                          and c.situacao in ('pendente', 'vencida'))
     order by a.comunidade_id
  $$;

-- ================================================================ painel do Criador

-- Ligar ou tirar a cobrança de uma igreja. Null se a comunidade não existe.
--   * Ligar grava quando e por quem. Com o interruptor geral ligado, o teste começa agora (inteiro)
--     e o preço de fundador trava por 24 meses; desligado, isso acontece quando ele for ligado.
--   * Tirar só vale ainda no teste (nada pago, nada vencido): o prazo some e a cobrança que já
--     tinha saído é cancelada (o ciclo cancela também no gateway). Depois do teste, o caminho é a
--     isenção, que guarda e restaura a situação. Devolve `{ "recusado": "fora_do_teste" }`.
create function uj.mudar_cobranca_da_igreja(p_comunidade uuid, p_ligar boolean)
  returns jsonb
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  a uj.assinaturas;
  antes boolean;
begin
  if not uj.criador_pode_mexer_na_cobranca() then
    raise exception 'assinaturas e exclusivo do proprietario' using errcode = '42501';
  end if;
  select * into a from uj.assinaturas where comunidade_id = p_comunidade for update;
  if not found then
    return null;
  end if;
  antes := a.cobranca_ligada_em is not null;

  if p_ligar and not antes then
    a.cobranca_ligada_em := now();
    a.cobranca_ligada_por := uj.conta_atual();
    if uj.cobranca_ligada() then
      if a.situacao = 'teste' and a.teste_ate is null then
        a.teste_desde := now();
        a.teste_ate := now() + make_interval(days => uj.dias_de_teste(a.piloto));
      end if;
      if a.fundador and a.preco_travado_ate is null then
        a.preco_travado_ate := uj.preco_travado_a_partir_de_hoje();
      end if;
    end if;
  elsif not p_ligar and antes then
    if a.situacao <> 'teste' then
      return jsonb_build_object('recusado', 'fora_do_teste');
    end if;
    a.cobranca_ligada_em := null;
    a.cobranca_ligada_por := null;
    a.teste_desde := null;
    a.teste_ate := null;
    -- Nada foi pago: o preço de fundador volta a contar do zero quando ligar de novo.
    a.preco_travado_ate := null;
    update uj.cobrancas set situacao = 'cancelada', motivo_do_cancelamento = 'desligada'
     where comunidade_id = p_comunidade and situacao in ('pendente', 'vencida');
  end if;

  update uj.assinaturas
     set cobranca_ligada_em = a.cobranca_ligada_em, cobranca_ligada_por = a.cobranca_ligada_por,
         teste_desde = a.teste_desde, teste_ate = a.teste_ate,
         preco_travado_ate = a.preco_travado_ate, atualizado_em = now()
   where comunidade_id = p_comunidade;
  return jsonb_build_object('antes', jsonb_build_object('ligada', antes),
                            'depois', jsonb_build_object('ligada', a.cobranca_ligada_em is not null,
                                                         'teste_ate', a.teste_ate));
end
$$;

-- A lista do painel ganha quando e por quem a cobrança da igreja foi ligada e os e-mails da
-- última cobrança (tipo, primeiro envio e quantos administradores receberam). Sem endereço de
-- ninguém e sem valor.
drop function uj.assinaturas_da_plataforma();
create function uj.assinaturas_da_plataforma()
  returns table (comunidade_id uuid, comunidade_nome text, comunidade_estado text,
                 exclusao_agendada_para timestamptz, situacao text, plano text, ciclo text,
                 piloto boolean, fundador boolean, preco_travado_ate text,
                 teste_ate timestamptz, pago_ate timestamptz, tolerancia_ate timestamptz,
                 atualizado_em timestamptz, cobranca_id uuid, cobranca_vencimento timestamptz,
                 cobranca_situacao text, cobranca_paga_em timestamptz,
                 cobranca_ligada_em timestamptz, cobranca_ligada_por_nome text, envios jsonb)
  language plpgsql stable security definer
  set search_path = pg_catalog, uj
  as $$
begin
  if not uj.eh_criador() then
    raise exception 'assinaturas e exclusivo do proprietario' using errcode = '42501';
  end if;
  return query
    select m.id, m.nome, m.estado, m.exclusao_agendada_para, a.situacao, a.plano, a.ciclo,
           a.piloto, a.fundador, a.preco_travado_ate::text, a.teste_ate, a.pago_ate,
           a.tolerancia_ate, a.atualizado_em, u.id, u.vencimento, u.situacao, u.paga_em,
           a.cobranca_ligada_em, q.nome,
           coalesce((select jsonb_agg(jsonb_build_object('tipo', e.tipo, 'enviadoEm', e.primeiro,
                                                         'administradores', e.n)
                                      order by e.primeiro)
                       from (select x.tipo, min(x.enviado_em) as primeiro, count(*)::int as n
                               from uj.avisos_de_cobranca x
                              where x.cobranca_id = u.id
                              group by x.tipo) e),
                    '[]'::jsonb)
      from uj.assinaturas a
      join uj.comunidades m on m.id = a.comunidade_id
      left join uj.contas q on q.id = a.cobranca_ligada_por
      left join lateral (select c.* from uj.cobrancas c where c.comunidade_id = a.comunidade_id
                          order by c.criada_em desc limit 1) u on true
     order by lower(m.nome), m.id;
end
$$;

-- ================================================================ isenção e piloto

-- Igual à 0040, com o prazo do teste e o preço de fundador só nas igrejas de cobrança ligada.
create or replace function uj.alterar_assinatura(p_comunidade uuid, p_isenta boolean,
                                                 p_piloto boolean, p_fundador boolean,
                                                 p_plano text, p_ciclo text)
  returns jsonb
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  a uj.assinaturas;
  antes jsonb;
  mudou boolean := false;
  aberta uj.cobrancas;
  guardada uj.cobrancas;
  s jsonb;
  limite timestamptz;
  conta boolean;
begin
  if not uj.criador_pode_mexer_na_cobranca() then
    raise exception 'assinaturas e exclusivo do proprietario' using errcode = '42501';
  end if;
  select * into a from uj.assinaturas where comunidade_id = p_comunidade for update;
  if not found then
    return null;
  end if;
  -- O relógio desta igreja anda: as duas chaves ligadas.
  conta := uj.cobranca_ligada() and a.cobranca_ligada_em is not null;
  antes := jsonb_build_object('situacao', a.situacao, 'plano', a.plano, 'ciclo', a.ciclo,
                              'piloto', a.piloto, 'fundador', a.fundador);

  if p_plano is not null and p_plano <> a.plano then
    a.plano := p_plano;
    mudou := true;
  end if;
  if p_ciclo is not null and p_ciclo <> a.ciclo then
    a.ciclo := p_ciclo;
    mudou := true;
  end if;
  if p_fundador is not null and p_fundador <> a.fundador then
    a.fundador := p_fundador;
    a.preco_travado_ate := case
      when not p_fundador then null
      when conta then coalesce(a.preco_travado_ate, uj.preco_travado_a_partir_de_hoje())
      else a.preco_travado_ate end;
    mudou := true;
  end if;
  if p_piloto is not null and p_piloto <> a.piloto then
    a.piloto := p_piloto;
    if a.situacao = 'teste' and a.teste_desde is not null then
      a.teste_ate := a.teste_desde + make_interval(days => uj.dias_de_teste(a.piloto));
    end if;
    mudou := true;
  end if;

  if p_isenta is true and a.situacao <> 'isenta' then
    select * into aberta from uj.cobrancas
     where comunidade_id = p_comunidade and situacao in ('pendente', 'vencida');
    a.antes_da_isencao := jsonb_build_object(
      'situacao', a.situacao, 'teste_desde', a.teste_desde, 'teste_ate', a.teste_ate,
      'pago_ate', a.pago_ate, 'tolerancia_ate', a.tolerancia_ate, 'cobranca_id', aberta.id);
    a.situacao := 'isenta';
    a.tolerancia_ate := null;
    update uj.cobrancas set situacao = 'cancelada', motivo_do_cancelamento = 'isencao'
     where id = aberta.id;
  elsif p_isenta is false and a.situacao = 'isenta' and a.antes_da_isencao is null then
    a.tolerancia_ate := null;
    if a.pago_ate is not null and a.pago_ate > now() then
      a.situacao := 'ativa';
    else
      a.situacao := 'teste';
      if conta then
        a.teste_desde := now();
        a.teste_ate := now() + make_interval(days => uj.dias_de_teste(a.piloto));
      else
        a.teste_desde := null;
        a.teste_ate := null;
      end if;
    end if;
  elsif p_isenta is false and a.situacao = 'isenta' then
    s := a.antes_da_isencao;
    a.situacao := s->>'situacao';
    a.teste_desde := (s->>'teste_desde')::timestamptz;
    a.teste_ate := (s->>'teste_ate')::timestamptz;
    a.pago_ate := greatest(a.pago_ate, (s->>'pago_ate')::timestamptz);
    a.tolerancia_ate := (s->>'tolerancia_ate')::timestamptz;
    a.antes_da_isencao := null;
    if a.situacao = 'teste' then
      if a.teste_desde is not null then
        a.teste_ate := a.teste_desde + make_interval(days => uj.dias_de_teste(a.piloto));
      elsif conta then
        a.teste_desde := now();
        a.teste_ate := now() + make_interval(days => uj.dias_de_teste(a.piloto));
      end if;
    end if;
    if a.situacao in ('em_atraso', 'so_leitura') and a.pago_ate > now() then
      a.situacao := 'ativa';
      a.tolerancia_ate := null;
    end if;
    select * into guardada from uj.cobrancas
     where id = (s->>'cobranca_id')::uuid and situacao = 'cancelada'
       and motivo_do_cancelamento = 'isencao';
    if guardada.id is not null then
      limite := coalesce(a.tolerancia_ate, guardada.vencimento + interval '15 days');
      if limite > now() and not exists (select 1 from uj.cobrancas c
                                         where c.comunidade_id = p_comunidade
                                           and c.situacao in ('pendente', 'vencida')) then
        update uj.cobrancas
           set situacao = case when a.situacao in ('em_atraso', 'so_leitura') then 'vencida'
                               else 'pendente' end,
               motivo_do_cancelamento = null
         where id = guardada.id;
      end if;
    end if;
  end if;

  if mudou and a.situacao <> 'isenta' then
    update uj.cobrancas set situacao = 'cancelada', motivo_do_cancelamento = 'mudanca'
     where comunidade_id = p_comunidade and situacao = 'pendente';
  end if;

  update uj.assinaturas
     set situacao = a.situacao, plano = a.plano, ciclo = a.ciclo, piloto = a.piloto,
         fundador = a.fundador, preco_travado_ate = a.preco_travado_ate,
         teste_desde = a.teste_desde, teste_ate = a.teste_ate, pago_ate = a.pago_ate,
         tolerancia_ate = a.tolerancia_ate, antes_da_isencao = a.antes_da_isencao,
         atualizado_em = now()
   where comunidade_id = p_comunidade;
  return jsonb_build_object('antes', antes,
    'depois', jsonb_build_object('situacao', a.situacao, 'plano', a.plano, 'ciclo', a.ciclo,
                                 'piloto', a.piloto, 'fundador', a.fundador));
end
$$;

-- ================================================================ privilégios

revoke execute on function uj.assinaturas_da_plataforma(), uj.mudar_cobranca_da_igreja(uuid, boolean)
  from public;
grant execute on function uj.assinaturas_da_plataforma(), uj.mudar_cobranca_da_igreja(uuid, boolean)
  to uj_api;
