-- Convites de ministério (ADR 0004, seção de 30/11/2026; ADR 0010; D97), 30/11/2026.
--
--   * O convite de sempre (`uj.convites`) ganha o ministério e a função nele (`membro` ou
--     `lider`). O link tem o mesmo formato e o token continua guardado só como HMAC. Convite de
--     ministério nunca dá papel acima de membro na comunidade.
--   * Quem cria: admin e organizador (qualquer ministério ativo, podendo prometer a liderança) e
--     o líder do ministério (só o dele, só como membro). A API confere pela matriz
--     (`ministerio.convidar`, `ministerio.nomear_lider`); a RLS confere de novo.
--   * Aceite por `uj.aceitar_convite_de_ministerio` (SECURITY DEFINER, chamada pelo `uj_auth`,
--     como o aceite de sempre):
--       - quem já tem vínculo ativo entra no ministério com a função do convite (já estava:
--         fica como está; membro com convite de líder vira líder);
--       - quem ainda não é da comunidade entra direto (como membro da comunidade) só se quem
--         criou o convite é admin; se foi organizador ou líder, vira PEDIDO DE ENTRADA, que leva
--         o ministério e, aprovado pela liderança, já põe a pessoa nele. A regra de entrada não
--         muda: só a administração põe gente direto. As rodinhas (30 pessoas) valem pelo gatilho
--         de vínculos, como em toda entrada.
--   * Ninguém se nomeia líder (S1 de 0037): o gatilho confere quem GRAVA; aqui quem nomeia é quem
--     CRIOU o convite. O link só vale enquanto quem criou ainda pode dar o que ele promete
--     (organização ativa; ou, no convite de membro, ainda liderar o ministério), e quem criou um
--     convite de líder não o usa em si mesmo. A auditoria guarda quem nomeou.
--   * Ministério arquivado depois de criado o convite: o convite deixa de valer.
--   * O aceite antigo (`uj.aceitar_convite`) recusa convite de ministério: sem isso, um convite de
--     organizador ou líder poria a pessoa direto na comunidade pelo caminho velho.
--   * Revisão de 30/11/2026 (antes de implantar):
--       - convite de LÍDER vale para uma pessoa só (CHECK `usos_maximos = 1`);
--       - o pedido de entrada que promete liderança só vira líder, na aprovação, se o convite de
--         origem não foi revogado e quem o criou ainda pode nomear; senão entra como membro.
--         Revogar o convite também rebaixa a promessa dos pedidos pendentes que vieram dele;
--       - o convite comum de organizador ou admin também morre quando quem criou deixa de ser
--         admin ativo da comunidade (o Criador da plataforma continua valendo);
--       - a igreja só para consulta (cobrança, 0040) ou suspensa não recebe ninguém pelo convite
--         de ministério (prévia `indisponivel`, aceite UJ001);
--       - a prévia só diz o nome da igreja e do ministério quando o convite vale;
--       - quem criou o convite fica sabendo de quem entrou ou pediu para entrar por ele (fila de
--         notificações, preferência "Ministérios"; o nome da pessoa só no sino);
--       - a conta fica travada no aceite: dois aceites simultâneos da mesma conta não tentam
--         criar dois vínculos.

-- ================================================================ convites

alter table uj.convites
  add column ministerio_id uuid references uj.ministerios (id) on delete cascade,
  add column funcao_no_ministerio text check (funcao_no_ministerio in ('membro', 'lider')),
  add constraint convites_ministerio_completo
    check ((ministerio_id is null) = (funcao_no_ministerio is null)),
  add constraint convites_ministerio_so_membro
    check (ministerio_id is null or papel = 'membro'),
  -- Liderança é para uma pessoa: o link de líder que vaza não nomeia um grupo inteiro.
  add constraint convites_lider_uma_pessoa
    check (funcao_no_ministerio is distinct from 'lider' or usos_maximos = 1);
create index convites_ministerio on uj.convites (ministerio_id);

-- Ministério da MESMA comunidade e ativo. Roda como dona: quem convida não precisa enxergar o
-- ministério por outro caminho.
create function uj.guardar_convite_de_ministerio() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  m uj.ministerios;
begin
  if new.ministerio_id is null then
    return new;
  end if;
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
revoke all on function uj.guardar_convite_de_ministerio() from public;

create trigger convites_ministerio_guardar before insert or update of ministerio_id on uj.convites
  for each row execute function uj.guardar_convite_de_ministerio();

-- As políticas de 0001 (só a administração) continuam. Estas somam o convite de ministério:
-- a organização vê, cria e revoga os de qualquer ministério; o líder, só os que ELE criou para
-- um ministério que lidera, e só de membro.
create policy convites_ministerio_ler on uj.convites for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual()) and ministerio_id is not null
         and ((select uj.nivel_no_contexto()) >= 20
              or ((select uj.nivel_no_contexto()) >= 10
                  and criado_por = (select uj.conta_atual())
                  and ministerio_id = any ((select uj.ministerios_que_lidero())::uuid[]))));
