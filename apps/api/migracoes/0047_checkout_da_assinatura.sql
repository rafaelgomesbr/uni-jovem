-- Página de assinatura e gateway real (ADR 0011, D107). Com o gateway `asaas`, a cobrança nasce
-- local, com um link para a nossa página `/assinatura/:token`; o pagamento no Asaas só é criado
-- quando a igreja confirma quem paga (o Asaas exige CPF ou CNPJ). O interruptor continua
-- DESLIGADO: nada aqui cobra ninguém sozinho.
--
--   * `uj.pagadores`: quem paga a assinatura de cada igreja. Só o nome, o tipo do documento, os
--     DOIS últimos caracteres dele e o identificador do cliente no gateway. O número do CPF ou do CNPJ nunca é gravado aqui: vai da página direto ao gateway.
--   * `uj.cobrancas` ganha o link da fatura do gateway e as marcas de quando o pagamento foi
--     aberto e de quando a cobrança cancelada aqui foi cancelada lá.
--   * O aviso de pagamento passa a conferir o valor: pago a menos não confirma.
--
-- Ninguém grava nem lê estas colunas pela API diretamente: só funções SECURITY DEFINER.

-- ================================================================ 1. quem paga

-- A chave se chama `assinatura_id` (é a mesma da comunidade): a tabela é da cobrança, fora do
-- app, e não entra nas regras das tabelas de comunidade (política, log de mudanças).
create table uj.pagadores (
  assinatura_id uuid primary key references uj.assinaturas (comunidade_id) on delete cascade,
  nome text not null check (length(nome) between 2 and 120),
  tipo_do_documento text not null check (tipo_do_documento in ('cpf', 'cnpj')),
  final_do_documento text not null check (final_do_documento ~ '^[0-9]{2}$'),
  cliente_externo text not null check (length(cliente_externo) between 1 and 120),
  atualizado_em timestamptz not null default now()
);
alter table uj.pagadores enable row level security;

alter table uj.cobrancas
  add column link_de_pagamento text
    check (link_de_pagamento is null or length(link_de_pagamento) between 1 and 500),
  add column pagamento_aberto_em timestamptz,
  add column cancelada_no_gateway_em timestamptz,
  add constraint cobrancas_pagamento_aberto
    check ((link_de_pagamento is null) = (pagamento_aberto_em is null));

-- ================================================================ 2. a página de assinatura

-- A cobrança pelo token do link (só com o gateway `asaas`). Quem tem o link vê o nome da igreja,
-- o plano, o valor, o vencimento e, de quem paga, só o nome e o final do documento.
create function uj.cobranca_para_assinar(p_token_hash bytea)
  returns table (cobranca_id uuid, comunidade_id uuid, comunidade_nome text, plano text,
                 ciclo text, valor_centavos int, vencimento timestamptz, situacao text,
                 link_de_pagamento text, pagador_nome text, pagador_tipo text,
                 pagador_final text, cliente_externo text)
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select c.id, c.comunidade_id, m.nome, c.plano, c.ciclo, c.valor_centavos, c.vencimento,
           c.situacao, c.link_de_pagamento, p.nome, p.tipo_do_documento, p.final_do_documento,
           p.cliente_externo
      from uj.cobrancas c
      join uj.comunidades m on m.id = c.comunidade_id
      left join uj.pagadores p on p.assinatura_id = c.comunidade_id
     where c.token_hash = p_token_hash
       and (select gateway from uj.configuracao_da_cobranca where id = 1) = 'asaas'
  $$;

-- Grava o pagamento aberto no gateway: o identificador externo da cobrança passa a ser o do
-- pagamento (é por ele que o aviso chega) e quem paga fica guardado para a próxima cobrança.
-- Só cobrança em aberto. Falso = o link não vale mais (paga, cancelada ou de outro gateway).
create function uj.registrar_pagamento_aberto(p_token_hash bytea, p_id_externo text,
                                              p_link text, p_nome text, p_tipo text,
                                              p_final text, p_cliente text)
  returns boolean
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  cob uj.cobrancas;
begin
  if (select gateway from uj.configuracao_da_cobranca where id = 1) <> 'asaas' then
    return false;
  end if;
  select * into cob from uj.cobrancas where token_hash = p_token_hash for update;
  if cob.id is null or cob.situacao not in ('pendente', 'vencida') then
    return false;
  end if;
  update uj.cobrancas
     set id_externo = p_id_externo, link_de_pagamento = p_link, pagamento_aberto_em = now(),
         -- Reaberta depois de cancelada (isenção desfeita): o pagamento novo ainda vale lá.
         cancelada_no_gateway_em = null
   where id = cob.id;
  insert into uj.pagadores (assinatura_id, nome, tipo_do_documento, final_do_documento,
                            cliente_externo)
    values (cob.comunidade_id, p_nome, p_tipo, p_final, p_cliente)
    on conflict (assinatura_id) do update
      set nome = excluded.nome, tipo_do_documento = excluded.tipo_do_documento,
          final_do_documento = excluded.final_do_documento,
          cliente_externo = excluded.cliente_externo, atualizado_em = now();
  -- Sem conta (a página é aberta pelo link do e-mail) e sem dado de quem paga. É da plataforma:
  -- não aparece na auditoria da comunidade.
  insert into uj.auditoria (conta_id, comunidade_id, acao, recurso_tipo, recurso_id, detalhes)
    values (null, null, 'plataforma.pagamento_aberto', 'cobranca', cob.id::text,
            jsonb_build_object('documento', p_tipo));
  return true;
