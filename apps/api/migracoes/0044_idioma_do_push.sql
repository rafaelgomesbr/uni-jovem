-- Push no idioma de quem recebe (F25-E02, D102), 01/12/2026.
--
--   * Os gatilhos continuam gravando título e texto em português em `uj.notificacoes` (são muitos,
--     espalhados de 0011 a 0042, e a caixa do sino também lê dali). Quem traduz é o trabalhador da
--     API, na hora do envio, por um catálogo de frases (`src/notificacoes/textosDoPush.ts`): frase
--     desconhecida segue em português.
--   * O idioma de quem recebe: o da conta (`uj.contas.idioma`, 0043); sem escolha na conta ("seguir
--     o celular"), o do aparelho, gravado no registro do token a partir do `Accept-Language` que o
--     app manda (o idioma ativo no celular); sem nenhum dos dois, português.
--   * `push_reservar` passa a devolver `para_idioma`. A API antiga lê `select *` e ignora a coluna
--     nova; o `registrar_aparelho_push` de quatro argumentos continua valendo (idioma nulo).

alter table uj.aparelhos_push
  add column idioma text,
  add constraint aparelhos_push_idioma_valido check (idioma is null or idioma in ('pt-BR', 'en', 'es'));

-- Igual à de 0011, gravando também o idioma do aparelho. Idioma fora da lista vira nulo (o
-- registro do token não falha por causa dele).
create function uj.registrar_aparelho_push(p_sessao uuid, p_token text, p_plataforma text,
                                           p_ambiente text, p_idioma text) returns uuid
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  f uuid;
  novo uuid;
begin
  select s.familia into f from uj.sessoes s
   where s.id = p_sessao and s.conta_id = uj.conta_atual()
     and s.revogada_em is null and s.expira_em > now();
  if f is null then
    raise exception 'sessao invalida' using errcode = '42501';
  end if;
  delete from uj.aparelhos_push where token = p_token or familia = f;
  insert into uj.aparelhos_push (conta_id, familia, plataforma, token, ambiente_apns, idioma)
    values (uj.conta_atual(), f, p_plataforma, p_token,
            case when p_plataforma = 'ios' then coalesce(p_ambiente, 'producao') end,
            case when p_idioma in ('pt-BR', 'en', 'es') then p_idioma end)
  returning id into novo;
  return novo;
end
$$;

-- A de quatro argumentos (API de antes desta migração) passa a ser a de cinco, sem idioma.
create or replace function uj.registrar_aparelho_push(p_sessao uuid, p_token text,
                                                      p_plataforma text, p_ambiente text)
  returns uuid
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
begin
  return uj.registrar_aparelho_push(p_sessao, p_token, p_plataforma, p_ambiente, null);
end
$$;

revoke all on function uj.registrar_aparelho_push(uuid, text, text, text, text) from public;
grant execute on function uj.registrar_aparelho_push(uuid, text, text, text, text) to uj_api;

-- Igual à de 0015, devolvendo também o idioma de quem recebe.
drop function uj.push_reservar(int, int);
create function uj.push_reservar(p_lote int, p_reserva_s int)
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
                                 'notificacaoId', n.id),
              coalesce(c.idioma, a.idioma);
end
$$;

revoke all on function uj.push_reservar(int, int) from public;
grant execute on function uj.push_reservar(int, int) to uj_auth;
