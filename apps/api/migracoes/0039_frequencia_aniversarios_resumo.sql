-- Frequência por pessoa, aniversários e resumo do mês (D94), 30/11/2026.
--
--   * Aniversário: só dia e mês, NUNCA o ano (minimização: o app continua sem data de nascimento,
--     só com a faixa de idade de 0012). Opcional, preenchido pela própria pessoa, e só aparece para
--     as comunidades com `mostrar_aniversario` ligado (o padrão é desligado), e nunca para quem
--     bloqueou a pessoa (D35). Excluir a conta apaga.
--   * Frequência: quantas vezes cada pessoa esteve nos últimos encontros que contam para ela (do
--     Geral ou de um ministério dela, publicados ou encerrados, em que a presença foi usada), e
--     quem "sumiu". A organização vê todos; o líder, só quem está nos ministérios que ele lidera e
--     só os encontros desses ministérios; a própria pessoa, a sua. Não gera ação automática.
--   * Resumo do mês: só números, sem nome, para a organização levar à comissão da igreja.
--
-- Tudo de leitura passa por funções SECURITY DEFINER que conferem a comunidade e o nível (ou a
-- liderança) do contexto: a API confere antes, e o banco segura de novo se a API errar.
-- Texto de pedido de oração não passa por nada disto.

-- ================================================================ 1. aniversário

alter table uj.contas
  add column aniversario_dia smallint,
  add column aniversario_mes smallint,
  add column mostrar_aniversario boolean not null default false,
  -- Dia e mês juntos ou nenhum: aniversário pela metade não existe.
  add constraint contas_aniversario_completo
    check ((aniversario_dia is null) = (aniversario_mes is null)),
  -- 29/02 é aceito (quem nasceu nele existe); 31/04 e 30/02, não.
  add constraint contas_aniversario_valido
    check (aniversario_mes is null
           or (aniversario_mes between 1 and 12
               and aniversario_dia between 1 and
                   case when aniversario_mes = 2 then 29
                        when aniversario_mes in (4, 6, 9, 11) then 30
                        else 31 end)),
  -- Sem data não há o que mostrar: apagar a data desliga o "mostrar" junto.
  add constraint contas_mostrar_aniversario_com_data
    check (not mostrar_aniversario or aniversario_dia is not null);

-- A própria conta grava (a política `contas_api_editar` de 0001 já limita à linha dela).
grant update (aniversario_dia, aniversario_mes, mostrar_aniversario) on uj.contas to uj_api;

-- Igual à de 0018, apagando também o aniversário: excluir a conta não deixa dia e mês para trás.
create or replace function uj.limpar_identidade_ao_anonimizar() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
begin
  if new.estado = 'anonimizada' and old.estado is distinct from 'anonimizada' then
    new.avatar_icone := null;
    new.avatar_cor := null;
    new.aniversario_dia := null;
    new.aniversario_mes := null;
    new.mostrar_aniversario := false;
    delete from uj.contas_provedores where conta_id = new.id;
    delete from uj.fotos_contas where conta_id = new.id;
  end if;
  return new;
end
$$;

-- A próxima data (a partir de `p_hoje`, inclusive) em que cai o aniversário de dia e mês dados.
-- Quem nasceu em 29/02 faz aniversário em 28/02 nos anos que não são bissextos. Pura (sem tabela):
-- os testes conferem a virada de ano e o 29/02 com datas fixas.
create function uj.proximo_aniversario(p_hoje date, p_dia int, p_mes int) returns date
  language sql immutable
  set search_path = pg_catalog
  as $$
    select min(x.d)
      from (select case when p_mes = 2 and p_dia = 29
                         and not ((a % 4 = 0 and a % 100 <> 0) or a % 400 = 0)
                        then make_date(a, 2, 28)
                        else make_date(a, p_mes, p_dia) end as d
              from (values (extract(year from p_hoje)::int),
                           (extract(year from p_hoje)::int + 1)) anos (a)) x
     where x.d >= p_hoje
  $$;
revoke all on function uj.proximo_aniversario(date, int, int) from public;

