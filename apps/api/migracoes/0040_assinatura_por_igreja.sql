-- Assinatura por igreja (ADR 0011), 30/11/2026. Protótipo que NÃO sobe: nasce com o
-- interruptor desligado e, desligado, nada muda para nenhuma igreja.
--
--   * `configuracao_da_cobranca` (uma linha): o interruptor. Nenhuma rota liga ou desliga; ligar e
--     desligar são um `update` feito pelo dono (docs/runbooks/cobranca.md), registrado na
--     auditoria com quem fez (coluna `ligada_por`/`desligada_por` e o papel do banco).
--   * `assinaturas` (uma por comunidade): situação, plano, ciclo, piloto (só os 90 dias de teste),
--     fundador (preço travado por 24 meses) e datas. Criada por gatilho para toda comunidade nova e
--     preenchida aqui para as que já existem.
--   * `cobrancas`, `avisos_de_cobranca` (e-mails já enviados, por destinatário) e
--     `avisos_do_gateway` (o que o gateway avisou; nunca o corpo bruto, que pode ter dado de cartão).
--   * "Só consultar" no banco: com o interruptor ligado e a situação `so_leitura`,
--     `uj.nivel_gravavel_no_contexto()` devolve 0, como na comunidade suspensa. Os direitos da
--     pessoa não dependem de pagamento: sair, exportar e excluir os próprios dados, a exclusão da
--     comunidade pela administração, aceitar termos, denunciar e resolver denúncia, bloquear e
--     desbloquear, apagar ou esconder o próprio pedido de oração, sair de um ministério e as
--     rotinas internas continuam valendo (passam a usar `uj.nivel_ativo_no_contexto()`, o nível
--     de antes, sem a cobrança). A lista da API e do app é `ACOES_QUE_VALEM_EM_SO_CONSULTA`
--     (packages/dominio/src/consulta.ts); este arquivo libera os mesmos caminhos.
--   * Só a comunidade `ativa` está no ciclo: suspensa (moderação) e em exclusão agendada não
--     recebem cobrança nova, não vencem, não passam a só consulta e não recebem e-mail.
--
-- Ninguém grava nestas tabelas pela API diretamente: só funções SECURITY DEFINER com search_path
-- fixo, sem EXECUTE para public. O admin lê a assinatura da própria comunidade.

-- ================================================================ 1. o interruptor

create table uj.configuracao_da_cobranca (
  id int primary key default 1 check (id = 1),
  ativa boolean not null default false,
  -- `simulado`: o link leva à página local "Simular pagamento" (só fora da produção).
  gateway text not null default 'simulado' check (gateway in ('simulado', 'asaas')),
  ligada_em timestamptz,
  -- A conta do dono que ligou ou desligou (o runbook pede para preencher no mesmo `update`): fica
  -- também na auditoria, junto do papel do banco que fez a mudança.
  ligada_por uuid references uj.contas (id) on delete set null,
  desligada_em timestamptz,
  desligada_por uuid references uj.contas (id) on delete set null,
  atualizado_em timestamptz not null default now()
);
insert into uj.configuracao_da_cobranca default values;
alter table uj.configuracao_da_cobranca enable row level security;

-- Lida pelas funções abaixo e pela rota do painel do Criador (que pede o 2FA com ela ligada). Não
-- conta nada de nenhuma igreja.
create function uj.cobranca_ligada() returns boolean
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$ select coalesce((select ativa from uj.configuracao_da_cobranca where id = 1), false) $$;

-- Qual gateway está configurado (a rota de aviso escolhe a conferência por ele). Não é segredo.
create function uj.gateway_da_cobranca() returns text
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$ select gateway from uj.configuracao_da_cobranca where id = 1 $$;

-- Carência do teste: 90 dias no piloto, 60 nas demais (estudo de cobrança, seção 4).
create function uj.dias_de_teste(p_piloto boolean) returns int
  language sql immutable
  as $$ select case when p_piloto then 90 else 60 end $$;

-- Último dia do preço de fundador travado a partir de hoje (24 meses, horário de Brasília).
create function uj.preco_travado_a_partir_de_hoje() returns date
  language sql stable
  set search_path = pg_catalog, uj
  as $$ select ((now() at time zone 'America/Sao_Paulo')::date + interval '24 months')::date $$;

-- ================================================================ 2. assinaturas

create table uj.assinaturas (
  comunidade_id uuid primary key references uj.comunidades (id) on delete cascade,
  situacao text not null default 'teste'
    check (situacao in ('teste', 'ativa', 'em_atraso', 'so_leitura', 'isenta')),
  plano text not null default 'igreja' check (plano in ('congregacao', 'igreja')),
  ciclo text not null default 'mensal' check (ciclo in ('mensal', 'anual')),
  -- Piloto: só o teste de 90 dias em vez de 60. Não mexe no preço.
  piloto boolean not null default false,
  -- Fundador: o preço de R$ 100 por mês (R$ 1.200 por ano) até `preco_travado_ate` (inclusive).
  -- Sem data, o preço ainda não começou a contar (a cobrança está desligada).
  fundador boolean not null default false,
  preco_travado_ate date,
  -- Desde quando o teste conta: a criação (com o interruptor ligado) ou o momento de ligar. Com
  -- ele, marcar ou desmarcar o piloto recalcula `teste_ate` sem perder a referência.
  teste_desde timestamptz,
  teste_ate timestamptz,
  pago_ate timestamptz,
  tolerancia_ate timestamptz,
  -- Como estava antes de ficar isenta (situação, datas e a cobrança cancelada pela isenção):
  -- tirar a isenção restaura exatamente, para "marquei por engano" não custar nada à igreja.
  antes_da_isencao jsonb,
  atualizado_em timestamptz not null default now(),
  check ((teste_desde is null) = (teste_ate is null)),
  check (situacao = 'isenta' or antes_da_isencao is null)
);
alter table uj.assinaturas enable row level security;

