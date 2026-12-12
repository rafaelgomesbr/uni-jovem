-- QR da parede do ministério (D123), 12/12/2026.
--
-- O dono pediu um QR para colar na parede: quem lê pede para entrar no ministério. Diferente do
-- convite (link para uma pessoa, 7 dias, até 50 usos, ADR 0004), o QR fica na parede meses a fio
-- e qualquer um que passar pode ler. Por isso ele NUNCA põe ninguém direto, nem quando quem o
-- criou é admin:
--
--   * quem ainda não é da igreja faz um PEDIDO DE ENTRADA (origem `qr`), que já leva o
--     ministério; a organização decide como sempre (`uj.decidir_pedido`, 0041), e aceitar já põe
--     a pessoa no ministério;
--   * quem já é da igreja faz um PEDIDO AO MINISTÉRIO (tabela nova), que o líder do ministério
--     ou a organização aceita ou recusa;
--   * quem já está no ministério só fica sabendo disso.
--
-- O código do QR é aleatório (16 bytes, 22 letras em base64url) e fica guardado como está, não em
-- HMAC: ele vai impresso na parede, não é segredo, e a liderança precisa reimprimir o mesmo
-- cartaz. Um QR por ministério. Trocar o código mata o cartaz antigo; desligar apaga a linha.
-- Quem cria, troca e desliga: quem convida para o ministério (organização e o líder dele).
--
-- O pedido ao ministério guarda só quem pediu, para qual ministério e quando. Ao ser decidido,
-- a linha sai (aceitar põe a pessoa no ministério e o gatilho apaga o pedido; recusar apaga). A
-- auditoria guarda só ids. Sair da igreja, ser desativado ou entrar no ministério por outro
-- caminho também apaga o pedido.

-- ================================================================ QR da parede

create table uj.qr_da_parede (
  ministerio_id uuid primary key references uj.ministerios (id) on delete cascade,
  comunidade_id uuid not null references uj.comunidades (id) on delete cascade,
  codigo text not null unique check (codigo ~ '^[A-Za-z0-9_-]{22}$'),
  criado_por uuid references uj.contas (id) on delete set null,
  criado_em timestamptz not null default now()
);
create index qr_da_parede_comunidade on uj.qr_da_parede (comunidade_id);
create index qr_da_parede_criado_por on uj.qr_da_parede (criado_por);

-- Ministério da MESMA comunidade e ativo (como no convite de ministério, 0041).
create function uj.guardar_qr_da_parede() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  m uj.ministerios;
begin
  select * into m from uj.ministerios x where x.id = new.ministerio_id;
  if not found or m.comunidade_id <> new.comunidade_id then
    raise exception 'ministerio de outra comunidade' using errcode = '23503';
  end if;
  if m.arquivado_em is not null then
    raise exception 'ministerio arquivado' using errcode = 'UJ111';
  end if;
  return new;
end
$$;
revoke all on function uj.guardar_qr_da_parede() from public;
create trigger qr_da_parede_guardar before insert or update on uj.qr_da_parede
  for each row execute function uj.guardar_qr_da_parede();

alter table uj.qr_da_parede enable row level security;

create policy qr_da_parede_ler on uj.qr_da_parede for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_no_contexto()) >= 20
              or ministerio_id = any ((select uj.ministerios_que_lidero())::uuid[])));
create policy qr_da_parede_gravar on uj.qr_da_parede for all to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_gravavel_no_contexto()) >= 20
              or ((select uj.nivel_gravavel_no_contexto()) >= 10
                  and ministerio_id = any ((select uj.ministerios_que_lidero())::uuid[]))))
  with check (comunidade_id = (select uj.comunidade_atual())
              and ((select uj.nivel_gravavel_no_contexto()) >= 20
                   or ((select uj.nivel_gravavel_no_contexto()) >= 10
                       and ministerio_id = any ((select uj.ministerios_que_lidero())::uuid[]))));

grant select, delete on uj.qr_da_parede to uj_api;
grant insert (ministerio_id, comunidade_id, codigo, criado_por),
  update (codigo, criado_por, criado_em) on uj.qr_da_parede to uj_api;

-- ================================================================ pedido ao ministério

