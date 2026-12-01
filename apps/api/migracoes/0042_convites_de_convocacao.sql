-- Convites de convocação: convocar quem ainda não tem o app (ADR 0012, D101), 01/12/2026.
--
--   * O convite de sempre (`uj.convites`) ganha o encontro (`evento_id`) e a função nele
--     (`funcao`, o mesmo texto curto da atribuição). O link tem o mesmo formato
--     (`/convite#t=...`) e o token continua guardado só como HMAC.
--   * Convite de convocação é para UMA pessoa (`usos_maximos = 1`), nunca dá papel acima de membro,
--     não é dirigido a e-mail e não se mistura com o de ministério. Vence em até 7 dias ou no fim do
--     encontro, o que vier antes (o gatilho encurta `expira_em`).
--   * Quem cria: quem pode convocar naquele encontro (`escala.atribuir`: organização em qualquer
--     encontro; líder, nos encontros do ministério que lidera). A API confere pela matriz e a RLS
--     confere de novo. Só encontro publicado ou adiado que ainda não terminou: o rascunho ninguém
--     vê, e o nome dele não pode aparecer numa página pública.
--   * Aceite por `uj.aceitar_convite_de_convocacao` (SECURITY DEFINER, chamada pelo `uj_auth`, como
--     os outros aceites): quem já é da comunidade é convocado direto, sem repetir o TC-03; quem não
--     é entra como membro (com o TC-03 e, para 16 e 17, a ciência do responsável) e já é convocado.
--     EXCEÇÃO consciente à regra da D97 ("só a administração põe gente direto"): aqui o organizador
--     ou o líder também põe, porque o link vale para uma pessoa, para um encontro, por poucos dias,
--     e morre se quem criou perde o poder de convocar. As rodinhas (30 pessoas) valem pelo gatilho
--     de vínculos, como em toda entrada.
--     Limites da exceção (revisão de 01/12/2026): quem foi REMOVIDO da comunidade (pela liderança,
--     pela desativação vencida ou porque saiu) só volta por link de convocação criado por um admin
--     ativo, o mesmo poder que já devolve a pessoa por convite comum (0001) ou de ministério
--     (0041, caminho b); organizador e líder recebem UJ114. E quem teve pedido de entrada recusado
--     há menos de `uj.dias_de_espera_depois_de_recusa()` dias não entra por link de organizador ou
--     de líder (UJ085, como no caminho c de 0041): o link não passa por cima da recusa da
--     liderança. Vínculo desativado continua sem voltar por link nenhum (UJ088).
--   * A convocação nasce CONFIRMADA: tocar em "Aceitar" na tela do convite já é a resposta "vou";
--     criá-la pendente faria a pessoa responder a mesma pergunta duas vezes (D98).
--   * Encontro cancelado, encerrado ou que já terminou: o convite não vale (prévia `indisponivel`,
--     aceite UJ113). Quem criou rebaixado, fora da comunidade ou sem a liderança do ministério do
--     encontro: o link morre (UJ001), como no convite de ministério.
--   * Quem criou fica sabendo quando a pessoa aceita (preferência "Escalas", texto genérico, sem
--     nome nem título no aparelho; no sino, o título do encontro, como os outros avisos de
--     encontro).
--   * Os aceites antigos (`uj.aceitar_convite`, `uj.aceitar_convite_de_ministerio`) recusam o
--     convite de convocação, e `uj.criar_conta_por_convite` só cria a conta (o aceite vem em
--     seguida, na mesma transação da API, como no de ministério).

-- ================================================================ convites

alter table uj.convites
  add column evento_id uuid references uj.eventos (id) on delete cascade,
  add column funcao text check (funcao is null or length(btrim(funcao)) between 2 and 60),
  add constraint convites_convocacao_completo check ((evento_id is null) = (funcao is null)),
  -- Uma pessoa, papel de membro, sem e-mail de destino e sem ministério: o link de convocação que
  -- vaza não leva um grupo para dentro da comunidade.
  add constraint convites_convocacao_uma_pessoa
    check (evento_id is null
           or (usos_maximos = 1 and papel = 'membro' and email_destino is null
               and ministerio_id is null));