-- O admin da própria comunidade lê a sua. Ninguém grava pela API (sem grant de escrita).
create policy assinaturas_admin_ler on uj.assinaturas for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual()) and (select uj.nivel_no_contexto()) >= 30);
grant select on uj.assinaturas to uj_api;

-- Toda comunidade nova nasce em teste. Com o interruptor desligado, sem prazo: o prazo começa
-- a contar quando o dono ligar (gatilho de 1.b).
create function uj.criar_assinatura_da_comunidade() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
begin
  if uj.cobranca_ligada() then
    insert into uj.assinaturas (comunidade_id, teste_desde, teste_ate)
      values (new.id, now(), now() + make_interval(days => uj.dias_de_teste(false)))
      on conflict (comunidade_id) do nothing;
  else
    insert into uj.assinaturas (comunidade_id) values (new.id)
      on conflict (comunidade_id) do nothing;
  end if;
  return null;
end
$$;
create trigger comunidades_assinatura after insert on uj.comunidades
  for each row execute function uj.criar_assinatura_da_comunidade();

-- As comunidades que já existem (o interruptor está desligado: nenhuma ganha prazo agora).
insert into uj.assinaturas (comunidade_id) select id from uj.comunidades
  on conflict (comunidade_id) do nothing;

-- ================================================================ 3. cobranças e avisos

create table uj.cobrancas (
  id uuid primary key default gen_random_uuid(),
  comunidade_id uuid not null references uj.comunidades (id) on delete cascade,
  -- O plano e o ciclo do momento da cobrança: o e-mail fala deles, e o ciclo é o que soma ao
  -- `pago_ate` quando for paga.
  plano text not null check (plano in ('congregacao', 'igreja')),
  ciclo text not null check (ciclo in ('mensal', 'anual')),
  valor_centavos int not null check (valor_centavos > 0),
  vencimento timestamptz not null,
  situacao text not null default 'pendente'
    check (situacao in ('pendente', 'paga', 'vencida', 'cancelada')),
  -- Por que foi cancelada: `isencao` (pode ser reaberta ao tirar a isenção), `exclusao` (a
  -- administração pediu a exclusão da comunidade), `mudanca` (plano, ciclo, piloto ou fundador
  -- mudaram antes do vencimento: o ciclo cria outra com o valor certo) ou `substituida` (outra
  -- cobrança do mesmo período foi paga).
  motivo_do_cancelamento text
    check (motivo_do_cancelamento in ('isencao', 'exclusao', 'mudanca', 'substituida')),
  id_externo text not null unique check (length(id_externo) between 1 and 120),
  link text not null check (length(link) between 1 and 500),
  -- SHA-256 do token aleatório (128 bits) do link da página simulada; nunca o id da cobrança.
  token_hash bytea unique check (token_hash is null or octet_length(token_hash) = 32),
  criada_em timestamptz not null default now(),
  paga_em timestamptz,
  check ((situacao = 'paga') = (paga_em is not null)),
  check ((situacao = 'cancelada') = (motivo_do_cancelamento is not null))
);
create index cobrancas_comunidade on uj.cobrancas (comunidade_id, vencimento desc);
-- Uma cobrança em aberto por comunidade: rodar a tarefa duas vezes não duplica.
create unique index cobrancas_uma_aberta on uj.cobrancas (comunidade_id)
  where situacao in ('pendente', 'vencida');
alter table uj.cobrancas enable row level security;
create policy cobrancas_admin_ler on uj.cobrancas for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual()) and (select uj.nivel_no_contexto()) >= 30);
grant select (id, comunidade_id, plano, valor_centavos, ciclo, vencimento, situacao, criada_em,
              paga_em)
  on uj.cobrancas to uj_api;

-- E-mails de cobrança já enviados (criada, atraso_1, atraso_7, atraso_14, so_leitura), um por
-- administrador: a chave primária é a idempotência do envio. Se o e-mail ao segundo admin falha,
-- o primeiro não recebe de novo.
create table uj.avisos_de_cobranca (
  cobranca_id uuid not null references uj.cobrancas (id) on delete cascade,
  tipo text not null check (tipo in ('criada', 'atraso_1', 'atraso_7', 'atraso_14', 'so_leitura')),
  conta_id uuid not null references uj.contas (id) on delete cascade,
  enviado_em timestamptz not null default now(),
  primary key (cobranca_id, tipo, conta_id)
);
create index avisos_de_cobranca_conta on uj.avisos_de_cobranca (conta_id);
alter table uj.avisos_de_cobranca enable row level security;

-- O que o gateway avisou. Só o identificador do aviso (idempotência), o tipo e a cobrança;
-- NUNCA o corpo bruto (pode trazer dado de cartão ou do pagador).
create table uj.avisos_do_gateway (
  id_externo text primary key check (length(id_externo) between 1 and 120),
  tipo text not null check (length(tipo) between 1 and 60),
  cobranca_id uuid references uj.cobrancas (id) on delete set null,
  recebido_em timestamptz not null default now(),
  processado_em timestamptz
);
alter table uj.avisos_do_gateway enable row level security;

-- ================================================================ 1.b ligar e desligar

-- Ligar:
--   * toda assinatura em teste ainda sem prazo ganha o prazo inteiro a partir de agora (as igrejas
--     que já existem recebem pelo menos 60 dias de aviso);
--   * na PRIMEIRA vez, toda comunidade que já existe vira fundadora; em qualquer vez, as do
--     piloto também. O preço de fundador fica travado por 24 meses a partir de hoje;
--   * religar depois de uma pausa: quem estava em atraso ganha pelo menos 15 dias de tolerância a
--     partir de agora, quem estava só para consulta volta a em atraso com a tolerância nova, e os
--     e-mails de atraso recomeçam (o do dia 1 sai de novo, contado a partir de agora).
-- Desligar não apaga situação nenhuma (o painel mostra a chave). Ligar, desligar e trocar de
-- gateway vão para a auditoria da plataforma, com a conta informada e o papel do banco.
create function uj.ao_mudar_a_cobranca() returns trigger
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
     where situacao = 'teste' and teste_ate is null;

    update uj.assinaturas set fundador = true, atualizado_em = now()
     where not fundador and (primeira or piloto);
    update uj.assinaturas set preco_travado_ate = uj.preco_travado_a_partir_de_hoje()
     where fundador and preco_travado_ate is null;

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
create trigger configuracao_da_cobranca_mudar before update on uj.configuracao_da_cobranca
  for each row execute function uj.ao_mudar_a_cobranca();