create policy convites_ministerio_criar on uj.convites for insert to uj_api
  with check (comunidade_id = (select uj.comunidade_atual()) and ministerio_id is not null
              and criado_por = (select uj.conta_atual()) and email_destino is null
              and ((select uj.nivel_gravavel_no_contexto()) >= 20
                   or ((select uj.nivel_gravavel_no_contexto()) >= 10
                       and funcao_no_ministerio = 'membro'
                       and ministerio_id = any ((select uj.ministerios_que_lidero())::uuid[]))));
create policy convites_ministerio_revogar on uj.convites for update to uj_api
  using (comunidade_id = (select uj.comunidade_atual()) and ministerio_id is not null
         and ((select uj.nivel_gravavel_no_contexto()) >= 20
              or ((select uj.nivel_gravavel_no_contexto()) >= 10
                  and criado_por = (select uj.conta_atual())
                  and ministerio_id = any ((select uj.ministerios_que_lidero())::uuid[]))))
  with check (comunidade_id = (select uj.comunidade_atual()) and ministerio_id is not null
              and ((select uj.nivel_gravavel_no_contexto()) >= 20
                   or ((select uj.nivel_gravavel_no_contexto()) >= 10
                       and criado_por = (select uj.conta_atual())
                       and ministerio_id = any ((select uj.ministerios_que_lidero())::uuid[]))));

grant insert (ministerio_id, funcao_no_ministerio, usos_maximos) on uj.convites to uj_api;

-- O convite de ministério ainda dá o que promete? Ministério ativo, e quem criou continua podendo
-- dar aquilo: admin ou organizador com vínculo ativo; no convite de membro, também quem ainda
-- lidera aquele ministério. Rebaixado, fora da comunidade ou sem a liderança: o link morre (senão
-- a liderança sobreviveria, no link, a um rebaixamento).
create function uj.convite_de_ministerio_vale(p_convite uuid) returns boolean
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select exists (
      select 1
        from uj.convites c
        join uj.ministerios m on m.id = c.ministerio_id and m.arquivado_em is null
        join uj.vinculos v on v.conta_id = c.criado_por and v.comunidade_id = c.comunidade_id
                          and v.estado = 'ativo'
        join uj.contas a on a.id = v.conta_id and a.estado = 'ativa'
       where c.id = p_convite
         and (v.papel in ('admin', 'organizador')
              or (c.funcao_no_ministerio = 'membro'
                  and exists (select 1 from uj.ministerio_participantes p
                               where p.ministerio_id = m.id and p.vinculo_id = v.id
                                 and p.funcao = 'lider'))))
  $$;
revoke all on function uj.convite_de_ministerio_vale(uuid) from public;

-- O convite COMUM (sem ministério) de organizador ou admin ainda vale? Só enquanto quem criou é
-- admin ativo da comunidade (a mesma regra do convite de ministério: rebaixado ou fora, o link
-- morre). O do Criador da plataforma (comunidade nova, intervenção) continua valendo enquanto a
-- conta dele está ativa. Convite de membro e de ministério: verdadeiro (têm regra própria).
create function uj.convite_comum_vale(p_convite uuid) returns boolean
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select exists (
      select 1
        from uj.convites c
       where c.id = p_convite
         and (c.ministerio_id is not null or c.papel = 'membro'
              or exists (select 1 from uj.contas a
                          where a.id = c.criado_por and a.estado = 'ativa'
                            and (a.plataforma_proprietario
                                 or exists (select 1 from uj.vinculos v
                                             where v.conta_id = a.id
                                               and v.comunidade_id = c.comunidade_id
                                               and v.estado = 'ativo' and v.papel = 'admin')))))
  $$;
revoke all on function uj.convite_comum_vale(uuid) from public;

-- Revogar um convite de líder rebaixa a promessa dos pedidos pendentes que vieram dele: o link
-- vazado e cancelado não deixa pedido nenhum esperando para virar líder.
create function uj.rebaixar_pedidos_do_convite_revogado() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
begin
  update uj.pedidos_de_entrada x set funcao_no_ministerio = 'membro'
   where x.convite_id = new.id and x.estado = 'pendente' and x.funcao_no_ministerio = 'lider';
  return null;
end
$$;
revoke all on function uj.rebaixar_pedidos_do_convite_revogado() from public;

-- ================================================================ prévia do convite

-- Igual à de 0001, mais a comunidade (para a API devolver no aceite) e o ministério com a função.
-- Convite de ministério que não vale mais (ministério arquivado, quem criou perdeu o poder de
-- dar aquilo, igreja só para consulta ou suspensa) aparece como `indisponivel`, como a comunidade
-- que não recebe gente; o convite comum de organizador ou admin, também, quando quem criou deixou
-- de ser admin. O nome da igreja e o do ministério só aparecem quando o convite vale: o link
-- velho, cancelado ou vazado não conta a quem o achou de onde ele é.
drop function uj.consultar_convite(bytea);
create function uj.consultar_convite(p_token_hmac bytea)
  returns table (convite_id uuid, comunidade_id uuid, comunidade_nome text, comunidade_cor text,
                 papel text, email_destino text, situacao text, ministerio_id uuid,
                 ministerio_nome text, funcao_no_ministerio text)
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    with x as (
      select c.id, m.id as comunidade, m.nome as nome_da_comunidade, m.cor, c.papel,
             c.email_destino,
             case
               when c.revogado_em is not null then 'revogado'
               when c.expira_em <= now() then 'expirado'
               when c.usos >= c.usos_maximos then 'usado'
               when m.estado <> 'ativa' then 'indisponivel'
               when c.ministerio_id is null and not uj.convite_comum_vale(c.id) then 'indisponivel'
               when c.ministerio_id is not null
                    and (uj.so_leitura_por_cobranca(m.id)
                         or not uj.convite_de_ministerio_vale(c.id)) then 'indisponivel'
               else 'valido'
             end as situacao,
             c.ministerio_id, mi.nome as nome_do_ministerio, c.funcao_no_ministerio
        from uj.convites c
        join uj.comunidades m on m.id = c.comunidade_id
        left join uj.ministerios mi on mi.id = c.ministerio_id
       where c.token_hmac = p_token_hmac
    )
    select x.id, x.comunidade, case when x.situacao = 'valido' then x.nome_da_comunidade end,
           x.cor, x.papel, x.email_destino, x.situacao, x.ministerio_id,
           case when x.situacao = 'valido' then x.nome_do_ministerio end, x.funcao_no_ministerio
      from x
  $$;
