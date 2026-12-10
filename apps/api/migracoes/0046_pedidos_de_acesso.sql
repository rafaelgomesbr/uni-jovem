-- Acesso por pedido (ADR 0013, F26), 10/12/2026.
--
--   * A igreja pede acesso pelo site (sem conta) ou pelo app (com a conta aberta); os dois caem
--     na mesma fila, que é da PLATAFORMA: a tabela não tem comunidade, não tem política para o
--     papel da API (tabela sem política é tabela sem acesso) e só se chega a ela pelas funções
--     abaixo. Só o Criador lê a fila e muda o estado; quem pediu pelo app lê só o próprio pedido.
--   * Dado pessoal: o mínimo para responder (nome, e-mail, igreja, cidade, WhatsApp opcional e o
--     recado). O recado nunca vai para log, push, e-mail ou auditoria.
--   * Guarda: 12 meses depois de encerrado (ou de criado, se ninguém respondeu). Excluir a conta
--     apaga o pedido feito por ela. A cópia dos dados da conta leva o pedido.
--   * Contra abuso: um pedido em aberto por conta e por e-mail, e um teto por dia para o
--     formulário do site (o limite por IP fica na API).

create table uj.pedidos_de_acesso (
  id uuid primary key default gen_random_uuid(),
  origem text not null check (origem in ('site', 'app')),
  -- Só no pedido feito pelo app. A conta é anonimizada, não apagada: o gatilho abaixo apaga o pedido.
  conta_id uuid references uj.contas (id),
  nome text not null check (length(btrim(nome)) between 2 and 120),
  email text not null check (email = lower(email) and email like '%_@_%' and length(email) <= 254),
  igreja text not null check (length(btrim(igreja)) between 2 and 120),
  cidade text not null check (length(btrim(cidade)) between 2 and 80),
  whatsapp text check (whatsapp ~ '^\+[1-9][0-9]{7,14}$'),
  recado text check (length(recado) <= 500),
  idioma text not null default 'pt-BR' check (idioma in ('pt-BR', 'en', 'es')),
  estado text not null default 'novo'
    check (estado in ('novo', 'em_conversa', 'atendido', 'recusado')),
  -- Do Criador, para lembrar a conversa. Nunca aparece para quem pediu.
  anotacao text check (length(anotacao) <= 500),
  -- A comunidade criada para este pedido, quando atendido.
  comunidade_criada_id uuid references uj.comunidades (id) on delete set null,
  criado_em timestamptz not null default now(),
  decidido_em timestamptz,
  decidido_por uuid references uj.contas (id),
  check ((origem = 'app') = (conta_id is not null)),
  check ((estado in ('atendido', 'recusado')) = (decidido_em is not null))
);
create index pedidos_de_acesso_fila on uj.pedidos_de_acesso (estado, criado_em desc);
create index pedidos_de_acesso_conta on uj.pedidos_de_acesso (conta_id);
create index pedidos_de_acesso_comunidade on uj.pedidos_de_acesso (comunidade_criada_id);
create index pedidos_de_acesso_decidido_por on uj.pedidos_de_acesso (decidido_por);
-- Um pedido em aberto por e-mail no site e um por conta no app: repetir não cria outro. O pedido
-- do app não "herda" o do site com o mesmo e-mail (o e-mail da conta pode não estar confirmado):
-- os dois aparecem na fila, com o mesmo e-mail, e o Criador vê que são da mesma pessoa.
create unique index pedidos_de_acesso_um_aberto_por_email
  on uj.pedidos_de_acesso (email) where origem = 'site' and estado in ('novo', 'em_conversa');
create unique index pedidos_de_acesso_um_aberto_por_conta
  on uj.pedidos_de_acesso (conta_id) where estado in ('novo', 'em_conversa');

alter table uj.pedidos_de_acesso enable row level security;
-- Sem política e sem grant: o papel da API não lê nem grava direto.

-- Teto do formulário do site por dia, em todas as origens (o limite por IP fica na API).
create function uj.limite_diario_de_pedidos_de_acesso() returns int
  language sql immutable
  as $$ select 200 $$;

-- ---------------------------------------------------------------- pedir (app)