-- ================================================================ 4. só consultar

-- A comunidade está só para consulta por falta de pagamento? Só com o interruptor ligado.
create function uj.so_leitura_por_cobranca(p_comunidade uuid) returns boolean
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select uj.cobranca_ligada()
       and coalesce((select a.situacao = 'so_leitura' from uj.assinaturas a
                       where a.comunidade_id = p_comunidade), false)
  $$;

-- O nível de escrita de antes (comunidade `ativa`), sem olhar a cobrança. É o que vale para os
-- direitos da pessoa e da administração que não dependem de pagamento.
create function uj.nivel_ativo_no_contexto() returns int
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select coalesce((
      select case v.papel when 'admin' then 30 when 'organizador' then 20 else 10 end
        from uj.vinculos v
        join uj.contas a on a.id = v.conta_id
        join uj.comunidades c on c.id = v.comunidade_id
       where v.comunidade_id = uj.comunidade_atual()
         and v.conta_id = uj.conta_atual()
         and v.estado = 'ativo' and a.estado = 'ativa'
         and c.estado = 'ativa'), 0)
  $$;

-- Igual, mas 0 quando a comunidade está só para consulta por cobrança: toda política e função
-- que já usa este nível passa a recusar gravação, venha do app, da API ou de outro caminho.
create or replace function uj.nivel_gravavel_no_contexto() returns int
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select case when uj.so_leitura_por_cobranca(uj.comunidade_atual()) then 0
                else uj.nivel_ativo_no_contexto() end
  $$;

-- Para o contexto da comunidade que a API monta (rotas/contexto.ts): só responde a quem tem
-- vínculo; sem vínculo, falso (não conta nada de uma comunidade alheia).
create function uj.so_leitura_no_contexto() returns boolean
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select uj.nivel_no_contexto() > 0 and uj.so_leitura_por_cobranca(uj.comunidade_atual())
  $$;

-- Só para a administração: a assinatura precisa de atenção (em atraso ou só consulta).
create function uj.assinatura_precisa_de_atencao_no_contexto() returns boolean
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select uj.nivel_no_contexto() >= 30 and uj.cobranca_ligada()
       and coalesce((select a.situacao in ('em_atraso', 'so_leitura') from uj.assinaturas a
                      where a.comunidade_id = uj.comunidade_atual()), false)
  $$;

-- 4.a Excluir a comunidade pela administração (D77) continua valendo em `so_leitura`: igual à de
-- 0030, trocando o nível de escrita pelo nível sem a cobrança. A cobrança em aberto é cancelada
-- (a comunidade sai do ciclo): ninguém paga por uma comunidade marcada para exclusão.
create or replace function uj.agendar_exclusao_da_comunidade() returns timestamptz
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  c uj.comunidades;
  r record;
  fim timestamptz;
begin
  if uj.nivel_ativo_no_contexto() < 30 then
    return null;
  end if;
  select * into c from uj.comunidades where id = uj.comunidade_atual() for update;
  if not found or c.estado <> 'ativa' then
    return null;
  end if;

  -- Aviso genérico aos demais vínculos ativos: sem nome, sem conteúdo.
  for r in select v.conta_id from uj.vinculos v join uj.contas a on a.id = v.conta_id
            where v.comunidade_id = c.id and v.estado = 'ativo' and a.estado = 'ativa'
              and v.conta_id <> uj.conta_atual() loop
    perform uj.enfileirar_notificacao(c.id, r.conta_id, 'alteracoes_importantes', 'comunidade',
      c.id, 'Uma comunidade foi marcada para exclusão',
      'A administração de uma comunidade de que você participa pediu a exclusão. O acesso a ela terminou e os dados serão apagados em 30 dias.');
  end loop;

  insert into uj.ciclos_de_vida_autorizados (comunidade_alvo) values (c.id);
  update uj.comunidades
     set estado = 'exclusao_agendada', exclusao_agendada_para = now() + interval '30 days'
   where id = c.id
  returning exclusao_agendada_para into fim;
  insert into uj.exclusoes_de_comunidade (comunidade_id, pedida_por)
    values (c.id, uj.conta_atual());
  delete from uj.ciclos_de_vida_autorizados where xact = pg_current_xact_id();

  update uj.cobrancas set situacao = 'cancelada', motivo_do_cancelamento = 'exclusao'
   where comunidade_id = c.id and situacao in ('pendente', 'vencida');
  return fim;
end
$$;

-- Desfazer a exclusão (igual à de 0030) não reabre a cobrança cancelada: o ciclo segue a partir
-- do dia. Quem estava em atraso ou só para consulta volta a `ativa` sem tolerância pendente, e a
-- tarefa diária cria a cobrança nova, com vencimento contado de hoje.
create or replace function uj.desfazer_exclusao_da_comunidade(p_comunidade uuid) returns boolean
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  c uj.comunidades;
  r record;