revoke all on function uj.consultar_convite(bytea) from public;
grant execute on function uj.consultar_convite(bytea) to uj_auth;

-- ================================================================ aceite antigo

-- Igual à de 0001, mais: convite de ministério não passa por aqui (UJ001). Ele tem regra própria
-- de entrada (pedido quando quem criou não é admin) e vai por `uj.aceitar_convite_de_ministerio`.
-- O convite de organizador ou admin cujo criador deixou de ser admin também não (UJ001). A conta
-- fica travada: dois aceites simultâneos da mesma conta não tentam criar dois vínculos (o
-- segundo espera e encontra o vínculo do primeiro).
create or replace function uj.aceitar_convite(p_token_hmac bytea, p_conta uuid) returns uuid
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  c uj.convites;
  email_da_conta text;
  existente uj.vinculos;
  v_id uuid;
begin
  select email into email_da_conta from uj.contas where id = p_conta and estado = 'ativa'
     for update;
  if not found then
    raise exception 'conta invalida' using errcode = 'UJ004';
  end if;

  select * into c from uj.convites where token_hmac = p_token_hmac for update;
  if not found or c.ministerio_id is not null or c.revogado_em is not null
     or c.expira_em <= now() or c.usos >= c.usos_maximos
     or (select estado from uj.comunidades where id = c.comunidade_id) <> 'ativa'
     or not uj.convite_comum_vale(c.id) then
    raise exception 'convite indisponivel' using errcode = 'UJ001';
  end if;
  if c.email_destino is not null and c.email_destino <> email_da_conta then
    raise exception 'convite destinado a outro e-mail' using errcode = 'UJ002';
  end if;

  select * into existente from uj.vinculos
   where conta_id = p_conta and comunidade_id = c.comunidade_id for update;
  if found and existente.estado = 'ativo' then
    raise exception 'ja participa da comunidade' using errcode = 'UJ003';
  end if;
  -- Vínculo DESATIVADO por um admin não volta por qualquer link de convite:
  -- só por convite dirigido ao e-mail da pessoa (decisão consciente de quem convidou).
  if found and existente.estado = 'desativado' and c.email_destino is null then
    raise exception 'convite indisponivel' using errcode = 'UJ001';
  end if;

  update uj.convites set usos = usos + 1, ultimo_uso_em = now() where id = c.id;

  if existente.id is not null then
    update uj.vinculos
       set papel = c.papel, estado = 'ativo', designacoes = '{}', convite_id = c.id
     where id = existente.id
    returning id into v_id;
  else
    insert into uj.vinculos (conta_id, comunidade_id, papel, convite_id)
      values (p_conta, c.comunidade_id, c.papel, c.id)
    returning id into v_id;
  end if;

  insert into uj.auditoria (conta_id, comunidade_id, acao, recurso_tipo, recurso_id, detalhes)
    values (p_conta, c.comunidade_id, 'convite.aceito', 'convite', c.id::text,
            jsonb_build_object('papel', c.papel, 'vinculo', v_id));
  return v_id;
end
$$;

-- Igual à de 0001, mais: com convite de ministério, só cria a conta (vínculo nulo). O aceite vem
-- em seguida, na MESMA transação da API, por `uj.aceitar_convite_de_ministerio`, que precisa do
-- consentimento TC-03 (vai para o vínculo novo ou para o pedido de entrada). Antes de tudo, o
-- convite precisa valer (a mesma situação da prévia): sem isso, o link que não vale mais criaria a
-- conta e só falharia depois (UJ001).
create or replace function uj.criar_conta_por_convite(p_token_hmac bytea, p_nome text,
                                                      p_email text, p_whatsapp text,
                                                      p_senha_hash text)
  returns table (conta_id uuid, vinculo_id uuid)
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  nova uuid;
  de_ministerio boolean;