create index convites_evento on uj.convites (evento_id);

-- Encontro da MESMA comunidade, publicado ou adiado, que ainda não terminou; o convite vence no
-- fim do encontro se ele vier antes dos dias pedidos. Roda como dona: quem convida não precisa
-- enxergar o encontro por outro caminho.
create function uj.guardar_convite_de_convocacao() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  e uj.eventos;
  fim timestamptz;
begin
  if new.evento_id is null then
    return new;
  end if;
  select * into e from uj.eventos x where x.id = new.evento_id;
  if not found or e.comunidade_id <> new.comunidade_id then
    raise exception 'encontro de outra comunidade' using errcode = '23503';
  end if;
  fim := e.inicio + make_interval(mins => e.duracao_min);
  if e.status not in ('publicado', 'adiado') or fim <= now() then
    raise exception 'encontro indisponivel' using errcode = 'UJ113';
  end if;
  new.expira_em := least(new.expira_em, fim);
  return new;
end
$$;
revoke all on function uj.guardar_convite_de_convocacao() from public;

create trigger convites_convocacao_guardar before insert or update of evento_id on uj.convites
  for each row execute function uj.guardar_convite_de_convocacao();

-- As políticas de 0001 (administração) e de 0041 (ministério) continuam. Estas somam o convite de
-- convocação: a organização vê, cria e cancela em qualquer encontro; o líder, só nos encontros do
-- ministério que lidera, e só vê e cancela os que ELE criou (o mesmo desenho de 0041). Quem criou
-- precisa poder cancelar o link que mandou para a pessoa errada, sem pedir à administração.
create policy convites_convocacao_ler on uj.convites for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual()) and evento_id is not null
         and ((select uj.nivel_no_contexto()) >= 20
              or ((select uj.nivel_no_contexto()) >= 10
                  and criado_por = (select uj.conta_atual())
                  and evento_id = any ((select uj.eventos_que_lidero())::uuid[]))));
create policy convites_convocacao_criar on uj.convites for insert to uj_api
  with check (comunidade_id = (select uj.comunidade_atual()) and evento_id is not null
              and criado_por = (select uj.conta_atual()) and email_destino is null
              and ministerio_id is null and papel = 'membro'
              and ((select uj.nivel_gravavel_no_contexto()) >= 20
                   or ((select uj.nivel_gravavel_no_contexto()) >= 10
                       and evento_id = any ((select uj.eventos_que_lidero())::uuid[]))));
create policy convites_convocacao_revogar on uj.convites for update to uj_api
  using (comunidade_id = (select uj.comunidade_atual()) and evento_id is not null
         and ((select uj.nivel_gravavel_no_contexto()) >= 20
              or ((select uj.nivel_gravavel_no_contexto()) >= 10
                  and criado_por = (select uj.conta_atual())
                  and evento_id = any ((select uj.eventos_que_lidero())::uuid[]))))
  with check (comunidade_id = (select uj.comunidade_atual()) and evento_id is not null
              and ((select uj.nivel_gravavel_no_contexto()) >= 20
                   or ((select uj.nivel_gravavel_no_contexto()) >= 10
                       and criado_por = (select uj.conta_atual())
                       and evento_id = any ((select uj.eventos_que_lidero())::uuid[]))));

grant insert (evento_id, funcao) on uj.convites to uj_api;

-- O encontro do convite ainda recebe gente? Publicado ou adiado, sem ter terminado.
create function uj.encontro_do_convite_aberto(p_convite uuid) returns boolean
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select exists (
      select 1 from uj.convites c join uj.eventos e on e.id = c.evento_id
       where c.id = p_convite and e.status in ('publicado', 'adiado')
         and e.inicio + make_interval(mins => e.duracao_min) > now())
  $$;
revoke all on function uj.encontro_do_convite_aberto(uuid) from public;