create table uj.pedidos_de_ministerio (
  id uuid primary key default gen_random_uuid(),
  comunidade_id uuid not null references uj.comunidades (id) on delete cascade,
  ministerio_id uuid not null references uj.ministerios (id) on delete cascade,
  vinculo_id uuid not null references uj.vinculos (id) on delete cascade,
  criado_em timestamptz not null default now(),
  unique (ministerio_id, vinculo_id)
);
create index pedidos_de_ministerio_comunidade on uj.pedidos_de_ministerio (comunidade_id);
create index pedidos_de_ministerio_vinculo on uj.pedidos_de_ministerio (vinculo_id);

alter table uj.pedidos_de_ministerio enable row level security;

-- Quem decide (organização e o líder do ministério) e a própria pessoa leem; os mesmos apagam
-- (decidir é apagar; a pessoa desiste). Criar, só pela função do QR.
create policy pedidos_de_ministerio_ler on uj.pedidos_de_ministerio for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_no_contexto()) >= 20
              or ministerio_id = any ((select uj.ministerios_que_lidero())::uuid[])
              or vinculo_id = (select uj.vinculo_da_conta_no_contexto())));
create policy pedidos_de_ministerio_apagar on uj.pedidos_de_ministerio for delete to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_gravavel_no_contexto()) >= 20
              or ((select uj.nivel_gravavel_no_contexto()) >= 10
                  and (ministerio_id = any ((select uj.ministerios_que_lidero())::uuid[])
                       or vinculo_id = (select uj.vinculo_da_conta_no_contexto())))));

grant select, delete on uj.pedidos_de_ministerio to uj_api;

-- Entrou no ministério (aceite, convite, "Trazer para o ministério"): o pedido já foi atendido.
create function uj.apagar_pedido_ao_entrar_no_ministerio() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
begin
  delete from uj.pedidos_de_ministerio x
   where x.ministerio_id = new.ministerio_id and x.vinculo_id = new.vinculo_id;
  return null;
end
$$;
revoke all on function uj.apagar_pedido_ao_entrar_no_ministerio() from public;
create trigger ministerio_participantes_atende_pedido after insert on uj.ministerio_participantes
  for each row execute function uj.apagar_pedido_ao_entrar_no_ministerio();

-- Saiu da igreja ou foi desativado: o pedido não fica esperando ninguém.
create function uj.apagar_pedidos_de_ministerio_do_vinculo() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
begin
  delete from uj.pedidos_de_ministerio x where x.vinculo_id = new.id;
  return null;
end
$$;
revoke all on function uj.apagar_pedidos_de_ministerio_do_vinculo() from public;
create trigger vinculos_apaga_pedidos_de_ministerio after update of estado on uj.vinculos
  for each row when (new.estado <> 'ativo')
  execute function uj.apagar_pedidos_de_ministerio_do_vinculo();

-- ================================================================ log de mudanças

-- O app aberto se atualiza pelo log: a organização (nível 20) e cada líder-membro do ministério
-- recebem a linha; o pedido também vai para quem pediu ("Você pediu para entrar"). O QR não tem
-- `id`: o registro é o ministério.
create function uj.registrar_mudanca_do_qr_da_parede() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  linha record;
  registro uuid;
begin
  if tg_op = 'DELETE' then linha := old; else linha := new; end if;
  if tg_table_name = 'qr_da_parede' then
    registro := linha.ministerio_id;
  else
    registro := linha.id;
  end if;
  insert into uj.mudancas (comunidade_id, tabela, registro_id, operacao, nivel_minimo)
    values (linha.comunidade_id, tg_table_name, registro, left(tg_op, 1), 20);
  insert into uj.mudancas (comunidade_id, tabela, registro_id, operacao, nivel_minimo, conta_alvo)
    select distinct linha.comunidade_id, tg_table_name, registro, left(tg_op, 1), 10, l.conta_id
      from uj.lideres_ativos(array[linha.ministerio_id]) l
     where l.papel = 'membro';
  if tg_table_name = 'pedidos_de_ministerio' then
    insert into uj.mudancas (comunidade_id, tabela, registro_id, operacao, nivel_minimo, conta_alvo)
      select linha.comunidade_id, tg_table_name, registro, left(tg_op, 1), 10, v.conta_id
        from uj.vinculos v where v.id = linha.vinculo_id and v.estado = 'ativo';
  end if;
  return null;
end
$$;
revoke all on function uj.registrar_mudanca_do_qr_da_parede() from public;
create trigger qr_da_parede_mudanca after insert or update or delete on uj.qr_da_parede
  for each row execute function uj.registrar_mudanca_do_qr_da_parede();
create trigger pedidos_de_ministerio_mudanca after insert or delete on uj.pedidos_de_ministerio
  for each row execute function uj.registrar_mudanca_do_qr_da_parede();