begin
  if (select x.situacao from uj.consultar_convite(p_token_hmac) x) is distinct from 'valido' then
    raise exception 'convite indisponivel' using errcode = 'UJ001';
  end if;
  if exists (select 1 from uj.contas a where a.email = lower(p_email)) then
    raise exception 'e-mail ja possui conta' using errcode = 'UJ005';
  end if;
  insert into uj.contas (nome, email, email_verificado_em, whatsapp, senha_hash)
    values (btrim(p_nome), lower(p_email), now(), p_whatsapp, p_senha_hash)
  returning id into nova;
  select x.ministerio_id is not null into de_ministerio
    from uj.convites x where x.token_hmac = p_token_hmac;
  if coalesce(de_ministerio, false) then
    return query select nova, null::uuid;
    return;
  end if;
  return query select nova, uj.aceitar_convite(p_token_hmac, nova);
end
$$;

-- ================================================================ pedido de entrada com ministério

alter table uj.pedidos_de_entrada drop constraint pedidos_de_entrada_origem_check;
alter table uj.pedidos_de_entrada add constraint pedidos_de_entrada_origem_check
  check (origem in ('codigo', 'busca', 'convite'));
alter table uj.pedidos_de_entrada
  -- O ministério (e a função nele) que o convite prometeu: vale quando o pedido é aceito.
  add column ministerio_id uuid references uj.ministerios (id) on delete cascade,
  add column funcao_no_ministerio text check (funcao_no_ministerio in ('membro', 'lider')),
  -- Só para a auditoria: de qual convite veio o pedido.
  add column convite_id uuid references uj.convites (id) on delete set null,
  add constraint pedidos_de_entrada_ministerio_completo
    check ((ministerio_id is null) = (funcao_no_ministerio is null));
create index pedidos_de_entrada_ministerio on uj.pedidos_de_entrada (ministerio_id);
create index pedidos_de_entrada_convite on uj.pedidos_de_entrada (convite_id);

create trigger convites_revogado_rebaixa_pedidos after update of revogado_em on uj.convites
  for each row
  when (old.revogado_em is null and new.revogado_em is not null
        and new.funcao_no_ministerio = 'lider')
  execute function uj.rebaixar_pedidos_do_convite_revogado();

-- ================================================================ aceite do convite de ministério

-- Chamada pelo `uj_auth` (o mesmo caminho do aceite de sempre), com a conta já autenticada (ou
-- recém-criada) e a idade já conferida pela API. Trava o convite (FOR UPDATE): dois aceites
-- simultâneos não passam juntos do limite de usos. Quem nomeia é quem CRIOU o convite: a
-- participação é gravada pela dona (o gatilho de 0037 confere quem grava) e a auditoria guarda
-- `nomeado_por`. Os avisos de 0034 ("faz parte", "é líder") saem pelos gatilhos de sempre; quem
-- criou o convite recebe "Uma pessoa entrou no ministério X pelo seu convite." ou "Uma pessoa pediu
-- para entrar na igreja pelo seu convite." (tipo `ministerios`; o nome da pessoa só aparece no
-- sino, por `uj.assunto_da_notificacao`). A CONTA também fica travada desde o começo: dois aceites
-- simultâneos da mesma conta (dois links de admin) não tentam criar dois vínculos; o segundo
-- espera e encontra o vínculo do primeiro.
--
-- Resultado: `entrou` (entrou no ministério, e na comunidade se ainda não era dela),
-- `pedido_enviado` (vira pedido de entrada, com o ministério) ou `ja_participava` (nada muda e o
-- convite não gasta uso).
-- Erros: UJ001 convite indisponível (inclui quem criou sem poder mais dar aquilo e a igreja só
-- para consulta pela cobrança), UJ002 e-mail
-- diferente, UJ004 conta inválida, UJ088 vínculo desativado, UJ111 ministério arquivado, 42501
-- quem criou um convite de líder tentando usá-lo em si, UJ080 rodinhas, UJ084 e UJ085 limites do
-- pedido de entrada, UJ112 sem o consentimento sobre a fé (TC-03) e UJ087 sem a ciência do
-- responsável (16 e 17 anos).
--
-- Consentimento (`p_consentimento`, TC-03) e ciência do responsável (`p_responsavel`) só são
-- exigidos quando o aceite cria vínculo ou pedido de entrada: quem já é membro ativo da
-- comunidade deu os dele ao entrar, e repetir não faria sentido. A decisão fica aqui, com o
-- vínculo travado, porque o `uj_auth` não lê vínculos.
create function uj.aceitar_convite_de_ministerio(p_token_hmac bytea, p_conta uuid,
                                                 p_versao_tc03 int, p_forma text,
                                                 p_responsavel boolean, p_consentimento boolean)
  returns table (resultado text, comunidade_id uuid, ministerio_id uuid, vinculo_id uuid)
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
#variable_conflict use_column
declare
  c uj.convites;
  email_da_conta text;
  existente uj.vinculos;
  papel_de_quem_criou text;
  atual text;
  v uuid;
  pedido uuid;
  fim text;
  participacao uuid;
  nome_do_ministerio text;