begin
  select * into c from uj.comunidades where id = p_comunidade for update;
  if not found or c.estado <> 'exclusao_agendada' or c.exclusao_agendada_para <= now() then
    return false;
  end if;
  if not exists (select 1 from uj.exclusoes_de_comunidade x where x.comunidade_id = c.id)
     or not exists (select 1 from uj.vinculos v join uj.contas a on a.id = v.conta_id
                     where v.comunidade_id = c.id and v.conta_id = uj.conta_atual()
                       and v.estado = 'ativo' and v.papel = 'admin' and a.estado = 'ativa') then
    return false;
  end if;

  insert into uj.ciclos_de_vida_autorizados (comunidade_alvo) values (c.id);
  update uj.comunidades set estado = 'ativa', exclusao_agendada_para = null where id = c.id;
  delete from uj.ciclos_de_vida_autorizados where xact = pg_current_xact_id();

  update uj.assinaturas
     set situacao = 'ativa', tolerancia_ate = null, atualizado_em = now()
   where comunidade_id = c.id and situacao in ('em_atraso', 'so_leitura');

  for r in select v.conta_id from uj.vinculos v join uj.contas a on a.id = v.conta_id
            where v.comunidade_id = c.id and v.estado = 'ativo' and a.estado = 'ativa'
              and v.conta_id <> uj.conta_atual() loop
    perform uj.enfileirar_notificacao(c.id, r.conta_id, 'alteracoes_importantes', 'comunidade',
      c.id, 'A exclusão foi desfeita',
      'A comunidade que seria excluída continua aberta. Você já pode voltar a usá-la.');
  end loop;
  return true;
end
$$;

-- 4.b Exportar (CSV da organização) continua valendo em `so_leitura`: quem não paga nunca perde
-- os dados. Mesmas políticas de 0010 e mesma cota de 0015, com o nível sem a cobrança (a
-- comunidade suspensa continua sem exportar, como antes).
drop policy exportacoes_criar on uj.exportacoes;
drop policy exportacoes_baixar on uj.exportacoes;
drop policy exportacoes_excluir on uj.exportacoes;
create policy exportacoes_criar on uj.exportacoes for insert to uj_api
  with check (comunidade_id = (select uj.comunidade_atual())
              and dono_conta_id = (select uj.conta_atual())
              and (select uj.nivel_ativo_no_contexto()) >= 20
              and (not com_contatos or (select uj.nivel_ativo_no_contexto()) >= 30));
create policy exportacoes_baixar on uj.exportacoes for update to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and dono_conta_id = (select uj.conta_atual())
         and (select uj.nivel_ativo_no_contexto()) >= 20
         and (not com_contatos or (select uj.nivel_ativo_no_contexto()) >= 30))
  with check (comunidade_id = (select uj.comunidade_atual())
              and dono_conta_id = (select uj.conta_atual()));
create policy exportacoes_excluir on uj.exportacoes for delete to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and dono_conta_id = (select uj.conta_atual())
         and (select uj.nivel_ativo_no_contexto()) >= 20);

create or replace function uj.cota_de_exportacao(p_bytes int) returns boolean
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  chave_bytes text := 'exportacao:bytes:' || uj.comunidade_atual()::text;
  chave_conta text := 'exportacao:conta:' || uj.conta_atual()::text;
  bytes int;
  quantas int;
begin
  if uj.conta_atual() is null or uj.comunidade_atual() is null
     or uj.nivel_ativo_no_contexto() < 20 or p_bytes < 0 then
    return false;
  end if;
  insert into uj.cotas_diarias (dia, chave, quantidade)
    values (hoje, chave_bytes, 0), (hoje, chave_conta, 0)
    on conflict (dia, chave) do nothing;
  -- Sempre na mesma ordem (bytes, depois conta), para não travar em ciclo.
  select quantidade into bytes from uj.cotas_diarias
   where dia = hoje and chave = chave_bytes for update;
  select quantidade into quantas from uj.cotas_diarias
   where dia = hoje and chave = chave_conta for update;
  if quantas >= 20 or bytes::bigint + p_bytes > 50000000 then
    return false;
  end if;
  update uj.cotas_diarias set quantidade = quantidade + p_bytes
   where dia = hoje and chave = chave_bytes;
  update uj.cotas_diarias set quantidade = quantidade + 1
   where dia = hoje and chave = chave_conta;
  return true;
end
$$;

-- 4.c Denunciar e resolver denúncia (iguais às de 0012) continuam valendo em `so_leitura`: a
-- segurança da comunidade não depende de pagamento. Só o nível muda.
create or replace function uj.denunciar(p_tipo text, p_recurso uuid, p_motivo text, p_detalhe text)
  returns uuid
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  c uuid := uj.comunidade_atual();
  eu uuid := uj.conta_atual();
  nivel int := uj.nivel_ativo_no_contexto();
  visivel boolean;
  existente uuid;
  nova uuid;
begin
  if nivel < 10 then
    raise exception 'sem permissao' using errcode = '42501';
  end if;
  if p_tipo = 'pedido_oracao' then
    visivel := exists (select 1 from uj.pedidos_oracao p
                        where p.id = p_recurso and p.comunidade_id = c
                          and p.visibilidade = 'comunidade' and p.autor_conta_id <> eu
                          and uj.conta_ativa_no_contexto(p.autor_conta_id));
  elsif p_tipo = 'sugestao' then
    visivel := exists (select 1 from uj.sugestoes s
                        where s.id = p_recurso and s.comunidade_id = c
                          and (nivel >= 20 or s.autor_conta_id = eu));
  elsif p_tipo = 'aviso' then
    visivel := exists (select 1 from uj.avisos a
                        where a.id = p_recurso and a.comunidade_id = c
                          and (nivel >= 20 or (a.estado = 'publicado'
                               and (a.visivel_ate is null or a.visivel_ate > now()))));
  else
    visivel := false;
  end if;
  if not visivel then
    raise exception 'conteudo nao encontrado' using errcode = 'UJ050';
  end if;
  select id into existente from uj.denuncias
   where recurso_id = p_recurso and denunciante_conta_id = eu and estado = 'aberta';
  if existente is not null then
    return existente;
  end if;
  insert into uj.denuncias (comunidade_id, recurso_tipo, recurso_id, denunciante_conta_id,
                            motivo, detalhe)
    values (c, p_tipo, p_recurso, eu, p_motivo, nullif(btrim(p_detalhe), ''))
  returning id into nova;
  insert into uj.auditoria (conta_id, comunidade_id, acao, recurso_tipo, recurso_id, detalhes)
    values (null, c, 'denuncia.criada', p_tipo, p_recurso::text,
            jsonb_build_object('denuncia', nova, 'motivo', p_motivo));
  return nova;