-- Quem faz aniversário de `p_hoje` até `p_hoje` + `p_dias` - 1, entre as pessoas com vínculo
-- ATIVO na comunidade do contexto e conta ativa que ligaram "mostrar", menos quem a conta do
-- contexto bloqueou (D35: o bloqueio esconde a pessoa de quem bloqueou, aqui como nas outras
-- listas). `data` é a próxima ocorrência (AAAA-MM-DD), já com o 28/02 de quem nasceu em 29/02.
-- Nada sai sem vínculo ativo de quem pede (nível 10+). O ano de nascimento nunca existe no banco.
-- Interna, sem grant: `p_hoje` existe para os testes fixarem a data (chamada como superusuário);
-- a API só alcança `uj.aniversariantes`, que usa o "hoje" do fuso da comunidade e não aceita data.
create function uj.aniversariantes_em(p_dias int, p_hoje date)
  returns table (vinculo_id uuid, nome text, dia int, mes int, em_dias int, data text)
  language sql stable
  set search_path = pg_catalog, uj
  as $$
    with gente as (
      select v.id, a.nome, a.aniversario_dia::int as dia, a.aniversario_mes::int as mes,
             uj.proximo_aniversario(p_hoje, a.aniversario_dia, a.aniversario_mes) as quando
        from uj.vinculos v
        join uj.contas a on a.id = v.conta_id and a.estado = 'ativa'
       where v.comunidade_id = uj.comunidade_atual() and v.estado = 'ativo'
         and uj.nivel_no_contexto() >= 10
         and p_dias between 1 and 31
         and a.mostrar_aniversario and a.aniversario_dia is not null
         and not (a.id = any (uj.contas_bloqueadas_no_contexto()))
    )
    select g.id, g.nome, g.dia, g.mes, (g.quando - p_hoje)::int, to_char(g.quando, 'YYYY-MM-DD')
      from gente g
     where g.quando - p_hoje < p_dias
     order by g.quando, g.nome, g.id
  $$;
revoke all on function uj.aniversariantes_em(int, date) from public;

-- A que a API chama: "hoje" é a data no fuso da comunidade (o padrão é America/Sao_Paulo).
create function uj.aniversariantes(p_dias int)
  returns table (vinculo_id uuid, nome text, dia int, mes int, em_dias int, data text)
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select x.vinculo_id, x.nome, x.dia, x.mes, x.em_dias, x.data
      from uj.comunidades c
      cross join lateral uj.aniversariantes_em(p_dias, (now() at time zone c.fuso)::date) x
     where c.id = uj.comunidade_atual()
     order by x.em_dias, x.nome, x.vinculo_id
  $$;
revoke all on function uj.aniversariantes(int) from public;
grant execute on function uj.aniversariantes(int) to uj_api;

-- ================================================================ 2. frequência

-- A regra de quais encontros contam para uma pessoa (a mesma em todo escopo, na lista e na ficha,
-- para a mesma pergunta dar a mesma resposta):
--   * só encontros publicados ou encerrados (rascunho, adiado e cancelado nunca contam);
--   * só os do Geral (sem ministério) ou de um ministério de que ela participa hoje, com o
--     ministério não arquivado: ninguém "falta" à reunião de um ministério que não é o dela;
--   * para o líder, além disso, só os dos ministérios que ele lidera (a interseção; o Geral fica
--     de fora, porque não é dele). A organização e a própria pessoa veem o Geral e todos os dela.
-- Na contagem entram os últimos N desses que já terminaram e tiveram ao menos uma presença
-- registrada (onde a presença não foi usada, ninguém faltou), e só os que terminaram depois de a
-- pessoa entrar (ou em que ela esteve). A última presença e o teste dos 120 dias de "sumida"
-- olham as presenças sob a mesma regra e o mesmo escopo, sem o limite dos N: nada vaza ao líder
-- sobre o que a pessoa faz fora dos ministérios dele.