-- ================================================================ pedido de entrada pelo QR

alter table uj.pedidos_de_entrada drop constraint pedidos_de_entrada_origem_check;
alter table uj.pedidos_de_entrada add constraint pedidos_de_entrada_origem_check
  check (origem in ('codigo', 'busca', 'convite', 'qr'));

-- ================================================================ prévia

-- O que quem leu o QR vê antes de pedir: a igreja e o ministério. Com a conta aberta (contexto
-- de conta, sem comunidade), também a relação dela com eles, para a tela mostrar o passo certo:
-- `fora` (não é da igreja), `pedido_de_entrada` (já pediu para entrar na igreja), `membro` (é da
-- igreja, não do ministério), `pediu` (já pediu ao ministério), `participa` e `desativado`. Os
-- ids só vão para quem já é da igreja (para abrir o ministério no app). Código desconhecido,
-- trocado, desligado, de ministério arquivado ou de igreja que não está ativa: nenhuma linha.
create function uj.previa_do_qr_da_parede(p_codigo text)
  returns table (comunidade_nome text, comunidade_cor text, ministerio_nome text,
                 relacao text, comunidade_id uuid, ministerio_id uuid)
  language plpgsql stable security definer
  set search_path = pg_catalog, uj
  as $$
#variable_conflict use_column
declare
  conta uuid := uj.conta_atual();
  q record;
  v uj.vinculos;
  rel text;
begin
  select c.id as comunidade, c.nome, c.cor, m.id as ministerio, m.nome as nome_do_ministerio
    into q
    from uj.qr_da_parede x
    join uj.ministerios m on m.id = x.ministerio_id and m.arquivado_em is null
    join uj.comunidades c on c.id = x.comunidade_id and c.estado = 'ativa'
   where x.codigo = p_codigo;
  if not found then
    return;
  end if;
  if conta is not null then
    select * into v from uj.vinculos x where x.conta_id = conta and x.comunidade_id = q.comunidade;
    if found and v.estado = 'desativado' then
      rel := 'desativado';
    elsif found and v.estado = 'ativo' then
      if exists (select 1 from uj.ministerio_participantes p
                  where p.ministerio_id = q.ministerio and p.vinculo_id = v.id) then
        rel := 'participa';
      elsif exists (select 1 from uj.pedidos_de_ministerio p
                     where p.ministerio_id = q.ministerio and p.vinculo_id = v.id) then
        rel := 'pediu';
      else
        rel := 'membro';
      end if;
    elsif exists (select 1 from uj.pedidos_de_entrada p
                   where p.comunidade_id = q.comunidade and p.conta_id = conta
                     and p.estado = 'pendente') then
      rel := 'pedido_de_entrada';
    else
      rel := 'fora';
    end if;
  end if;
  return query select q.nome, q.cor, q.nome_do_ministerio, rel,
                      case when rel in ('membro', 'pediu', 'participa') then q.comunidade end,
                      case when rel in ('membro', 'pediu', 'participa') then q.ministerio end;
end
$$;

-- ================================================================ pedir pelo QR

-- A conta do contexto pede. Resultado: `pedido_de_entrada` (não era da igreja: pedido de entrada
-- com o ministério, pelo `uj.pedir_entrada` de sempre, com os limites UJ084 e UJ085),
-- `pedido_ao_ministerio` (já era da igreja; repetir não cria outro) ou `ja_participa`. Erros:
-- UJ083 QR desconhecido (a API responde 404), UJ004 conta inválida, UJ088 vínculo desativado,
-- UJ086 e UJ087 idade (como na entrada por código), UJ001 igreja só para consulta (cobrança).
create function uj.pedir_pelo_qr_da_parede(p_codigo text, p_faixa text, p_responsavel boolean,
                                           p_versao_tc01 int, p_versao_tc03 int, p_forma text)
  returns table (resultado text, comunidade_id uuid, comunidade_nome text, ministerio_id uuid,
                 ministerio_nome text)
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
#variable_conflict use_column
declare
  conta uuid := uj.conta_atual();
  q record;
  v uj.vinculos;
  pedido uuid;
  novo uuid;
  r record;
  avisados int := 0;
