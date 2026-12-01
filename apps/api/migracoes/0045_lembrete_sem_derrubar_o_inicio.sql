-- "Lembrar quem não respondeu" com uma regra só, do banco (01/12/2026).
--
-- Defeito (também na produção): o `GET /inicio` caía com 500 para quem organiza um encontro com
-- gente pendente enquanto o ao vivo seguia rodando DEPOIS do fim marcado (`inicio + duracao_min`).
-- O cartão diz "acontecendo" (o ao vivo vence o relógio, `estadoDoMomento`), a API pedia a
-- contagem a `uj.lembrar_pendentes(..., true)`, e a função, que considera o encontro terminado no
-- fim marcado, erguia "encontro nao publicado ou ja terminou". O mesmo acontecia com a igreja só
-- para consulta por cobrança (nível gravável 0: "sem permissao").
--
--   * `uj.antes_do_fim_marcado`: a ÚNICA regra de "ainda não terminou" das funções que avisam
--     pessoas sobre um encontro (lembrar quem não respondeu e avisar a banda).
--   * `uj.pode_lembrar_pendentes`: quem pode lembrar (organização, ou o líder do ministério do
--     encontro), igual ao que já valia.
--   * `uj.lembraveis_do_encontro`: a contagem para o cartão do Início. Nunca ergue erro: fora da
--     regra (terminado, rascunho, cancelado, de outra comunidade ou sem permissão) é zero. A API
--     deixa de decidir pelo relógio dela.
--   * `uj.lembrar_pendentes` e `uj.avisar_banda`: os corpos de 0034, trocando a conta repetida
--     pelas funções acima. Mesmo comportamento.

create function uj.antes_do_fim_marcado(p_inicio timestamptz, p_duracao_min int) returns boolean
  language sql stable
  set search_path = pg_catalog, uj
  as $$ select p_inicio + make_interval(mins => p_duracao_min) > now() $$;

create function uj.pode_lembrar_pendentes(p_evento uuid) returns boolean
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select uj.nivel_gravavel_no_contexto() >= 20
        or (uj.nivel_gravavel_no_contexto() >= 10 and uj.lidera_ministerio_do_evento(p_evento))
  $$;

-- Igual à de 0034, com as regras acima.
create or replace function uj.lembrar_pendentes(p_evento uuid, p_simular boolean default false)
  returns table (pendentes integer, lembraveis integer, lembradas integer)
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  ev uj.eventos;
  r record;
  n_pendentes int := 0;
  n_lembraveis int := 0;
begin
  if not uj.pode_lembrar_pendentes(p_evento) then
    raise exception 'sem permissao' using errcode = '42501';
  end if;
  select * into ev from uj.eventos where id = p_evento and comunidade_id = uj.comunidade_atual();
  if not found then
    raise exception 'encontro nao encontrado' using errcode = 'UJ101';
  end if;
  if ev.status not in ('publicado', 'adiado')
     or not uj.antes_do_fim_marcado(ev.inicio, ev.duracao_min) then
    raise exception 'encontro nao publicado ou ja terminou' using errcode = 'UJ102';
  end if;
  -- Uma linha por PESSOA (quem tem duas convocações pendentes recebe um lembrete só).
  for r in select distinct v.conta_id
             from uj.atribuicoes a join uj.vinculos v on v.id = a.vinculo_id
            where a.evento_id = ev.id and a.comunidade_id = ev.comunidade_id
              and a.estado = 'pendente' and v.estado = 'ativo' loop
    -- Quem pede o lembrete não conta (nem é avisado) mesmo que também esteja pendente.
    if r.conta_id is not distinct from uj.conta_atual() then
      continue;
    end if;
    n_pendentes := n_pendentes + 1;
    -- Quem já foi lembrado nas últimas 24 h espera.
    if exists (select 1 from uj.notificacoes n
                where n.conta_id = r.conta_id and n.recurso_id = ev.id
                  and n.titulo = 'Falta responder' and n.criado_em > now() - interval '24 hours') then
      continue;
    end if;
    n_lembraveis := n_lembraveis + 1;
    if not p_simular then
      perform uj.enfileirar_notificacao(ev.comunidade_id, r.conta_id, 'escalas', 'evento', ev.id,
        'Falta responder', 'Você ainda não respondeu a uma convocação. Abra o app para responder.');
    end if;
  end loop;
  if p_simular then
    return query select n_pendentes, n_lembraveis, 0;
    return;
  end if;
  -- As criadas nesta transação têm o instante dela: é quem de fato vai receber
  -- (preferência desligada, cota do dia e deduplicação de 1 h ficam de fora).
  return query select n_pendentes, n_lembraveis,
    (select count(*)::int from uj.notificacoes n
      where n.recurso_id = ev.id and n.titulo = 'Falta responder' and n.criado_em = now());