-- O convite de convocação ainda dá o que promete? O encontro está aberto e quem criou continua
-- podendo convocar nele: organizador ou admin com vínculo ativo, ou líder (ainda) do ministério
-- do encontro, com o ministério ativo. Rebaixado, fora ou sem a liderança: o link morre.
create function uj.convite_de_convocacao_vale(p_convite uuid) returns boolean
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select uj.encontro_do_convite_aberto(p_convite) and exists (
      select 1
        from uj.convites c
        join uj.eventos e on e.id = c.evento_id
        join uj.vinculos v on v.conta_id = c.criado_por and v.comunidade_id = c.comunidade_id
                          and v.estado = 'ativo'
        join uj.contas a on a.id = v.conta_id and a.estado = 'ativa'
       where c.id = p_convite
         and (v.papel in ('admin', 'organizador')
              or exists (select 1 from uj.ministerio_participantes p
                           join uj.ministerios m on m.id = p.ministerio_id
                          where m.id = e.ministerio_id and m.arquivado_em is null
                            and p.vinculo_id = v.id and p.funcao = 'lider')))
  $$;
revoke all on function uj.convite_de_convocacao_vale(uuid) from public;

-- ================================================================ prévia do convite

-- Igual à de 0041, mais o encontro (título, início, fuso) e a função do convite de convocação. O
-- convite de convocação que não vale mais (encontro cancelado, encerrado ou que já terminou,
-- quem criou sem poder convocar, igreja só para consulta) aparece como `indisponivel`. O título do
-- encontro e a função, como os nomes, só aparecem quando o convite vale: o link vencido, usado ou
-- cancelado não conta mais nada do encontro. `usos_maximos` deixa a página pública decidir se o
-- link pode ir ao Google Play (ADR 0012: só o de uma pessoa, de membro e sem e-mail de destino).
drop function uj.consultar_convite(bytea);
create function uj.consultar_convite(p_token_hmac bytea)
  returns table (convite_id uuid, comunidade_id uuid, comunidade_nome text, comunidade_cor text,
                 papel text, email_destino text, situacao text, ministerio_id uuid,
                 ministerio_nome text, funcao_no_ministerio text, evento_id uuid,
                 evento_titulo text, evento_inicio timestamptz, evento_fuso text, funcao text,
                 usos_maximos int)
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
               when c.ministerio_id is null and c.evento_id is null
                    and not uj.convite_comum_vale(c.id) then 'indisponivel'
               when c.ministerio_id is not null
                    and (uj.so_leitura_por_cobranca(m.id)
                         or not uj.convite_de_ministerio_vale(c.id)) then 'indisponivel'
               when c.evento_id is not null
                    and (uj.so_leitura_por_cobranca(m.id)
                         or not uj.convite_de_convocacao_vale(c.id)) then 'indisponivel'
               else 'valido'
             end as situacao,
             c.ministerio_id, mi.nome as nome_do_ministerio, c.funcao_no_ministerio,
             c.evento_id, e.titulo as titulo_do_evento, e.inicio, e.fuso, c.funcao,
             c.usos_maximos
        from uj.convites c
        join uj.comunidades m on m.id = c.comunidade_id
        left join uj.ministerios mi on mi.id = c.ministerio_id
        left join uj.eventos e on e.id = c.evento_id
       where c.token_hmac = p_token_hmac
    )
    select x.id, x.comunidade, case when x.situacao = 'valido' then x.nome_da_comunidade end,
           x.cor, x.papel, x.email_destino, x.situacao, x.ministerio_id,
           case when x.situacao = 'valido' then x.nome_do_ministerio end, x.funcao_no_ministerio,
           x.evento_id, case when x.situacao = 'valido' then x.titulo_do_evento end,
           case when x.situacao = 'valido' then x.inicio end,
           case when x.situacao = 'valido' then x.fuso end,
           case when x.situacao = 'valido' then x.funcao end, x.usos_maximos
      from x
  $$;
revoke all on function uj.consultar_convite(bytea) from public;
grant execute on function uj.consultar_convite(bytea) to uj_auth;

-- ================================================================ aceites antigos

-- Igual à de 0041, mais: convite de convocação não passa por aqui (UJ001); ele vai por
-- `uj.aceitar_convite_de_convocacao`, que também convoca.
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
  if not found or c.ministerio_id is not null or c.evento_id is not null
     or c.revogado_em is not null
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