end
$$;

create or replace function uj.resolver_denuncia(p_denuncia uuid, p_estado text, p_resolucao text,
                                                p_retirar boolean) returns void
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  d uj.denuncias;
  retirar boolean := coalesce(p_retirar, false) and p_estado = 'procedente';
begin
  if uj.nivel_ativo_no_contexto() < 30 then
    raise exception 'sem permissao' using errcode = '42501';
  end if;
  if p_estado not in ('procedente', 'improcedente') then
    raise exception 'estado invalido' using errcode = '22023';
  end if;
  select * into d from uj.denuncias
   where id = p_denuncia and comunidade_id = uj.comunidade_atual() and estado = 'aberta'
   for update;
  if not found then
    raise exception 'denuncia nao encontrada' using errcode = 'UJ051';
  end if;
  if retirar then
    if d.recurso_tipo = 'pedido_oracao' then
      update uj.pedidos_oracao set visibilidade = 'somente_eu'
       where id = d.recurso_id and comunidade_id = d.comunidade_id;
    elsif d.recurso_tipo = 'aviso' then
      update uj.avisos set estado = 'despublicado'
       where id = d.recurso_id and comunidade_id = d.comunidade_id and estado = 'publicado';
    elsif d.recurso_tipo = 'sugestao' then
      delete from uj.sugestoes where id = d.recurso_id and comunidade_id = d.comunidade_id;
    end if;
  end if;
  -- Todas as denúncias abertas do mesmo conteúdo saem da fila juntas.
  update uj.denuncias
     set estado = p_estado, resolucao = nullif(btrim(p_resolucao), ''), conteudo_retirado = retirar,
         resolvida_por = uj.conta_atual(), resolvida_em = now()
   where recurso_id = d.recurso_id and comunidade_id = d.comunidade_id and estado = 'aberta';
  insert into uj.auditoria (conta_id, comunidade_id, acao, recurso_tipo, recurso_id, detalhes)
    values (uj.conta_atual(), d.comunidade_id, 'denuncia.resolvida', d.recurso_tipo,
            d.recurso_id::text,
            jsonb_build_object('denuncia', d.id, 'estado', p_estado, 'retirado', retirar));
end
$$;

-- 4.d Bloquear (igual à de 0024) e desbloquear (política de 0019) continuam valendo em
-- `so_leitura`: só esconde conteúdo para quem bloqueou, não grava nada da comunidade.
create or replace function uj.bloquear(p_tipo text, p_recurso uuid, out id uuid, out novo boolean)
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  c uuid := uj.comunidade_atual();
  eu uuid := uj.conta_atual();
  nivel int := uj.nivel_ativo_no_contexto();
  alvo uuid;
  anonima boolean := false;
begin
  if nivel < 10 then
    raise exception 'sem permissao' using errcode = '42501';
  end if;
  if p_tipo = 'pedido_oracao' then
    select p.autor_conta_id, p.anonimo into alvo, anonima from uj.pedidos_oracao p
     where p.id = p_recurso and p.comunidade_id = c
       and (p.autor_conta_id = eu
            or ((p.visibilidade = 'comunidade'
                 or (p.visibilidade = 'equipe_oracao'
                     and array['equipe_oracao'] <@ uj.designacoes_no_contexto()))
                and uj.conta_ativa_no_contexto(p.autor_conta_id)));
  elsif p_tipo = 'sugestao' then
    select s.autor_conta_id, s.anonima into alvo, anonima from uj.sugestoes s
     where s.id = p_recurso and s.comunidade_id = c
       and (nivel >= 20 or s.autor_conta_id = eu);
  elsif p_tipo = 'aviso' then
    select a.criado_por into alvo from uj.avisos a
     where a.id = p_recurso and a.comunidade_id = c
       and (nivel >= 20 or (a.estado = 'publicado'
            and (a.visivel_ate is null or a.visivel_ate > now())));
  elsif p_tipo = 'vinculo' then
    -- Membros só conhecem vínculos ativos (pessoas_da_comunidade); admin, todos.
    select v.conta_id into alvo from uj.vinculos v
     where v.id = p_recurso and v.comunidade_id = c
       and (v.estado = 'ativo' or nivel >= 30);
  end if;
  if alvo is null then
    raise exception 'conteudo nao encontrado' using errcode = 'UJ080';
  end if;
  if alvo = eu then
    raise exception 'nao e possivel bloquear a si mesmo' using errcode = 'UJ082';
  end if;
  if anonima then
    raise exception 'autoria anonima' using errcode = 'UJ081';
  end if;
  if exists (select 1 from uj.contas x where x.id = alvo and x.estado = 'anonimizada') then
    raise exception 'pessoa removida' using errcode = 'UJ083';
  end if;
  insert into uj.bloqueios as b (comunidade_id, conta_id, bloqueada_conta_id)
    values (c, eu, alvo)
    on conflict (comunidade_id, conta_id, bloqueada_conta_id) do nothing
  returning b.id into id;
  novo := id is not null;
  if not novo then
    select b.id into id from uj.bloqueios b
     where b.comunidade_id = c and b.conta_id = eu and b.bloqueada_conta_id = alvo;
  end if;
end
$$;

drop policy bloqueios_desfazer on uj.bloqueios;
create policy bloqueios_desfazer on uj.bloqueios for delete to uj_api
  using (conta_id = (select uj.conta_atual())
         and comunidade_id = (select uj.comunidade_atual())
         and (select uj.nivel_ativo_no_contexto()) >= 10);