end
$$;

-- "Lembrar os N" do cartão do Início: quantas pessoas o lembrete alcançaria agora. Zero (nunca
-- erro) quando o lembrete não vale: é um número auxiliar e não pode derrubar a tela.
create function uj.lembraveis_do_encontro(p_evento uuid) returns integer
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  ev uj.eventos;
begin
  if not uj.pode_lembrar_pendentes(p_evento) then
    return 0;
  end if;
  select * into ev from uj.eventos where id = p_evento and comunidade_id = uj.comunidade_atual();
  if not found or ev.status not in ('publicado', 'adiado')
     or not uj.antes_do_fim_marcado(ev.inicio, ev.duracao_min) then
    return 0;
  end if;
  return (select l.lembraveis from uj.lembrar_pendentes(p_evento, true) l);
end
$$;

-- Igual à de 0034, com a mesma regra de "ainda não terminou".
create or replace function uj.avisar_banda(p_evento uuid, p_atribuicoes uuid[]) returns integer
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  ev uj.eventos;
  r record;
  enviadas int;
begin
  if uj.nivel_gravavel_no_contexto() < 20
     and not (uj.nivel_gravavel_no_contexto() >= 10 and uj.lidera_ministerio_do_evento(p_evento)) then
    raise exception 'sem permissao' using errcode = '42501';
  end if;
  select * into ev from uj.eventos where id = p_evento and comunidade_id = uj.comunidade_atual();
  if not found then
    raise exception 'encontro nao encontrado' using errcode = 'UJ101';
  end if;
  if ev.status <> 'publicado' or not uj.antes_do_fim_marcado(ev.inicio, ev.duracao_min) then
    raise exception 'encontro nao publicado ou ja terminou' using errcode = 'UJ102';
  end if;
  -- Só quem ainda pode tocar (não recusou) e só convocações deste encontro e desta comunidade.
  for r in select v.conta_id from uj.atribuicoes a join uj.vinculos v on v.id = a.vinculo_id
            where a.evento_id = ev.id and a.comunidade_id = ev.comunidade_id
              and a.id = any (p_atribuicoes) and a.estado <> 'recusada'
            group by v.conta_id loop
    perform uj.enfileirar_notificacao(ev.comunidade_id, r.conta_id, 'escalas', 'evento', ev.id,
      'Repertório atualizado', 'O repertório do louvor foi atualizado. Abra o app para ver.');
  end loop;
  -- As criadas nesta transação têm o instante dela: é quem de fato vai receber.
  select count(*) into enviadas from uj.notificacoes
   where recurso_id = ev.id and tipo = 'escalas' and titulo = 'Repertório atualizado'
     and criado_em = now();
  return enviadas;
end
$$;

revoke execute on function uj.antes_do_fim_marcado(timestamptz, int),
  uj.pode_lembrar_pendentes(uuid), uj.lembraveis_do_encontro(uuid) from public;
grant execute on function uj.lembraveis_do_encontro(uuid) to uj_api;