begin
  select a.email into email_da_conta from uj.contas a where a.id = p_conta and a.estado = 'ativa'
     for update;
  if not found then
    raise exception 'conta invalida' using errcode = 'UJ004';
  end if;

  select * into c from uj.convites x where x.token_hmac = p_token_hmac for update;
  if not found or c.ministerio_id is null or c.revogado_em is not null
     or c.expira_em <= now() or c.usos >= c.usos_maximos
     or (select m.estado from uj.comunidades m where m.id = c.comunidade_id) <> 'ativa'
     or uj.so_leitura_por_cobranca(c.comunidade_id) then
    raise exception 'convite indisponivel' using errcode = 'UJ001';
  end if;
  if c.email_destino is not null and c.email_destino <> email_da_conta then
    raise exception 'convite destinado a outro e-mail' using errcode = 'UJ002';
  end if;
  if exists (select 1 from uj.ministerios m
              where m.id = c.ministerio_id and m.arquivado_em is not null) then
    raise exception 'ministerio arquivado' using errcode = 'UJ111';
  end if;
  if not uj.convite_de_ministerio_vale(c.id) then
    raise exception 'convite indisponivel' using errcode = 'UJ001';
  end if;
  if c.funcao_no_ministerio = 'lider' and p_conta = c.criado_por then
    raise exception 'ninguem se nomeia lider' using errcode = '42501';
  end if;

  select * into existente from uj.vinculos x
   where x.conta_id = p_conta and x.comunidade_id = c.comunidade_id for update;
  if found and existente.estado = 'desativado' then
    -- A participação pausada pela liderança não volta por link (como no aceite de sempre).
    raise exception 'vinculo desativado' using errcode = 'UJ088';
  end if;

  if found and existente.estado = 'ativo' then
    -- (a) Já é da comunidade: só o ministério.
    v := existente.id;
    select p.funcao into atual from uj.ministerio_participantes p
     where p.ministerio_id = c.ministerio_id and p.vinculo_id = v
     for update;
    if atual is null then
      insert into uj.ministerio_participantes (comunidade_id, ministerio_id, vinculo_id, funcao)
        values (c.comunidade_id, c.ministerio_id, v, c.funcao_no_ministerio);
    elsif atual = 'membro' and c.funcao_no_ministerio = 'lider' then
      update uj.ministerio_participantes p set funcao = 'lider'
       where p.ministerio_id = c.ministerio_id and p.vinculo_id = v;
    else
      return query select 'ja_participava'::text, c.comunidade_id, c.ministerio_id, v;
      return;
    end if;
    fim := 'entrou';
  else
    -- (b) e (c) criam vínculo ou pedido: aí valem o TC-03 e, para 16 e 17, o responsável.
    if p_consentimento is not true then
      raise exception 'consentimento necessario' using errcode = 'UJ112';
    end if;
    if (select a.faixa_etaria from uj.contas a where a.id = p_conta) = '16_17'
       and p_responsavel is not true then
      raise exception 'responsavel necessario' using errcode = 'UJ087';
    end if;
    select x.papel into papel_de_quem_criou from uj.vinculos x
     where x.conta_id = c.criado_por and x.comunidade_id = c.comunidade_id
       and x.estado = 'ativo';
    if papel_de_quem_criou = 'admin' then
      -- (b) Ainda não é da comunidade e quem convidou é admin: entra direto, como membro.
      v := uj.entrar_como_membro(p_conta, c.comunidade_id, p_versao_tc03, p_forma, p_responsavel);
      update uj.vinculos x set convite_id = c.id where x.id = v;
      insert into uj.ministerio_participantes (comunidade_id, ministerio_id, vinculo_id, funcao)
        values (c.comunidade_id, c.ministerio_id, v, c.funcao_no_ministerio);
      fim := 'entrou';
    else
      -- (c) Quem convidou é organizador ou líder: pedido de entrada, como pelo código. A conta
      -- travada (no começo) serializa os pedidos dela (o teto de pendentes não estoura).
      select x.id into pedido from uj.pedidos_de_entrada x
       where x.comunidade_id = c.comunidade_id and x.conta_id = p_conta and x.estado = 'pendente';
      if pedido is not null then
        -- Um pedido leva um ministério: o do convite mais recente, sem perder a liderança já
        -- prometida no mesmo ministério. Nesse caso o pedido fica como estava, com o convite de
        -- líder de origem: é ele que a aprovação confere (revogado ou sem poder, vira membro).
        update uj.pedidos_de_entrada x
           set funcao_no_ministerio = c.funcao_no_ministerio,
               ministerio_id = c.ministerio_id,
               convite_id = c.id
         where x.id = pedido
           and not (x.ministerio_id = c.ministerio_id and x.funcao_no_ministerio = 'lider');
      else
        if (select count(*) from uj.pedidos_de_entrada x
              join uj.comunidades m on m.id = x.comunidade_id
             where x.conta_id = p_conta and x.estado = 'pendente' and m.estado = 'ativa')
           >= uj.limite_de_pedidos_pendentes_por_conta() then
          raise exception 'pedidos pendentes demais' using errcode = 'UJ084';
        end if;
        if exists (select 1 from uj.pedidos_de_entrada x
                    where x.comunidade_id = c.comunidade_id and x.conta_id = p_conta
                      and x.estado = 'recusado'
                      and x.decidido_em > now() - make_interval(
                            days => uj.dias_de_espera_depois_de_recusa())) then
          raise exception 'pedido recusado recentemente' using errcode = 'UJ085';
        end if;
        insert into uj.pedidos_de_entrada (comunidade_id, conta_id, origem, consentimento_versao,
                                           consentimento_forma, responsavel_ciente,
                                           ministerio_id, funcao_no_ministerio, convite_id)
          values (c.comunidade_id, p_conta, 'convite', p_versao_tc03, p_forma, p_responsavel,
                  c.ministerio_id, c.funcao_no_ministerio, c.id)
        returning id into pedido;
        perform uj.avisar_pedido_de_entrada(c.comunidade_id, pedido);
        insert into uj.auditoria (conta_id, comunidade_id, acao, recurso_tipo, recurso_id,
                                  detalhes)
          values (p_conta, c.comunidade_id, 'pedido_entrada.criado', 'pedido_de_entrada',
                  pedido::text, jsonb_build_object('origem', 'convite'));
      end if;
      fim := 'pedido_enviado';
    end if;
  end if;

  update uj.convites x set usos = x.usos + 1, ultimo_uso_em = now() where x.id = c.id;
  insert into uj.auditoria (conta_id, comunidade_id, acao, recurso_tipo, recurso_id, detalhes)
    values (p_conta, c.comunidade_id, 'convite.aceito', 'convite', c.id::text,
            jsonb_build_object('ministerio', c.ministerio_id, 'funcao', c.funcao_no_ministerio,
                               'resultado', fim, 'vinculo', v, 'pedido', pedido,
                               'nomeado_por', c.criado_por));

  -- Quem criou o convite fica sabendo (preferência "Ministérios", vínculo ativo, cota e
  -- deduplicação de `uj.enfileirar_notificacao`). O texto do aparelho não leva o nome da pessoa.
  if c.criado_por <> p_conta then
    select m.nome into nome_do_ministerio from uj.ministerios m where m.id = c.ministerio_id;
    if fim = 'entrou' then
      select p.id into participacao from uj.ministerio_participantes p
       where p.ministerio_id = c.ministerio_id and p.vinculo_id = v;
      perform uj.enfileirar_notificacao(c.comunidade_id, c.criado_por, 'ministerios',
        'ministerio_convite_entrada', participacao, 'Ministérios',
        'Uma pessoa entrou no ministério ' || nome_do_ministerio || ' pelo seu convite.');
    else
      perform uj.enfileirar_notificacao(c.comunidade_id, c.criado_por, 'ministerios',
        'ministerio_convite_pedido', pedido, 'Ministérios',
        'Uma pessoa pediu para entrar na igreja pelo seu convite. A organização vai avaliar.');
    end if;
  end if;
  return query select fim, c.comunidade_id, c.ministerio_id, v;