-- A conta aberta pede acesso para a igreja dela. Nome e e-mail vêm da conta. Devolve o pedido em
-- aberto (o novo, ou o que já existia) e se ele é novo. Pedir não exige 18 anos: é só o começo da
-- conversa; quem vai administrar aceita o termo do administrador ao receber a comunidade.
create function uj.pedir_acesso(p_igreja text, p_cidade text, p_whatsapp text, p_recado text,
                                p_idioma text)
  returns table (id uuid, novo boolean)
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  a uj.contas%rowtype;
  p uuid;
begin
  select * into a from uj.contas c where c.id = uj.conta_atual() and c.estado = 'ativa';
  if a.id is null then
    raise exception 'conta nao encontrada' using errcode = '42501';
  end if;
  insert into uj.pedidos_de_acesso as x (origem, conta_id, nome, email, igreja, cidade, whatsapp,
                                         recado, idioma)
    values ('app', a.id, a.nome, a.email, btrim(p_igreja), btrim(p_cidade),
            coalesce(nullif(btrim(p_whatsapp), ''), a.whatsapp), nullif(btrim(p_recado), ''),
            coalesce(a.idioma, p_idioma, 'pt-BR'))
    on conflict do nothing
  returning x.id into p;
  if p is not null then
    -- Auditoria sem igreja, cidade, contato nem recado.
    insert into uj.auditoria (conta_id, acao, recurso_tipo, recurso_id, detalhes)
      values (a.id, 'acesso.pedido', 'pedido_de_acesso', p::text,
              jsonb_build_object('origem', 'app'));
    return query select p, true;
    return;
  end if;
  return query select x.id, false from uj.pedidos_de_acesso x
                where x.estado in ('novo', 'em_conversa') and x.conta_id = a.id;
end
$$;

-- O pedido da própria conta (o mais recente), em palavras que a tela mostra. Sem a anotação.
create function uj.meu_pedido_de_acesso()
  returns table (id uuid, igreja text, cidade text, estado text, criado_em timestamptz)
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select p.id, p.igreja, p.cidade, p.estado, p.criado_em
      from uj.pedidos_de_acesso p
     where p.conta_id = uj.conta_atual()
     order by p.criado_em desc
     limit 1
  $$;

-- Desistir: a pessoa apaga o próprio pedido enquanto ele não foi atendido nem recusado.
create function uj.cancelar_meu_pedido_de_acesso(p_pedido uuid) returns boolean
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  n int;
begin
  delete from uj.pedidos_de_acesso x
   where x.id = p_pedido and x.conta_id = uj.conta_atual()
     and x.estado in ('novo', 'em_conversa');
  get diagnostics n = row_count;
  return n > 0;
end
$$;

-- ---------------------------------------------------------------- pedir (site)

-- Formulário público. Devolve verdadeiro quando o pedido é novo; falso quando já havia um em
-- aberto com o mesmo e-mail (a página responde igual nos dois casos, para não revelar nada).
create function uj.pedir_acesso_pelo_site(p_nome text, p_email text, p_igreja text, p_cidade text,
                                          p_whatsapp text, p_recado text, p_idioma text)
  returns boolean
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  p uuid;
begin
  if not uj.consumir_cota('pedidos-de-acesso:site', uj.limite_diario_de_pedidos_de_acesso()) then
    raise exception 'muitos pedidos de acesso hoje' using errcode = 'UJ115';
  end if;
  insert into uj.pedidos_de_acesso as x (origem, nome, email, igreja, cidade, whatsapp, recado,
                                         idioma)
    values ('site', btrim(p_nome), lower(btrim(p_email)), btrim(p_igreja), btrim(p_cidade),
            nullif(btrim(p_whatsapp), ''), nullif(btrim(p_recado), ''),
            coalesce(p_idioma, 'pt-BR'))
    on conflict do nothing
  returning x.id into p;
  if p is null then
    return false;
  end if;
  insert into uj.auditoria (acao, recurso_tipo, recurso_id, detalhes)
    values ('acesso.pedido', 'pedido_de_acesso', p::text, jsonb_build_object('origem', 'site'));
  return true;