-- O escopo de quem pede: null, sem recorte de ministério (a organização; ou a própria pessoa,
-- quando `p_vinculo` é ela); uma lista, só os encontros desses ministérios (o líder).
--   `p_vinculo` nulo: a lista de pessoas (organização ou líder). Preenchido: uma pessoa.
-- Erros: sem vínculo ativo ou sem direito, 42501 (403); pessoa que não é desta comunidade, ou que
-- quem pede não enxerga nas listas (desativada para quem não é admin), P0002 (404). A existência
-- vem antes da permissão: 404 antes de 403, como em toda rota.
create function uj.escopo_da_frequencia(p_vinculo uuid) returns uuid[]
  language plpgsql stable security definer
  set search_path = pg_catalog, uj
  as $$
declare
  nivel int := uj.nivel_no_contexto();
  lidero uuid[] := uj.ministerios_que_lidero();
  dele uuid[];
begin
  if nivel < 10 then
    raise exception 'sem permissao' using errcode = '42501';
  end if;
  if p_vinculo is not null then
    if not exists (select 1 from uj.vinculos v
                    where v.id = p_vinculo and v.comunidade_id = uj.comunidade_atual()
                      and (v.estado = 'ativo' or nivel >= 30)) then
      raise exception 'pessoa nao encontrada' using errcode = 'P0002';
    end if;
    if nivel >= 20 or p_vinculo = uj.vinculo_da_conta_no_contexto() then
      return null;
    end if;
    -- O líder vê a pessoa só pelos ministérios que ele lidera E de que ela participa.
    dele := array(select p.ministerio_id from uj.ministerio_participantes p
                   where p.vinculo_id = p_vinculo and p.ministerio_id = any (lidero)
                   order by p.ministerio_id);
    if cardinality(dele) = 0 then
      raise exception 'sem permissao' using errcode = '42501';
    end if;
    return dele;
  end if;
  if nivel >= 20 then
    return null;
  end if;
  if cardinality(lidero) = 0 then
    raise exception 'sem permissao' using errcode = '42501';
  end if;
  return lidero;
end
$$;
revoke all on function uj.escopo_da_frequencia(uuid) from public;

-- Os últimos `p_encontros` encontros do escopo que podem contar para alguém (a primeira e a
-- terceira regra acima, sem o recorte por pessoa): é o "N encontros considerados" da lista.
-- Interna: só as funções de frequência chamam, depois de conferir o escopo.
create function uj.ultimos_encontros_com_presenca(p_escopo uuid[], p_encontros int)
  returns table (evento_id uuid, titulo text, inicio timestamptz, fim timestamptz, ordem int)
  language sql stable
  set search_path = pg_catalog, uj
  as $$
    select e.id, e.titulo, e.inicio, e.inicio + make_interval(mins => e.duracao_min),
           (row_number() over (order by e.inicio desc, e.id))::int
      from uj.eventos e
     where e.comunidade_id = uj.comunidade_atual()
       and e.status in ('publicado', 'encerrado')
       and e.inicio + make_interval(mins => e.duracao_min) < now()
       and (p_escopo is null or e.ministerio_id = any (p_escopo))
       and exists (select 1 from uj.presencas p where p.evento_id = e.id)
     order by e.inicio desc, e.id
     limit p_encontros
  $$;
revoke all on function uj.ultimos_encontros_com_presenca(uuid[], int) from public;