end
$$;
revoke all on function uj.aceitar_convite_de_ministerio(bytea, uuid, int, text, boolean, boolean)
  from public;
grant execute on function uj.aceitar_convite_de_ministerio(bytea, uuid, int, text, boolean, boolean)
  to uj_auth;

-- ================================================================ decidir o pedido

-- Igual à de 0022, mais: o pedido aceito que veio de convite de ministério já põe a pessoa no
-- ministério (se ele ainda está ativo). A LIDERANÇA prometida só vale se o convite de origem não
-- foi revogado e quem o criou ainda pode nomear (`uj.convite_de_ministerio_vale`): senão a pessoa
-- entra como membro, e um link de líder vazado e cancelado não nomeia ninguém. Quem nomeia é quem
-- criou o convite (`nomeado_por`, para a auditoria da API); ninguém decide o próprio pedido para
-- virar líder. Quem criou o convite fica sabendo da entrada ("Uma pessoa entrou no ministério X.";
-- o nome só no sino).
--
-- Devolve também o que aconteceu com o ministério (`ministerio_id`, `ministerio_nome`,
-- `funcao_no_ministerio`, nulos quando o pedido não trazia ministério ou ele foi arquivado nesse
-- meio tempo e a pessoa entrou só na igreja) e `nomeado_por`.
drop function uj.decidir_pedido(uuid, boolean);
create function uj.decidir_pedido(p_pedido uuid, p_aceitar boolean)
  returns table (estado text, vinculo_id uuid, conta_id uuid, ministerio_id uuid,
                 ministerio_nome text, funcao_no_ministerio text, nomeado_por uuid)
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
#variable_conflict use_column
declare
  p uj.pedidos_de_entrada;
  v uuid;
  nome_do_ministerio text;
  funcao_final text;
  participacao uuid;
  quem_nomeou uuid;
  ministerio_final uuid;