end
$$;

-- ---------------------------------------------------------------- fila do Criador

-- `p_estado` nulo = todos; `p_id` nulo = a fila inteira (com ele, só aquele pedido).
create function uj.pedidos_de_acesso_da_plataforma(p_estado text, p_id uuid)
  returns table (id uuid, origem text, nome text, email text, igreja text, cidade text,
                 whatsapp text, recado text, idioma text, estado text, anotacao text,
                 comunidade_id uuid, comunidade_nome text, tem_conta boolean,
                 criado_em timestamptz, decidido_em timestamptz)
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select p.id, p.origem, p.nome, p.email, p.igreja, p.cidade, p.whatsapp, p.recado, p.idioma,
           p.estado, p.anotacao, p.comunidade_criada_id, c.nome,
           exists (select 1 from uj.contas a where a.email = p.email and a.estado = 'ativa'),
           p.criado_em, p.decidido_em
      from uj.pedidos_de_acesso p left join uj.comunidades c
        on c.id = p.comunidade_criada_id
     where uj.eh_criador() and (p_estado is null or p.estado = p_estado)
       and (p_id is null or p.id = p_id)
     order by p.estado = 'novo' desc, p.estado = 'em_conversa' desc, p.criado_em desc, p.id
     limit 200
  $$;

-- O Criador muda o estado e a anotação. `p_comunidade` só vale com `atendido` (a comunidade
-- criada para o pedido). Reabrir um pedido recusado é permitido (engano); pedido atendido não
-- muda mais (a comunidade já existe), e atender duas vezes ao mesmo tempo falha na segunda, que
-- desfaz a comunidade que ia criar. Devolve o id, ou nulo se o pedido não existe.
create function uj.decidir_pedido_de_acesso(p_pedido uuid, p_estado text, p_anotacao text,
                                            p_comunidade uuid)
  returns uuid
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  r uuid;
  atual text;
  encerra boolean := p_estado in ('atendido', 'recusado');
begin
  if not uj.eh_criador() then
    raise exception 'so o proprietario decide pedido de acesso' using errcode = '42501';
  end if;
  if p_estado not in ('novo', 'em_conversa', 'atendido', 'recusado') then
    raise exception 'estado invalido' using errcode = '22023';
  end if;
  if p_comunidade is not null
     and (p_estado <> 'atendido'
          or not exists (select 1 from uj.comunidades where id = p_comunidade)) then
    raise exception 'comunidade invalida para o pedido' using errcode = '22023';
  end if;
  select x.estado into atual from uj.pedidos_de_acesso x where x.id = p_pedido for update;
  if not found then
    return null;
  end if;
  if atual = 'atendido' then
    raise exception 'pedido ja atendido' using errcode = 'UJ117';
  end if;
  update uj.pedidos_de_acesso x
     set estado = p_estado,
         anotacao = nullif(btrim(p_anotacao), ''),
         comunidade_criada_id = case when p_estado = 'atendido'
                                     then coalesce(p_comunidade, x.comunidade_criada_id) end,
         decidido_em = case when encerra then coalesce(decidido_em, now()) else null end,
         decidido_por = case when encerra then uj.conta_atual() else null end
   where x.id = p_pedido
  returning x.id into r;
  return r;
exception
  -- Reabrir um pedido quando a mesma pessoa já tem outro em aberto.
  when unique_violation then
    raise exception 'ja ha pedido em aberto' using errcode = 'UJ116';
end
$$;

-- ---------------------------------------------------------------- conta excluída, cópia e guarda

-- Igual à de 0022, apagando também o pedido de acesso feito pela conta.
create or replace function uj.limpar_pedidos_ao_anonimizar() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
begin
  if new.estado = 'anonimizada' and old.estado <> 'anonimizada' then
    delete from uj.pedidos_de_entrada where conta_id = new.id;
    update uj.denuncias_de_comunidade set detalhe = null where denunciante_conta_id = new.id;
    delete from uj.pedidos_de_acesso where conta_id = new.id;
    update uj.pedidos_de_acesso set decidido_por = null where decidido_por = new.id;
  end if;
  return null;
end
$$;