-- O cálculo da frequência, num lugar só, para as pessoas `p_vinculos` sob o escopo `p_escopo`.
-- Uma linha por (pessoa, encontro que conta para ela), do mais recente (ordem 1) para o mais
-- antigo, com "esteve ou não"; quem não tem encontro que conte sai numa linha só, com o encontro
-- nulo. Em toda linha, a última presença e se ela veio nos últimos 120 dias (sob a mesma regra).
-- As presenças saem de UM conjunto (pessoa, encontro, início), montado uma vez e agregado por
-- pessoa, em vez de uma busca por pessoa e encontro. Os candidatos são os N mais recentes de
-- cada ministério e do Geral: os N de qualquer pessoa estão entre eles, e a grade pessoa x
-- encontro fica limitada a (ministérios + 1) x N por pessoa.
-- Interna: quem chama confere o escopo antes.
create function uj.calcular_frequencia(p_escopo uuid[], p_encontros int, p_vinculos uuid[])
  returns table (vinculo_id uuid, evento_id uuid, titulo text, inicio timestamptz,
                 presente boolean, ordem int, ultima_presenca timestamptz,
                 veio_em_120_dias boolean)
  language sql stable
  set search_path = pg_catalog, uj
  as $$
    with gente as (
      select v.id, v.criado_em from uj.vinculos v
       where v.id = any (p_vinculos) and v.comunidade_id = uj.comunidade_atual()
    ), dela as (
      -- Participação atual em ministério não arquivado.
      select mp.vinculo_id, mp.ministerio_id
        from uj.ministerio_participantes mp
        join uj.ministerios m on m.id = mp.ministerio_id and m.arquivado_em is null
       where mp.vinculo_id in (select g.id from gente g)
    ), valido as (
      select e.id, e.titulo, e.ministerio_id, e.inicio,
             e.inicio + make_interval(mins => e.duracao_min) as fim
        from uj.eventos e
       where e.comunidade_id = uj.comunidade_atual()
         and e.status in ('publicado', 'encerrado')
         and e.inicio < now()
         and (p_escopo is null or e.ministerio_id = any (p_escopo))
    ), pres as (
      -- Cada presença em nome da pessoa ou pela inscrição dela, só onde o encontro conta para ela.
      select distinct x.vinculo_id, e.id as evento_id, e.inicio
        from uj.presencas p
        join valido e on e.id = p.evento_id
        left join uj.inscricoes i on i.id = p.inscricao_id
        cross join lateral (select coalesce(p.vinculo_id, i.vinculo_id) as vinculo_id) x
        join gente g on g.id = x.vinculo_id
        left join dela d on d.vinculo_id = x.vinculo_id and d.ministerio_id = e.ministerio_id
       where e.ministerio_id is null or d.vinculo_id is not null
    ), cand as (
      select c.id, c.titulo, c.ministerio_id, c.inicio, c.fim
        from (select u.*,
                     row_number() over (partition by u.ministerio_id
                                        order by u.inicio desc, u.id) as n
                from valido u
               where u.fim < now()
                 and exists (select 1 from uj.presencas p where p.evento_id = u.id)) c
       where c.n <= p_encontros
    ), pares as (
      select g.id as vinculo_id, g.criado_em, c.id as evento_id, c.titulo, c.inicio, c.fim,
             row_number() over (partition by g.id order by c.inicio desc, c.id) as n
        from gente g
        cross join cand c
        left join dela d on d.vinculo_id = g.id and d.ministerio_id = c.ministerio_id
       where c.ministerio_id is null or d.vinculo_id is not null
    ), contam as (
      select r.vinculo_id, r.evento_id, r.titulo, r.inicio, pr.vinculo_id is not null as presente
        from pares r
        left join pres pr on pr.vinculo_id = r.vinculo_id and pr.evento_id = r.evento_id
       where r.n <= p_encontros
         and (pr.vinculo_id is not null or r.criado_em < r.fim)
    ), por_pessoa as (
      select g.id, max(pr.inicio) as ultima,
             coalesce(bool_or(pr.inicio >= now() - interval '120 days'), false) as veio
        from gente g
        left join pres pr on pr.vinculo_id = g.id
       group by g.id
    )
    select pp.id, c.evento_id, c.titulo, c.inicio, c.presente,
           case when c.evento_id is not null
                then (row_number() over (partition by pp.id
                                         order by c.inicio desc, c.evento_id))::int end,
           pp.ultima, pp.veio
      from por_pessoa pp
      left join contam c on c.vinculo_id = pp.id
  $$;
revoke all on function uj.calcular_frequencia(uuid[], int, uuid[]) from public;

create function uj.conferir_quantidade_de_encontros(p_encontros int) returns void
  language plpgsql immutable
  set search_path = pg_catalog
  as $$
begin
  if p_encontros is null or p_encontros not between 1 and 20 then
    raise exception 'quantidade de encontros invalida' using errcode = '22023';
  end if;
end
$$;
revoke all on function uj.conferir_quantidade_de_encontros(int) from public;