end
$$;

-- ================================================================ 3. aviso com o valor

-- Igual à de 0040, com o valor que o gateway diz ter recebido (em centavos; null = o gateway não
-- informou, como o simulado). Pagamento confirmado com valor MENOR que o da cobrança não paga:
-- fica registrado como `pagamento_a_menor` e a função devolve `valor_divergente`, para o dono
-- conferir no painel do gateway. Valor maior (juros de atraso) confirma.
--
-- `p_referencia` é o id da NOSSA cobrança, que o gateway real devolve como referência externa:
-- se o identificador do pagamento não foi gravado aqui (a API caiu entre criar o pagamento lá e
-- gravar), a cobrança é achada por ele e passa a apontar para o pagamento.
drop function uj.registrar_aviso_do_gateway(text, text, text);
create function uj.registrar_aviso_do_gateway(p_id_externo text, p_tipo text, p_cobranca text,
                                              p_valor int default null,
                                              p_referencia uuid default null)
  returns text
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  cob uj.cobrancas;
  novo boolean;
  ate timestamptz;
  v_tipo text := p_tipo;
begin
  select * into cob from uj.cobrancas where id_externo = p_cobranca for update;
  if cob.id is null and p_referencia is not null then
    select * into cob from uj.cobrancas where id = p_referencia for update;
    if cob.id is not null and v_tipo = 'pagamento_confirmado' and cob.situacao <> 'paga' then
      update uj.cobrancas set id_externo = p_cobranca where id = cob.id;
    end if;
  end if;
  if v_tipo = 'pagamento_confirmado' and p_valor is not null and cob.id is not null
     and p_valor < cob.valor_centavos then
    v_tipo := 'pagamento_a_menor';
  end if;
  insert into uj.avisos_do_gateway (id_externo, tipo, cobranca_id)
    values (p_id_externo, v_tipo, cob.id)
    on conflict (id_externo) do nothing
  returning true into novo;
  if novo is null then
    -- O mesmo aviso de novo só vale se da primeira vez a cobrança ainda não existia
    -- (`desconhecida`, sem `processado_em`) e agora existe: o gateway reenvia e o pagamento entra.
    update uj.avisos_do_gateway set cobranca_id = cob.id
     where id_externo = p_id_externo and processado_em is null and cob.id is not null
       and tipo = 'pagamento_confirmado' and v_tipo = 'pagamento_confirmado';
    if not found then
      return 'repetido';
    end if;
  end if;
  if v_tipo = 'pagamento_a_menor' then
    update uj.avisos_do_gateway set processado_em = now() where id_externo = p_id_externo;
    return 'valor_divergente';
  end if;
  if v_tipo <> 'pagamento_confirmado' then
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
  -- O período pago começa no VENCIMENTO, não no dia do pagamento (ver 0040).
  update uj.assinaturas a
     set pago_ate = uj.somar_ciclo(greatest(coalesce(a.pago_ate, cob.vencimento), cob.vencimento),
                                   cob.ciclo),
         situacao = case when a.situacao = 'isenta' then 'isenta' else 'ativa' end,
         tolerancia_ate = null,
         atualizado_em = now()
   where a.comunidade_id = cob.comunidade_id
  returning a.pago_ate into ate;
  update uj.cobrancas set situacao = 'cancelada', motivo_do_cancelamento = 'substituida'
   where comunidade_id = cob.comunidade_id and id <> cob.id
     and situacao in ('pendente', 'vencida') and vencimento < ate;
  return 'pago';
end
$$;

-- ================================================================ privilégios

revoke execute on all functions in schema uj from public;

grant execute on function uj.cobranca_para_assinar(bytea),
  uj.registrar_pagamento_aberto(bytea, text, text, text, text, text, text),
  uj.registrar_aviso_do_gateway(text, text, text, int, uuid)
  to uj_api;