-- Igual à de 0022, mais os pedidos de acesso da conta (sem a anotação do Criador).
create or replace function uj.meus_dados_da_abertura() returns jsonb
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select jsonb_build_object(
      'pedidosDeEntrada', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'comunidade', c.nome, 'origem', p.origem, 'mensagem', p.mensagem,
                 'estado', case p.estado when 'recusado' then 'nao_aprovado' else p.estado end,
                 'criadoEm', p.criado_em, 'respondidoEm', p.decidido_em)
               order by p.criado_em)
          from uj.pedidos_de_entrada p join uj.comunidades c on c.id = p.comunidade_id
         where p.conta_id = uj.conta_atual()), '[]'::jsonb),
      'denunciasDeComunidade', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'comunidade', c.nome, 'motivo', d.motivo, 'detalhe', d.detalhe,
                 'estado', d.estado, 'criadoEm', d.criado_em, 'resolvidaEm', d.resolvida_em)
               order by d.criado_em)
          from uj.denuncias_de_comunidade d join uj.comunidades c on c.id = d.comunidade_id
         where d.denunciante_conta_id = uj.conta_atual()), '[]'::jsonb),
      'pedidosDeAcesso', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'igreja', a.igreja, 'cidade', a.cidade, 'whatsapp', a.whatsapp,
                 'recado', a.recado, 'estado', a.estado, 'criadoEm', a.criado_em,
                 'respondidoEm', a.decidido_em)
               order by a.criado_em)
          from uj.pedidos_de_acesso a
         where a.conta_id = uj.conta_atual()), '[]'::jsonb))
  $$;

-- Igual à de 0022, mais a guarda de 12 meses dos pedidos de acesso (ADR 0013).
create or replace function uj.retencao_da_abertura() returns jsonb
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  r jsonb := '{}'::jsonb;
  n int;
begin
  update uj.pedidos_de_entrada
     set estado = 'cancelado', decidido_em = now(), mensagem = null
   where estado = 'pendente' and criado_em < now() - interval '30 days';
  get diagnostics n = row_count;
  r := r || jsonb_build_object('pedidos_de_entrada_vencidos', n);

  delete from uj.pedidos_de_entrada
   where estado <> 'pendente' and decidido_em < now() - interval '30 days';
  get diagnostics n = row_count;
  r := r || jsonb_build_object('pedidos_de_entrada_apagados', n);

  delete from uj.denuncias_de_comunidade
   where estado <> 'aberta' and resolvida_em < now() - interval '2 years';
  get diagnostics n = row_count;
  r := r || jsonb_build_object('denuncias_de_comunidade_apagadas', n);

  delete from uj.cadastros_por_provedor
   where expira_em < now() - interval '24 hours' or usado_em < now() - interval '24 hours';
  get diagnostics n = row_count;
  r := r || jsonb_build_object('cadastros_por_provedor_apagados', n);

  delete from uj.pedidos_de_acesso
   where coalesce(decidido_em, criado_em) < now() - interval '12 months';
  get diagnostics n = row_count;
  r := r || jsonb_build_object('pedidos_de_acesso_apagados', n);
  return r;
end
$$;

-- ---------------------------------------------------------------- privilégios

revoke execute on function
  uj.limite_diario_de_pedidos_de_acesso(),
  uj.pedir_acesso(text, text, text, text, text),
  uj.meu_pedido_de_acesso(),
  uj.cancelar_meu_pedido_de_acesso(uuid),
  uj.pedir_acesso_pelo_site(text, text, text, text, text, text, text),
  uj.pedidos_de_acesso_da_plataforma(text, uuid),
  uj.decidir_pedido_de_acesso(uuid, text, text, uuid)
  from public;

grant execute on function
  uj.pedir_acesso(text, text, text, text, text),
  uj.meu_pedido_de_acesso(),
  uj.cancelar_meu_pedido_de_acesso(uuid),
  uj.pedir_acesso_pelo_site(text, text, text, text, text, text, text),
  uj.pedidos_de_acesso_da_plataforma(text, uuid),
  uj.decidir_pedido_de_acesso(uuid, text, text, uuid)
  to uj_api;