-- 4.e O próprio pedido de oração: apagar e mudar quem vê continuam valendo em `so_leitura` (a
-- pessoa sempre consegue tirar da vista dos outros o que escreveu). Editar o texto, o anonimato e
-- "respondido" não: o gatilho abaixo recusa essas colunas em só consulta, já que a política de
-- alteração é uma só para todas as colunas.
drop policy pedidos_oracao_alterar on uj.pedidos_oracao;
create policy pedidos_oracao_alterar on uj.pedidos_oracao for update to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and (select uj.nivel_ativo_no_contexto()) >= 10
         and autor_conta_id = (select uj.conta_atual()))
  with check (comunidade_id = (select uj.comunidade_atual())
              and autor_conta_id = (select uj.conta_atual()));
drop policy pedidos_oracao_excluir on uj.pedidos_oracao;
create policy pedidos_oracao_excluir on uj.pedidos_oracao for delete to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and (select uj.nivel_ativo_no_contexto()) >= 10
         and autor_conta_id = (select uj.conta_atual()));

create function uj.pedido_de_oracao_em_so_consulta() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
begin
  if uj.so_leitura_por_cobranca(new.comunidade_id)
     and (new.texto_cifrado is distinct from old.texto_cifrado
          or new.anonimo is distinct from old.anonimo
          or new.respondido_em is distinct from old.respondido_em) then
    raise exception 'comunidade so para consulta' using errcode = '42501';
  end if;
  return new;
end
$$;
create trigger pedidos_oracao_so_consulta before update on uj.pedidos_oracao
  for each row execute function uj.pedido_de_oracao_em_so_consulta();

-- 4.f Sair de um ministério (política de 0037) continua valendo em `so_leitura`.
drop policy ministerio_participantes_sair on uj.ministerio_participantes;
create policy ministerio_participantes_sair on uj.ministerio_participantes for delete to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and (select uj.nivel_ativo_no_contexto()) >= 10
         and vinculo_id = (select uj.vinculo_da_conta_no_contexto()));

-- As preferências de notificação (0011) e marcar como lida (0022) já usam o nível de leitura:
-- continuam valendo sem mudança.

-- ================================================================ 5. pagamento

-- Soma um ciclo a uma data.
create function uj.somar_ciclo(p_data timestamptz, p_ciclo text) returns timestamptz
  language sql immutable
  as $$
    select p_data + case p_ciclo when 'anual' then interval '1 year' else interval '1 month' end
  $$;

-- Aviso do gateway, já conferido pela rota (segredo em tempo constante). Idempotente pelo
-- identificador do aviso: o mesmo aviso duas vezes não paga duas vezes. Só `pagamento_confirmado`
-- muda alguma coisa; os outros tipos ficam registrados e ignorados. O pagamento vale com o
-- interruptor desligado também (dinheiro recebido é recebido), mas desligado a situação é só
-- informativa. Devolve: pago, repetido, ignorado, desconhecida ou ja_paga.
create function uj.registrar_aviso_do_gateway(p_id_externo text, p_tipo text, p_cobranca text)
  returns text
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  cob uj.cobrancas;
  novo boolean;
  ate timestamptz;
begin
  select * into cob from uj.cobrancas where id_externo = p_cobranca for update;
  insert into uj.avisos_do_gateway (id_externo, tipo, cobranca_id)
    values (p_id_externo, p_tipo, cob.id)
    on conflict (id_externo) do nothing
  returning true into novo;
  if novo is null then
    -- O mesmo aviso de novo só vale se da primeira vez a cobrança ainda não existia
    -- (`desconhecida`, sem `processado_em`) e agora existe: o gateway reenvia e o pagamento entra.
    update uj.avisos_do_gateway set cobranca_id = cob.id
     where id_externo = p_id_externo and processado_em is null and cob.id is not null
       and tipo = 'pagamento_confirmado' and p_tipo = 'pagamento_confirmado';
    if not found then
      return 'repetido';
    end if;
  end if;
  if p_tipo <> 'pagamento_confirmado' then
    update uj.avisos_do_gateway set processado_em = now() where id_externo = p_id_externo;
    return 'ignorado';
  end if;
  if cob.id is null then
    -- Fica sem `processado_em`: a cobrança não é desta base (ou foi apagada com a comunidade).
    return 'desconhecida';
  end if;
  update uj.avisos_do_gateway set processado_em = now() where id_externo = p_id_externo;
  if cob.situacao = 'paga' then
    return 'ja_paga';
  end if;

  update uj.cobrancas set situacao = 'paga', paga_em = now(), motivo_do_cancelamento = null
   where id = cob.id;
  -- O período pago começa no VENCIMENTO, não no dia do pagamento: quem paga atrasado não ganha
  -- de volta os dias em que já usou o app em atraso (o novo período conta do vencimento), e quem
  -- paga antes não perde dias. Nunca recua um período já pago.
  update uj.assinaturas a
     set pago_ate = uj.somar_ciclo(greatest(coalesce(a.pago_ate, cob.vencimento), cob.vencimento),
                                   cob.ciclo),
         situacao = case when a.situacao = 'isenta' then 'isenta' else 'ativa' end,
         tolerancia_ate = null,
         atualizado_em = now()
   where a.comunidade_id = cob.comunidade_id
  returning a.pago_ate into ate;
  -- Outra cobrança aberta do período que acabou de ser pago (ex.: a recriada depois de uma
  -- mudança de plano, quando a antiga, cancelada, foi paga mesmo assim) não cobra de novo.
  update uj.cobrancas set situacao = 'cancelada', motivo_do_cancelamento = 'substituida'
   where comunidade_id = cob.comunidade_id and id <> cob.id
     and situacao in ('pendente', 'vencida') and vencimento < ate;
  return 'pago';