-- Igual à de 0041, mais: com convite de convocação, também só cria a conta (vínculo nulo). O
-- aceite vem em seguida, na MESMA transação da API, por `uj.aceitar_convite_de_convocacao`.
create or replace function uj.criar_conta_por_convite(p_token_hmac bytea, p_nome text,
                                                      p_email text, p_whatsapp text,
                                                      p_senha_hash text)
  returns table (conta_id uuid, vinculo_id uuid)
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  nova uuid;
  so_a_conta boolean;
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
  select x.ministerio_id is not null or x.evento_id is not null into so_a_conta
    from uj.convites x where x.token_hmac = p_token_hmac;
  if coalesce(so_a_conta, false) then
    return query select nova, null::uuid;
    return;
  end if;
  return query select nova, uj.aceitar_convite(p_token_hmac, nova);
end
$$;

-- (O aceite de ministério de 0041 já recusa o convite sem ministério com UJ001.)

-- ================================================================ aceite da convocação

-- Chamada pelo `uj_auth` (o mesmo caminho dos outros aceites), com a conta já autenticada (ou
-- recém-criada) e a idade já conferida pela API. Trava a conta e o convite (FOR UPDATE): dois
-- aceites simultâneos não passam juntos do uso único, e a mesma conta não cria dois vínculos.
--
-- Resultado: `entrou` (convocado, e membro da comunidade se ainda não era) ou `ja_participava`
-- (já estava convocado e confirmado naquele encontro com aquela função: nada muda e o convite não
-- gasta o uso).
-- Erros: UJ001 convite indisponível (inclui quem criou sem poder convocar e a igreja só para
-- consulta pela cobrança), UJ113 encontro cancelado, encerrado ou que já terminou, UJ004 conta
-- inválida, UJ088 vínculo desativado, UJ114 vínculo removido e link de quem não é admin, UJ085
-- pedido de entrada recusado há pouco e link de quem não é admin, UJ080 rodinhas, UJ112 sem o
-- TC-03 e UJ087 sem a ciência do responsável (16 e 17 anos). O TC-03 e o responsável só são
-- exigidos de quem vai entrar na comunidade agora (quem já é membro ativo deu os dele ao entrar).
create function uj.aceitar_convite_de_convocacao(p_token_hmac bytea, p_conta uuid,
                                                 p_versao_tc03 int, p_forma text,
                                                 p_responsavel boolean, p_consentimento boolean)
  returns table (resultado text, comunidade_id uuid, evento_id uuid, vinculo_id uuid,
                 atribuicao_id uuid)
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
#variable_conflict use_column
declare
  c uj.convites;
  existente uj.vinculos;
  v uuid;
  a uj.atribuicoes;
  atribuicao uuid;
  entrou_agora boolean := false;
  papel_de_quem_criou text;