begin
  if uj.nivel_gravavel_no_contexto() < 20 then
    raise exception 'so organizadores decidem pedidos' using errcode = '42501';
  end if;
  select * into p from uj.pedidos_de_entrada x
   where x.id = p_pedido and x.comunidade_id = uj.comunidade_atual()
   for update;
  if not found or p.estado = 'cancelado' then
    raise exception 'pedido nao encontrado' using errcode = 'P0002';
  end if;
  quem_nomeou := (select x.criado_por from uj.convites x where x.id = p.convite_id);
  if p.estado = 'aceito' and p_aceitar then
    -- Repetição da mesma decisão: a mesma resposta, com o ministério em que a pessoa está.
    select x.id into v from uj.vinculos x
     where x.conta_id = p.conta_id and x.comunidade_id = p.comunidade_id;
    select m.id, m.nome, mp.funcao into ministerio_final, nome_do_ministerio, funcao_final
      from uj.ministerio_participantes mp
      join uj.ministerios m on m.id = mp.ministerio_id and m.arquivado_em is null
     where mp.ministerio_id = p.ministerio_id and mp.vinculo_id = v;
    return query select 'aceito'::text, v, p.conta_id, ministerio_final, nome_do_ministerio,
                        funcao_final, case when ministerio_final is not null then quem_nomeou end;
    return;
  end if;
  if p.estado = 'recusado' and not p_aceitar then
    return query select 'recusado'::text, null::uuid, p.conta_id, null::uuid, null::text,
                        null::text, null::uuid;
    return;
  end if;
  if p.estado <> 'pendente' then
    raise exception 'pedido ja respondido' using errcode = 'UJ082';
  end if;

  if p_aceitar then
    if not exists (select 1 from uj.contas a where a.id = p.conta_id and a.estado = 'ativa') then
      raise exception 'conta invalida' using errcode = 'UJ004';
    end if;
    if p.funcao_no_ministerio = 'lider' and p.conta_id = uj.conta_atual() then
      raise exception 'ninguem se nomeia lider' using errcode = '42501';
    end if;
    v := uj.entrar_como_membro(p.conta_id, p.comunidade_id, p.consentimento_versao,
                               p.consentimento_forma, p.responsavel_ciente);
    if p.ministerio_id is not null then
      select m.nome into nome_do_ministerio from uj.ministerios m
       where m.id = p.ministerio_id and m.arquivado_em is null;
      if found then
        funcao_final := p.funcao_no_ministerio;
        if funcao_final = 'lider' and not exists (
             select 1 from uj.convites x
              where x.id = p.convite_id and x.revogado_em is null
                and x.ministerio_id = p.ministerio_id and x.funcao_no_ministerio = 'lider'
                and uj.convite_de_ministerio_vale(x.id)) then
          funcao_final := 'membro';
        end if;
        insert into uj.ministerio_participantes as mp (comunidade_id, ministerio_id, vinculo_id,
                                                       funcao)
          values (p.comunidade_id, p.ministerio_id, v, funcao_final)
          on conflict (ministerio_id, vinculo_id) do update set funcao = 'lider'
            where mp.funcao = 'membro' and excluded.funcao = 'lider';
        -- A função que vale agora (quem voltou com participação guardada pode já ser líder).
        select mp.id, mp.funcao into participacao, funcao_final
          from uj.ministerio_participantes mp
         where mp.ministerio_id = p.ministerio_id and mp.vinculo_id = v;
        ministerio_final := p.ministerio_id;
        if quem_nomeou is not null and quem_nomeou <> p.conta_id then
          perform uj.enfileirar_notificacao(p.comunidade_id, quem_nomeou, 'ministerios',
            'ministerio_convite_aprovado', participacao, 'Ministérios',
            'Uma pessoa entrou no ministério ' || nome_do_ministerio || '.');
        end if;
      else
        nome_do_ministerio := null;
      end if;
    end if;
  end if;
  update uj.pedidos_de_entrada x
     set estado = case when p_aceitar then 'aceito' else 'recusado' end,
         decidido_por = uj.conta_atual(), decidido_em = now(), mensagem = null
   where x.id = p.id;
  perform uj.enfileirar_notificacao(p.comunidade_id, p.conta_id, 'pedido_decidido',
    'pedido_de_entrada', p.id, 'Pedido de entrada respondido',
    'Seu pedido para entrar numa comunidade foi respondido. Abra o app para ver.');
  return query select case when p_aceitar then 'aceito' else 'recusado' end, v, p.conta_id,
                      ministerio_final, nome_do_ministerio, funcao_final,
                      case when ministerio_final is not null then quem_nomeou end;
end
$$;
revoke all on function uj.decidir_pedido(uuid, boolean) from public;
grant execute on function uj.decidir_pedido(uuid, boolean) to uj_api;

-- ================================================================ avisos a quem criou o convite