end
$$;

-- Gateway simulado: a cobrança aberta pelo token do link (só com o gateway `simulado`). A rota
-- só existe fora da produção.
create function uj.cobranca_pelo_token(p_token_hash bytea)
  returns table (comunidade_nome text, valor_centavos int, vencimento timestamptz,
                 situacao text, id_externo text)
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select m.nome, c.valor_centavos, c.vencimento, c.situacao, c.id_externo
      from uj.cobrancas c join uj.comunidades m on m.id = c.comunidade_id
     where c.token_hash = p_token_hash
       and (select gateway from uj.configuracao_da_cobranca where id = 1) = 'simulado'
  $$;

-- O aviso simulado tem identificador fixo por cobrança: dois cliques não pagam duas vezes. Só
-- cobrança em aberto: a cancelada não se paga pelo link.
create function uj.simular_pagamento_pelo_token(p_token_hash bytea) returns text
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  cob uj.cobrancas;
begin
  if (select gateway from uj.configuracao_da_cobranca where id = 1) <> 'simulado' then
    return null;
  end if;
  select * into cob from uj.cobrancas where token_hash = p_token_hash;
  if cob.id is null or cob.situacao = 'cancelada' then
    return null;
  end if;
  return uj.registrar_aviso_do_gateway('simulado:' || cob.id_externo, 'pagamento_confirmado',
                                       cob.id_externo);
end
$$;

-- ================================================================ 6. ciclo (tarefa diária, dono)

-- Quem precisa de cobrança nova: interruptor ligado, comunidade `ativa` (suspensa e em exclusão
-- ficam fora do ciclo), nada em aberto, não isenta, e o fim do teste ou do período pago a até
-- `p_antecedencia` de `p_agora`. Em atraso ou só consulta sem cobrança aberta (a antiga foi
-- cancelada pela isenção desfeita fora do prazo): cobrança nova, contada de hoje. O vencimento
-- nunca fica para antes de `p_agora + p_antecedencia` (a tarefa que atrasou não cobra com prazo
-- já vencido). `sequencia` numera as cobranças da igreja: entra na chave de idempotência do
-- gateway sem o vencimento (que muda se a tarefa atrasar) e muda quando uma cobrança é cancelada.
create function uj.assinaturas_para_cobrar(p_agora timestamptz, p_antecedencia interval)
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
       and a.situacao <> 'isenta'
       and (a.situacao in ('em_atraso', 'so_leitura')
            or (a.situacao = 'teste' and r.ref <= p_agora + p_antecedencia)
            or (a.situacao = 'ativa' and coalesce(r.ref, p_agora) <= p_agora + p_antecedencia))
       and not exists (select 1 from uj.cobrancas c
                        where c.comunidade_id = a.comunidade_id
                          and c.situacao in ('pendente', 'vencida'))
     order by a.comunidade_id
  $$;

-- Grava a cobrança criada no gateway. Null se já há uma aberta (outra execução chegou antes), se
-- a igreja é isenta ou se a comunidade saiu do ciclo.
create function uj.registrar_cobranca(p_comunidade uuid, p_plano text, p_valor int, p_ciclo text,
                                      p_vencimento timestamptz, p_id_externo text, p_link text,
                                      p_token_hash bytea)
  returns uuid
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  novo uuid;
begin
  if not uj.cobranca_ligada()
     or (select situacao from uj.assinaturas where comunidade_id = p_comunidade) = 'isenta'
     or (select estado from uj.comunidades where id = p_comunidade) <> 'ativa' then
    return null;
  end if;
  insert into uj.cobrancas (comunidade_id, plano, valor_centavos, ciclo, vencimento, id_externo,
                            link, token_hash)
    values (p_comunidade, p_plano, p_valor, p_ciclo, p_vencimento, p_id_externo, p_link,
            p_token_hash)
    on conflict (comunidade_id) where situacao in ('pendente', 'vencida') do nothing
  returning id into novo;
  return novo;
end
$$;

-- Vencida: a cobrança vira `vencida` e a assinatura `em_atraso`, com 15 dias de tolerância a
-- partir do vencimento. Se a cobrança ficou parada (comunidade suspensa, tarefa sem rodar, isenção
-- desfeita), a tolerância conta de agora, não de um vencimento antigo: a igreja nunca perde os 15
-- dias. Só comunidades `ativa`. Devolve quantas assinaturas mudaram.
create function uj.vencer_cobrancas(p_agora timestamptz) returns int
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  n int;
begin
  if not uj.cobranca_ligada() then
    return 0;
  end if;
  with vencidas as (
    update uj.cobrancas c set situacao = 'vencida'
      from uj.comunidades m
     where m.id = c.comunidade_id and m.estado = 'ativa'
       and c.situacao = 'pendente' and c.vencimento <= p_agora
    returning c.comunidade_id, c.vencimento
  )
  update uj.assinaturas a
     set situacao = 'em_atraso',
         tolerancia_ate = greatest(v.vencimento, p_agora - interval '2 days') + interval '15 days',
         atualizado_em = now()
    from vencidas v
   where a.comunidade_id = v.comunidade_id and a.situacao in ('teste', 'ativa');
  get diagnostics n = row_count;
  return n;
end
$$;

-- Passou a tolerância: só para consulta (só comunidades `ativa`). Devolve as que mudaram.
create function uj.passar_para_so_leitura(p_agora timestamptz) returns setof uuid
  language sql security definer
  set search_path = pg_catalog, uj
  as $$
    update uj.assinaturas a
       set situacao = 'so_leitura', atualizado_em = now()
      from uj.comunidades m
     where m.id = a.comunidade_id and m.estado = 'ativa'
       and uj.cobranca_ligada() and a.situacao = 'em_atraso' and a.tolerancia_ate <= p_agora
    returning a.comunidade_id
  $$;

-- ================================================================ 7. painel do Criador