begin
  perform 1 from uj.contas x where x.id = p_conta and x.estado = 'ativa' for update;
  if not found then
    raise exception 'conta invalida' using errcode = 'UJ004';
  end if;

  select * into c from uj.convites x where x.token_hmac = p_token_hmac for update;
  if not found or c.evento_id is null or c.revogado_em is not null
     or c.expira_em <= now() or c.usos >= c.usos_maximos
     or (select m.estado from uj.comunidades m where m.id = c.comunidade_id) <> 'ativa'
     or uj.so_leitura_por_cobranca(c.comunidade_id) then
    raise exception 'convite indisponivel' using errcode = 'UJ001';
  end if;
  if not uj.encontro_do_convite_aberto(c.id) then
    raise exception 'encontro indisponivel' using errcode = 'UJ113';
  end if;
  if not uj.convite_de_convocacao_vale(c.id) then
    raise exception 'convite indisponivel' using errcode = 'UJ001';
  end if;

  select * into existente from uj.vinculos x
   where x.conta_id = p_conta and x.comunidade_id = c.comunidade_id for update;
  if found and existente.estado = 'desativado' then
    -- A participação pausada pela liderança não volta por link (como nos outros aceites).
    raise exception 'vinculo desativado' using errcode = 'UJ088';
  end if;

  if found and existente.estado = 'ativo' then
    v := existente.id;
  else
    -- Vai entrar agora. O vínculo ativo de quem criou já foi conferido por
    -- `uj.convite_de_convocacao_vale`; aqui só importa se é admin.
    select x.papel into papel_de_quem_criou from uj.vinculos x
     where x.conta_id = c.criado_por and x.comunidade_id = c.comunidade_id
       and x.estado = 'ativo';
    if papel_de_quem_criou is distinct from 'admin' then
      -- Organizador e líder não desfazem a remoção (nem a saída) decidida antes: só um admin
      -- devolve a pessoa, como no convite comum e no de ministério.
      -- (`existente.estado`, não `found`: o select acima já trocou o `found`.)
      if existente.estado = 'removido' then
        raise exception 'vinculo removido' using errcode = 'UJ114';
      end if;
      -- Nem passam por cima de um pedido de entrada recusado há pouco (como o caminho c de 0041).
      if exists (select 1 from uj.pedidos_de_entrada x
                  where x.comunidade_id = c.comunidade_id and x.conta_id = p_conta
                    and x.estado = 'recusado'
                    and x.decidido_em > now() - make_interval(
                          days => uj.dias_de_espera_depois_de_recusa())) then
        raise exception 'pedido recusado recentemente' using errcode = 'UJ085';
      end if;
    end if;
    if p_consentimento is not true then
      raise exception 'consentimento necessario' using errcode = 'UJ112';
    end if;
    if (select x.faixa_etaria from uj.contas x where x.id = p_conta) = '16_17'
       and p_responsavel is not true then
      raise exception 'responsavel necessario' using errcode = 'UJ087';
    end if;
    v := uj.entrar_como_membro(p_conta, c.comunidade_id, p_versao_tc03, p_forma, p_responsavel);
    update uj.vinculos x set convite_id = c.id where x.id = v;
    entrou_agora := true;
  end if;

  -- A mesma atribuição (encontro, sem etapa, vínculo, função) que já existia: confirma.
  select * into a from uj.atribuicoes x
   where x.evento_id = c.evento_id and x.etapa_id is null and x.vinculo_id = v
     and x.funcao = c.funcao
   for update;
  if found and a.estado = 'confirmada' and not entrou_agora then
    return query select 'ja_participava'::text, c.comunidade_id, c.evento_id, v, a.id;
    return;
  end if;
  if found then
    update uj.atribuicoes x set estado = 'confirmada' where x.id = a.id;
    atribuicao := a.id;
  else
    insert into uj.atribuicoes (comunidade_id, evento_id, vinculo_id, funcao, estado)
      values (c.comunidade_id, c.evento_id, v, c.funcao, 'confirmada')
    returning id into atribuicao;
  end if;

  update uj.convites x set usos = x.usos + 1, ultimo_uso_em = now() where x.id = c.id;
  insert into uj.auditoria (conta_id, comunidade_id, acao, recurso_tipo, recurso_id, detalhes)
    values (p_conta, c.comunidade_id, 'convite.aceito', 'convite', c.id::text,
            jsonb_build_object('evento', c.evento_id, 'funcao', c.funcao, 'resultado', 'entrou',
                               'vinculo', v, 'atribuicao', atribuicao,
                               'entrou_na_comunidade', entrou_agora,
                               'convocado_por', c.criado_por));

  -- Quem criou o convite fica sabendo (preferência "Escalas", vínculo ativo, cota e
  -- deduplicação de `uj.enfileirar_notificacao`). O recurso é o ENCONTRO: o toque abre o encontro
  -- e o sino mostra o título dele (como os outros avisos de encontro); o texto do aparelho não
  -- leva nome nem título (NOT-02).
  if c.criado_por <> p_conta then
    perform uj.enfileirar_notificacao(c.comunidade_id, c.criado_por, 'escalas', 'evento',
      c.evento_id, 'Convocação',
      'A pessoa que você convidou aceitou a convocação. Abra o app para ver.');
  end if;
  return query select 'entrou'::text, c.comunidade_id, c.evento_id, v, atribuicao;
end
$$;
revoke all on function uj.aceitar_convite_de_convocacao(bytea, uuid, int, text, boolean, boolean)
  from public;
grant execute on function uj.aceitar_convite_de_convocacao(bytea, uuid, int, text, boolean,
                                                           boolean)
  to uj_auth;