begin
  -- A conta travada serializa os pedidos dela (dois toques não criam dois pedidos).
  perform 1 from uj.contas a where a.id = conta and a.estado = 'ativa' for update;
  if not found then
    raise exception 'conta invalida' using errcode = 'UJ004';
  end if;
  select c.id as comunidade, c.nome, m.id as ministerio, m.nome as nome_do_ministerio
    into q
    from uj.qr_da_parede x
    join uj.ministerios m on m.id = x.ministerio_id and m.arquivado_em is null
    join uj.comunidades c on c.id = x.comunidade_id and c.estado = 'ativa'
   where x.codigo = p_codigo;
  if not found then
    raise exception 'qr desconhecido' using errcode = 'UJ083';
  end if;
  if uj.so_leitura_por_cobranca(q.comunidade) then
    raise exception 'igreja so para consulta' using errcode = 'UJ001';
  end if;

  select * into v from uj.vinculos x
   where x.conta_id = conta and x.comunidade_id = q.comunidade for update;
  if found and v.estado = 'desativado' then
    raise exception 'vinculo desativado' using errcode = 'UJ088';
  end if;

  if found and v.estado = 'ativo' then
    if exists (select 1 from uj.ministerio_participantes p
                where p.ministerio_id = q.ministerio and p.vinculo_id = v.id) then
      return query select 'ja_participa'::text, q.comunidade, q.nome, q.ministerio,
                          q.nome_do_ministerio;
      return;
    end if;
    insert into uj.pedidos_de_ministerio (comunidade_id, ministerio_id, vinculo_id)
      values (q.comunidade, q.ministerio, v.id)
      on conflict on constraint pedidos_de_ministerio_ministerio_id_vinculo_id_key do nothing
    returning id into novo;
    if novo is not null then
      -- Avisa quem decide: os líderes do ministério; sem líder, a organização. O texto do
      -- aparelho não leva o nome da pessoa (NOT-02).
      for r in select distinct w.conta_id
                 from uj.ministerio_participantes p
                 join uj.vinculos w on w.id = p.vinculo_id and w.estado = 'ativo'
                where p.ministerio_id = q.ministerio and p.funcao = 'lider'
                  and w.conta_id <> conta loop
        perform uj.enfileirar_notificacao(q.comunidade, r.conta_id, 'ministerios', 'ministerio',
          q.ministerio, 'Ministérios',
          'Uma pessoa pediu para entrar no ministério ' || q.nome_do_ministerio || '.');
        avisados := avisados + 1;
      end loop;
      if avisados = 0 then
        for r in select w.conta_id from uj.vinculos w
                  where w.comunidade_id = q.comunidade and w.estado = 'ativo'
                    and w.papel in ('admin', 'organizador') and w.conta_id <> conta loop
          perform uj.enfileirar_notificacao(q.comunidade, r.conta_id, 'ministerios', 'ministerio',
            q.ministerio, 'Ministérios',
            'Uma pessoa pediu para entrar no ministério ' || q.nome_do_ministerio || '.');
        end loop;
      end if;
      insert into uj.auditoria (conta_id, comunidade_id, acao, recurso_tipo, recurso_id, detalhes)
        values (conta, q.comunidade, 'ministerio.pedido_pelo_qr', 'ministerio',
                q.ministerio::text, jsonb_build_object('pedido', novo, 'vinculo', v.id));
    end if;
    return query select 'pedido_ao_ministerio'::text, q.comunidade, q.nome, q.ministerio,
                        q.nome_do_ministerio;
    return;
  end if;

  -- Ainda não é da igreja: pedido de entrada, com o ministério. Aceito pela organização, a pessoa
  -- já entra nele (`uj.decidir_pedido`, 0041). Quem já tinha um pedido pendente nesta igreja
  -- continua com ele, agora apontando este ministério (sem perder liderança já prometida).
  perform uj.conferir_idade_para_entrar(conta, p_faixa, p_versao_tc01, p_forma, p_responsavel);
  pedido := uj.pedir_entrada(q.comunidade, 'qr', null, p_versao_tc03, p_forma, p_responsavel);
  update uj.pedidos_de_entrada x
     set ministerio_id = q.ministerio, funcao_no_ministerio = 'membro'
   where x.id = pedido
     and x.funcao_no_ministerio is distinct from 'lider';
  return query select 'pedido_de_entrada'::text, q.comunidade, q.nome, q.ministerio,
                      q.nome_do_ministerio;
end
$$;

revoke all on function uj.previa_do_qr_da_parede(text),
  uj.pedir_pelo_qr_da_parede(text, text, boolean, int, int, text) from public;
grant execute on function uj.previa_do_qr_da_parede(text),
  uj.pedir_pelo_qr_da_parede(text, text, boolean, int, int, text) to uj_api;