-- Com a cobrança ligada, mudar a assinatura de uma igreja ou simular pagamento pede a prova do
-- autenticador (ADR 0007: o que pode cobrar ou tirar a escrita de uma igreja). Desligada, basta a
-- conta proprietária.
create function uj.criador_pode_mexer_na_cobranca() returns boolean
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$ select uj.eh_criador() and (not uj.cobranca_ligada() or uj.eh_proprietario()) $$;

-- A lista do painel: todas as comunidades, inclusive em exclusão agendada. Sem valor de cobrança
-- (o painel vive no app das lojas).
create function uj.assinaturas_da_plataforma()
  returns table (comunidade_id uuid, comunidade_nome text, comunidade_estado text,
                 exclusao_agendada_para timestamptz, situacao text, plano text, ciclo text,
                 piloto boolean, fundador boolean, preco_travado_ate text,
                 teste_ate timestamptz, pago_ate timestamptz, tolerancia_ate timestamptz,
                 atualizado_em timestamptz, cobranca_id uuid, cobranca_vencimento timestamptz,
                 cobranca_situacao text, cobranca_paga_em timestamptz)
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
           a.tolerancia_ate, a.atualizado_em, u.id, u.vencimento, u.situacao, u.paga_em
      from uj.assinaturas a
      join uj.comunidades m on m.id = a.comunidade_id
      left join lateral (select c.* from uj.cobrancas c where c.comunidade_id = a.comunidade_id
                          order by c.criada_em desc limit 1) u on true
     order by lower(m.nome), m.id;
end
$$;

-- Isenta (ida e volta), piloto, fundador, plano e ciclo. Null nos parâmetros = não muda. Devolve
-- o antes e o depois (para a auditoria) ou null se a comunidade não existe.
--   * Ficar isenta guarda como estava (situação, datas e a cobrança aberta, que é cancelada pela
--     isenção). Sair da isenção restaura exatamente: a cobrança volta a abrir se a tolerância dela
--     ainda não passou; se passou, fica cancelada e o ciclo cria outra, contada de hoje. Um
--     pagamento que chegou durante a isenção não se perde (vale o `pago_ate` mais longo).
--   * Mudar plano, ciclo, piloto ou fundador com cobrança `pendente` (não vencida) cancela a
--     aberta: o ciclo cria outra com o valor e o vencimento certos.
create function uj.alterar_assinatura(p_comunidade uuid, p_isenta boolean, p_piloto boolean,
                                      p_fundador boolean, p_plano text, p_ciclo text)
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
begin
  if not uj.criador_pode_mexer_na_cobranca() then
    raise exception 'assinaturas e exclusivo do proprietario' using errcode = '42501';
  end if;
  select * into a from uj.assinaturas where comunidade_id = p_comunidade for update;
  if not found then
    return null;
  end if;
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
      when uj.cobranca_ligada() then coalesce(a.preco_travado_ate,
                                              uj.preco_travado_a_partir_de_hoje())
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
    -- Isenta sem registro de antes (marcada direto no banco): volta a `ativa` se ainda há período
    -- pago e, se não, a um teste novo, para nenhuma igreja cair em só consulta por engano.
    a.tolerancia_ate := null;
    if a.pago_ate is not null and a.pago_ate > now() then
      a.situacao := 'ativa';
    else
      a.situacao := 'teste';
      if uj.cobranca_ligada() then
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
        -- O piloto pode ter mudado durante a isenção.
        a.teste_ate := a.teste_desde + make_interval(days => uj.dias_de_teste(a.piloto));
      elsif uj.cobranca_ligada() then
        -- A cobrança foi ligada durante a isenção: o teste começa agora, inteiro.
        a.teste_desde := now();
        a.teste_ate := now() + make_interval(days => uj.dias_de_teste(a.piloto));
      end if;
    end if;
    if a.situacao in ('em_atraso', 'so_leitura') and a.pago_ate > now() then
      -- Pagou durante a isenção.
      a.situacao := 'ativa';
      a.tolerancia_ate := null;
    end if;
    select * into guardada from uj.cobrancas
     where id = (s->>'cobranca_id')::uuid and situacao = 'cancelada'
       and motivo_do_cancelamento = 'isencao';
    if guardada.id is not null then
      -- Em atraso, a tolerância guardada; antes de vencer, 15 dias depois do vencimento.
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

-- Simula o pagamento da cobrança em aberto (só com o gateway simulado; a rota só existe fora da
-- produção). Null se não há cobrança em aberto.
create function uj.simular_pagamento_pela_plataforma(p_comunidade uuid) returns text
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  externo text;
begin
  if not uj.criador_pode_mexer_na_cobranca() then
    raise exception 'assinaturas e exclusivo do proprietario' using errcode = '42501';
  end if;
  if (select gateway from uj.configuracao_da_cobranca where id = 1) <> 'simulado' then
    return null;
  end if;
  select id_externo into externo from uj.cobrancas
   where comunidade_id = p_comunidade and situacao in ('pendente', 'vencida');
  if externo is null then
    return null;
  end if;
  return uj.registrar_aviso_do_gateway('simulado:' || externo, 'pagamento_confirmado', externo);
end
$$;

-- ================================================================ privilégios

revoke execute on all functions in schema uj from public;

grant execute on function uj.cobranca_ligada(), uj.gateway_da_cobranca(),
  uj.nivel_ativo_no_contexto(), uj.so_leitura_no_contexto(),
  uj.assinatura_precisa_de_atencao_no_contexto(),
  uj.registrar_aviso_do_gateway(text, text, text),
  uj.cobranca_pelo_token(bytea), uj.simular_pagamento_pelo_token(bytea),
  uj.assinaturas_da_plataforma(),
  uj.alterar_assinatura(uuid, boolean, boolean, boolean, text, text),
  uj.simular_pagamento_pela_plataforma(uuid)
  to uj_api;