-- Os encontros considerados, do mais recente (ordem 1) para o mais antigo. Sem `p_vinculo`: os
-- últimos N do escopo de quem pede (o teto da lista). Com `p_vinculo`: os que contam para essa
-- pessoa (os mesmos da ficha). Só título e data: nada de pessoa.
create function uj.encontros_considerados(p_encontros int, p_vinculo uuid default null)
  returns table (evento_id uuid, titulo text, inicio timestamptz, ordem int)
  language plpgsql stable security definer
  set search_path = pg_catalog, uj
  as $$
#variable_conflict use_column
declare
  escopo uuid[] := uj.escopo_da_frequencia(p_vinculo);
begin
  perform uj.conferir_quantidade_de_encontros(p_encontros);
  if p_vinculo is null then
    return query
      select u.evento_id, u.titulo, u.inicio, u.ordem
        from uj.ultimos_encontros_com_presenca(escopo, p_encontros) u
       order by u.ordem;
  else
    return query
      select c.evento_id, c.titulo, c.inicio, c.ordem
        from uj.calcular_frequencia(escopo, p_encontros, array[p_vinculo]) c
       where c.evento_id is not null
       order by c.ordem;
  end if;
end
$$;
revoke all on function uj.encontros_considerados(int, uuid) from public;
grant execute on function uj.encontros_considerados(int, uuid) to uj_api;

-- A frequência de cada pessoa que o contexto pode ver (`p_vinculo` nulo) ou de uma só.
--   presencas        em quantos dos encontros que contam para ela ela esteve;
--   encontros        quantos encontros contam para ela (até N);
--   ultima_presenca  início do último encontro, sob a regra, em que ela esteve, sem o limite dos N;
--   sumida           ao menos 3 encontros contam para ela, ela esteve em algum encontro (sob a
--                    regra) nos últimos 120 dias e faltou aos 3 mais recentes que contam para
--                    ela. Quem nunca veio, ou não vem há mais de 120 dias, não "sumiu agora".
-- Nome como nas outras listas (conta excluída: "Pessoa removida"). Sumidas primeiro, depois nome.
create function uj.frequencia_das_pessoas(p_encontros int, p_vinculo uuid default null)
  returns table (vinculo_id uuid, nome text, presencas int, encontros int,
                 ultima_presenca timestamptz, sumida boolean)
  language plpgsql stable security definer
  set search_path = pg_catalog, uj
  as $$
#variable_conflict use_column
declare
  escopo uuid[] := uj.escopo_da_frequencia(p_vinculo);
begin
  perform uj.conferir_quantidade_de_encontros(p_encontros);
  return query
    with gente as (
      select v.id,
             case when a.estado = 'anonimizada' then 'Pessoa removida' else a.nome end as nome
        from uj.vinculos v
        join uj.contas a on a.id = v.conta_id
       where v.comunidade_id = uj.comunidade_atual()
         and (case when p_vinculo is not null then v.id = p_vinculo
                   else v.estado = 'ativo'
                        and (escopo is null
                             or exists (select 1 from uj.ministerio_participantes mp
                                         where mp.vinculo_id = v.id
                                           and mp.ministerio_id = any (escopo))) end)
    ), calc as (
      select * from uj.calcular_frequencia(escopo, p_encontros, array(select g.id from gente g))
    ), somas as (
      select c.vinculo_id as id,
             (count(c.evento_id) filter (where c.presente))::int as presencas,
             count(c.evento_id)::int as encontros,
             coalesce(bool_or(c.presente and c.ordem <= 3), false) as veio_nos_3,
             max(c.ultima_presenca) as ultima,
             bool_or(c.veio_em_120_dias) as veio
        from calc c
       group by c.vinculo_id
    ), final as (
      select g.id, g.nome, s.presencas, s.encontros, s.ultima,
             s.encontros >= 3 and not s.veio_nos_3 and s.veio as sumida
        from gente g
        join somas s on s.id = g.id
    )
    select f.id, f.nome, f.presencas, f.encontros, f.ultima, f.sumida
      from final f
     order by f.sumida desc, f.nome, f.id;
