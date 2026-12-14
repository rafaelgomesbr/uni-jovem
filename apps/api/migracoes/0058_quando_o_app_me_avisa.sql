-- "Quando o app me avisa" da versão C (D139, detalha a D126).
--
-- Três escolhas da conta, para todas as comunidades dela:
--   * `push_nivel`: quanto o celular avisa. "resposta" (convocações, lembretes, pedidos de troca,
--     pedidos de entrada e cancelamentos), "essencial" (também encontros novos, inscrições,
--     tarefas, ministérios e quem quer ajudar) e "tudo" (também os avisos do Mural). Vale só para o
--     celular: a caixa de Notificações continua recebendo tudo o que os interruptores por tipo
--     deixam. Cancelamento e adiamento tocam em qualquer nível: quem ia sair de casa precisa saber.
--   * `silencio_noturno`: das 22:00 às 7:00 (no fuso da comunidade), a notificação chega sem som.
--   * `silencio_no_encontro`: enquanto a pessoa está escalada num encontro que está acontecendo,
--     a notificação chega sem som.
-- O padrão mantém o volume de hoje ("tudo") e liga os dois silêncios, como no protótipo.

alter table uj.preferencias_conta
  add column push_nivel text not null default 'tudo'
    check (push_nivel in ('resposta', 'essencial', 'tudo')),
  add column silencio_noturno boolean not null default true,
  add column silencio_no_encontro boolean not null default true;

grant insert (push_nivel, silencio_noturno, silencio_no_encontro),
  update (push_nivel, silencio_noturno, silencio_no_encontro) on uj.preferencias_conta to uj_api;

-- O tipo cabe no nível escolhido pela conta? Sem linha de preferência, vale o padrão ("tudo").
create function uj.push_no_nivel(p_conta uuid, p_tipo text) returns boolean
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select case coalesce((select p.push_nivel from uj.preferencias_conta p
                           where p.conta_id = p_conta), 'tudo')
             when 'tudo' then true
             when 'essencial' then p_tipo <> 'avisos'
             else p_tipo in ('escalas', 'substituicoes', 'alteracoes_importantes',
                             'pedido_de_entrada', 'pedido_decidido')
           end
  $$;

-- A notificação deve chegar sem som agora? (silêncio à noite ou durante um encontro.)
create function uj.push_sem_som(p_conta uuid, p_comunidade uuid) returns boolean
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    with p as (
      select coalesce(pc.silencio_noturno, true) as noite,
             coalesce(pc.silencio_no_encontro, true) as encontro
        from (select 1) um
        left join uj.preferencias_conta pc on pc.conta_id = p_conta)
    select (p.noite and exists (
              select 1 from uj.comunidades c
               where c.id = p_comunidade
                 and (extract(hour from now() at time zone c.fuso) >= 22
                      or extract(hour from now() at time zone c.fuso) < 7)))
        or (p.encontro and exists (
              select 1 from uj.atribuicoes a
                join uj.vinculos v on v.id = a.vinculo_id
                join uj.eventos e on e.id = a.evento_id
               where v.conta_id = p_conta and v.estado = 'ativo'
                 and a.estado in ('pendente', 'confirmada')
                 and e.status = 'publicado'
                 and e.inicio <= now()
                 and e.inicio + make_interval(mins => e.duracao_min) > now()))
      from p
  $$;

-- Igual à de 0015, com o nível: a caixa recebe sempre; o celular, só no nível escolhido.
create or replace function uj.enfileirar_notificacao(p_comunidade uuid, p_conta uuid, p_tipo text,
                                                     p_recurso_tipo text, p_recurso uuid,
                                                     p_titulo text, p_corpo text) returns void
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  chave text;
  nova uuid;
  critico boolean := p_tipo in ('alteracoes_importantes', 'substituicoes');
begin
  if p_conta is null or p_conta is not distinct from uj.conta_atual() then
    return;
  end if;
  if not uj.notificacao_permitida(p_conta, p_comunidade, p_tipo) then
    return;
  end if;
  if exists (select 1 from uj.notificacoes n
              where n.conta_id = p_conta and n.tipo = p_tipo and n.recurso_id = p_recurso
                and n.criado_em > now() - interval '1 hour') then
    return;
  end if;
  chave := p_conta::text || ':' || p_tipo || ':' || p_recurso::text || ':'
           || floor(extract(epoch from now()) / 3600)::bigint::text;
  if not uj.consumir_cota(
           case when critico then 'push-critico:' else 'push:' end
             || p_conta::text || ':' || p_comunidade::text,
           case when critico then uj.limite_diario_de_push_critico()
                else uj.limite_diario_de_push() end) then
    return;
  end if;
  insert into uj.notificacoes (comunidade_id, conta_id, tipo, recurso_tipo, recurso_id, titulo,
                               corpo, chave_dedup)
    values (p_comunidade, p_conta, p_tipo, p_recurso_tipo, p_recurso, p_titulo, p_corpo, chave)
    on conflict (chave_dedup) do nothing
  returning id into nova;
  if nova is null or not uj.push_no_nivel(p_conta, p_tipo) then
    return;
  end if;
  insert into uj.envios_push (notificacao_id, aparelho_id)
    select nova, a.id from uj.aparelhos_push a where a.conta_id = p_conta;
end
$$;

-- Igual à de 0056, com os silêncios da conta somados ao "Tocar no celular" do aviso.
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
                                 'silencioso', (n.recurso_tipo = 'aviso'
                                   and exists (select 1 from uj.avisos av
                                                where av.id = n.recurso_id and not av.tocar))
                                   or uj.push_sem_som(n.conta_id, n.comunidade_id)),
              coalesce(c.idioma, a.idioma);
end
$$;

-- A convocação da própria conta a que a notificação se refere, para responder na caixa (D139):
-- só a da pessoa notificada, de encontro publicado que ainda não acabou. A liderança, avisada da
-- convocação de outra pessoa, não recebe nada aqui.
create function uj.convocacao_da_notificacao(p_notificacao uuid)
  returns table (atribuicao_id uuid, estado text)
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select a.id, a.estado
      from uj.notificacoes n
      join uj.atribuicoes a on a.id = n.recurso_id
      join uj.vinculos v on v.id = a.vinculo_id
      join uj.eventos e on e.id = a.evento_id
     where n.id = p_notificacao and n.conta_id = uj.conta_atual()
       and n.tipo = 'escalas' and n.recurso_tipo = 'atribuicao'
       and v.conta_id = n.conta_id and v.estado = 'ativo'
       and e.status = 'publicado'
       and e.inicio + make_interval(mins => e.duracao_min) > now()
  $$;

revoke execute on all functions in schema uj from public;
grant execute on function uj.convocacao_da_notificacao(uuid) to uj_api;