-- Igual à de 0037, mais os avisos a quem criou o convite: os de entrada e de aprovação abrem o
-- ministério (pela participação, enquanto ela existir e o ministério estiver ativo); o de pedido,
-- o ministério que o pedido leva.
create or replace function uj.alvo_da_notificacao(p_notificacao uuid) returns uuid
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select case n.recurso_tipo
             when 'aviso' then
               (select a.id from uj.avisos a
                 where a.id = n.recurso_id and a.comunidade_id = n.comunidade_id
                   and a.estado = 'publicado')
             when 'evento' then
               (select e.id from uj.eventos e
                 where e.id = n.recurso_id and e.comunidade_id = n.comunidade_id
                   and (e.status <> 'rascunho'
                        or exists (select 1 from uj.vinculos v
                                    where v.conta_id = n.conta_id
                                      and v.comunidade_id = e.comunidade_id
                                      and v.estado = 'ativo'
                                      and (v.papel in ('organizador', 'admin')
                                           or exists (select 1
                                                        from uj.ministerio_participantes p
                                                        join uj.ministerios m
                                                          on m.id = p.ministerio_id
                                                       where p.vinculo_id = v.id
                                                         and p.funcao = 'lider'
                                                         and m.id = e.ministerio_id
                                                         and m.arquivado_em is null)))))
             when 'inscricao' then
               (select e.id from uj.inscricoes i join uj.eventos e on e.id = i.evento_id
                 where i.id = n.recurso_id and e.comunidade_id = n.comunidade_id
                   and e.status <> 'rascunho')
             when 'ministerio' then
               (select m.id from uj.ministerios m
                 where m.id = n.recurso_id and m.comunidade_id = n.comunidade_id
                   and m.arquivado_em is null)
             when 'ministerio_lider' then
               (select m.id from uj.ministerio_participantes p
                  join uj.ministerios m on m.id = p.ministerio_id
                 where p.id = n.recurso_id and m.comunidade_id = n.comunidade_id
                   and m.arquivado_em is null)
             when 'ministerio_convite_entrada' then
               (select m.id from uj.ministerio_participantes p
                  join uj.ministerios m on m.id = p.ministerio_id
                 where p.id = n.recurso_id and m.comunidade_id = n.comunidade_id
                   and m.arquivado_em is null)
             when 'ministerio_convite_aprovado' then
               (select m.id from uj.ministerio_participantes p
                  join uj.ministerios m on m.id = p.ministerio_id
                 where p.id = n.recurso_id and m.comunidade_id = n.comunidade_id
                   and m.arquivado_em is null)
             when 'ministerio_convite_pedido' then
               (select m.id from uj.pedidos_de_entrada x
                  join uj.ministerios m on m.id = x.ministerio_id
                 where x.id = n.recurso_id and m.comunidade_id = n.comunidade_id
                   and m.arquivado_em is null)
           end
      from uj.notificacoes n
     where n.id = p_notificacao
       and n.conta_id = uj.conta_atual()
       and n.comunidade_id = any (uj.comunidades_da_caixa())
  $$;

-- Igual à de 0028, mais o assunto dos avisos a quem criou o convite, só no sino (dentro do app,
-- para a própria conta): "Ana entrou no ministério Música pelo seu convite.", "Ana pediu para
-- entrar na igreja pelo seu convite. A organização vai avaliar." e "Ana entrou no ministério
-- Música.". O texto que vai ao aparelho continua sem o nome (NOT-02). Conta anonimizada ou
-- inativa: sem assunto.
create or replace function uj.assunto_da_notificacao(p_notificacao uuid)
  returns table (assunto text, evento_id uuid)
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    with n as (
      select n.* from uj.notificacoes n
       where n.id = p_notificacao
         and n.conta_id = uj.conta_atual()
         and n.comunidade_id = any (uj.comunidades_da_caixa())
    ),
    ev as (
      select e.id, e.titulo
        from n join uj.eventos e on e.comunidade_id = n.comunidade_id and e.status <> 'rascunho'
       where (n.recurso_tipo = 'evento' and e.id = n.recurso_id)
          or (n.recurso_tipo = 'atribuicao' and e.id = (
                select a.evento_id from uj.atribuicoes a
                 where a.id = n.recurso_id and a.comunidade_id = n.comunidade_id))
          or (n.recurso_tipo = 'inscricao' and e.id = (
                select i.evento_id from uj.inscricoes i
                 where i.id = n.recurso_id and i.comunidade_id = n.comunidade_id))
          or (n.recurso_tipo = 'substituicao' and e.id = (
                select a.evento_id from uj.substituicoes s
                  join uj.atribuicoes a on a.id = s.atribuicao_id
                 where s.id = n.recurso_id and s.comunidade_id = n.comunidade_id))
    ),
    av as (
      select a.titulo
        from n join uj.avisos a on a.id = n.recurso_id and a.comunidade_id = n.comunidade_id
       where n.recurso_tipo = 'aviso'
         and a.estado = 'publicado'
         and (a.visivel_ate is null or a.visivel_ate > now())
         and not exists (select 1 from uj.bloqueios b
                          where b.comunidade_id = n.comunidade_id and b.conta_id = n.conta_id
                            and b.bloqueada_conta_id = a.criado_por)
    ),
    convite as (
      select case n.recurso_tipo
               when 'ministerio_convite_entrada' then
                 a.nome || ' entrou no ministério ' || m.nome || ' pelo seu convite.'
               else a.nome || ' entrou no ministério ' || m.nome || '.'
             end as texto
        from n
        join uj.ministerio_participantes p on p.id = n.recurso_id
                                          and p.comunidade_id = n.comunidade_id
        join uj.ministerios m on m.id = p.ministerio_id
        join uj.vinculos v on v.id = p.vinculo_id
        join uj.contas a on a.id = v.conta_id and a.estado = 'ativa'
       where n.recurso_tipo in ('ministerio_convite_entrada', 'ministerio_convite_aprovado')
      union all
      select a.nome || ' pediu para entrar na igreja pelo seu convite. A organização vai avaliar.'
        from n
        join uj.pedidos_de_entrada x on x.id = n.recurso_id and x.comunidade_id = n.comunidade_id
        join uj.contas a on a.id = x.conta_id and a.estado = 'ativa'
       where n.recurso_tipo = 'ministerio_convite_pedido'
    )
    select coalesce((select titulo from av), (select titulo from ev),
                    (select texto from convite limit 1)),
           (select id from ev)
  $$;