end
$$;
revoke all on function uj.frequencia_das_pessoas(int, uuid) from public;
grant execute on function uj.frequencia_das_pessoas(int, uuid) to uj_api;

-- Os encontros que contam para UMA pessoa, com "esteve ou não", sob o escopo de
-- `escopo_da_frequencia`: a organização e a própria pessoa, o Geral e os ministérios dela; o
-- líder, só os dos ministérios que ele lidera e de que ela participa. Sai do mesmo cálculo da
-- lista, então os números batem com a linha dela.
create function uj.frequencia_da_pessoa(p_vinculo uuid, p_encontros int)
  returns table (evento_id uuid, titulo text, inicio timestamptz, presente boolean)
  language plpgsql stable security definer
  set search_path = pg_catalog, uj
  as $$
#variable_conflict use_column
declare
  escopo uuid[] := uj.escopo_da_frequencia(p_vinculo);
begin
  perform uj.conferir_quantidade_de_encontros(p_encontros);
  return query
    select c.evento_id, c.titulo, c.inicio, c.presente
      from uj.calcular_frequencia(escopo, p_encontros, array[p_vinculo]) c
     where c.evento_id is not null
     order by c.ordem;
end
$$;
revoke all on function uj.frequencia_da_pessoa(uuid, int) from public;
grant execute on function uj.frequencia_da_pessoa(uuid, int) to uj_api;

-- ================================================================ 3. resumo do mês

-- Os números de um mês (`p_mes` é o primeiro dia dele), só para a organização (nível 20+). Só
-- contagens: nenhum nome, contato ou conteúdo. Encontro "do mês" é o que começou no mês, na data
-- local do fuso do encontro (como os relatórios); as outras datas usam o fuso da comunidade.
--   primeiroMes           mês (AAAA-MM) em que a comunidade foi criada: antes dele não há o que
--                         contar, e pedir um mês anterior é erro (22023, 400 na API);
--   encontrosRealizados   encontros publicados ou encerrados do mês que já terminaram (a mesma
--                         regra de status da frequência: rascunho, adiado e cancelado não contam);
--   encontrosCancelados   encontros cancelados do mês;
--   presencasRegistradas  presenças registradas nos encontros realizados (inclui inscritos de fora
--                         e chegadas avulsas);
--   pessoasPresentes      vínculos distintos com presença (em nome deles ou pela inscrição) em
--                         encontro realizado;
--   pessoasQueServiram    vínculos distintos com convocação confirmada em encontro realizado;
--   convocacoes           convocações dos encontros realizados: total = confirmadas + recusadas +
--                         semResposta (pendentes) + pediramTroca (substituição pedida);
--   pessoasNovas          vínculos da comunidade criados no mês (quem passou a ativo no mês);
--   sumidas               só no mês atual: a contagem de HOJE da regra de `frequencia_das_pessoas`
--                         (8 encontros). Em mês passado é nulo: a regra olha o presente, e um
--                         número de hoje num mês antigo seria lido como se fosse daquele mês;
--   aniversariantesDoMes  quantas pessoas com vínculo ativo e "mostrar" ligado fazem aniversário
--                         no mês;
--   porMinisterio         encontros realizados e presenças por ministério: os ativos sempre, os
--                         arquivados só se tiveram encontro no mês, e o Geral (ministerioId nulo)
--                         só se teve encontro no mês.
create function uj.resumo_do_mes(p_mes date) returns jsonb
  language plpgsql stable security definer
  set search_path = pg_catalog, uj
  as $$
declare
  com uuid := uj.comunidade_atual();
  fuso_com text;
  primeiro date;
  atual date;
  ate date := (p_mes + interval '1 month')::date;
  r jsonb;
begin
  if uj.nivel_no_contexto() < 20 then
    raise exception 'sem permissao' using errcode = '42501';
  end if;
  select c.fuso, date_trunc('month', c.criado_em at time zone c.fuso)::date,
         date_trunc('month', now() at time zone c.fuso)::date
    into fuso_com, primeiro, atual
    from uj.comunidades c where c.id = com;
  if p_mes is null or extract(day from p_mes) <> 1 or p_mes < primeiro then
    raise exception 'mes invalido' using errcode = '22023';
  end if;
  with realizados as (
    select e.id, e.ministerio_id from uj.eventos e
     where e.comunidade_id = com and e.status in ('publicado', 'encerrado')
       and e.inicio + make_interval(mins => e.duracao_min) <= now()
       and (e.inicio at time zone e.fuso)::date >= p_mes
       and (e.inicio at time zone e.fuso)::date < ate
  ), pres as (
    select p.evento_id, x.ministerio_id, coalesce(p.vinculo_id, i.vinculo_id) as vinculo_id
      from uj.presencas p
      join realizados x on x.id = p.evento_id
      left join uj.inscricoes i on i.id = p.inscricao_id
  ), conv as (
    select a.vinculo_id, a.estado from uj.atribuicoes a
     where a.evento_id in (select id from realizados)
  ), por_grupo as (
    -- Encontros e presenças por ministério (o Geral é o grupo de ministério nulo).
    select x.ministerio_id, count(*)::int as encontros,
           (select count(*) from pres p
             where p.ministerio_id is not distinct from x.ministerio_id)::int as presencas
      from realizados x
     group by x.ministerio_id
  )
  select jsonb_build_object(
    'primeiroMes', to_char(primeiro, 'YYYY-MM'),
    'encontrosRealizados', (select count(*) from realizados),
    'encontrosCancelados', (select count(*) from uj.eventos e
                             where e.comunidade_id = com and e.status = 'cancelado'
                               and (e.inicio at time zone e.fuso)::date >= p_mes
                               and (e.inicio at time zone e.fuso)::date < ate),
    'presencasRegistradas', (select count(*) from pres),
    'pessoasPresentes', (select count(distinct p.vinculo_id) from pres p
                          where p.vinculo_id is not null),
    'pessoasQueServiram', (select count(distinct c.vinculo_id) from conv c
                            where c.estado = 'confirmada'),
    'convocacoes', jsonb_build_object(
      'total', (select count(*) from conv),
      'confirmadas', (select count(*) from conv c where c.estado = 'confirmada'),
      'recusadas', (select count(*) from conv c where c.estado = 'recusada'),
      'semResposta', (select count(*) from conv c where c.estado = 'pendente'),
      'pediramTroca', (select count(*) from conv c where c.estado = 'substituicao_pedida')),
    'pessoasNovas', (select count(*) from uj.vinculos v
                      where v.comunidade_id = com
                        and (v.criado_em at time zone fuso_com)::date >= p_mes
                        and (v.criado_em at time zone fuso_com)::date < ate),
    'sumidas', case when p_mes = atual
                    then (select count(*) from uj.frequencia_das_pessoas(8) f where f.sumida)
               end,
    'aniversariantesDoMes', (select count(*) from uj.vinculos v
                              join uj.contas a on a.id = v.conta_id and a.estado = 'ativa'
                             where v.comunidade_id = com and v.estado = 'ativo'
                               and a.mostrar_aniversario
                               and a.aniversario_mes = extract(month from p_mes)),
    'porMinisterio', (
      select coalesce(jsonb_agg(jsonb_build_object('ministerioId', x.id, 'nome', x.nome,
                                                   'encontros', x.encontros,
                                                   'presencas', x.presencas)
                                order by x.geral, lower(x.nome)), '[]')
        from (select m.id, m.nome, coalesce(g.encontros, 0) as encontros,
                     coalesce(g.presencas, 0) as presencas, false as geral
                from uj.ministerios m
                left join por_grupo g on g.ministerio_id = m.id
               where m.comunidade_id = com
                 and (m.arquivado_em is null or g.encontros > 0)
              union all
              select null, 'Geral', g.encontros, g.presencas, true
                from por_grupo g
               where g.ministerio_id is null) x)
  ) into r;
  return r;
end
$$;
revoke all on function uj.resumo_do_mes(date) from public;
grant execute on function uj.resumo_do_mes(date) to uj_api;
