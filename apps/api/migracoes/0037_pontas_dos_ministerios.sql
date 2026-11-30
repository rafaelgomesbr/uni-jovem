-- Pontas dos Ministérios (ADR 0010, D89 a D92), 29/11/2026. Itens da revisão do coordenador e da
-- revisão de segurança, numa migração só:
--
--   * Quem cuida do encontro é avisado: a recusa de convocação e o pedido de substituição sem
--     equipe vão aos líderes ativos do ministério do encontro; a organização só recebe quando o
--     encontro é Geral ou o ministério está sem líder ativo. Ninguém recebe aviso do próprio ato.
--   * Desativar não apaga: só sair da comunidade ou ser removido apaga as participações. Com o
--     vínculo desativado, a participação fica guardada e sem efeito (toda leitura filtra vínculo
--     ativo); reativar devolve a participação e a liderança.
--   * Ninguém se nomeia líder (S1): nem a organização a si mesma, na API e aqui.
--   * A própria pessoa (inclusive o líder) sai do ministério; se o último líder sai, a
--     organização é avisada. Quem é tirado por outra pessoa, perde a liderança, ou lidera o
--     ministério para onde foi um encontro com convocados também é avisado (tipo `ministerios`).
--   * Trazer para o ministério fecha o acompanhamento de "Quem quer ajudar" ("Já conversamos").
--   * O líder vê a lista de inscritos e faz o check-in do encontro do ministério dele; lê os
--     modelos da comunidade; cadastra música nova na biblioteca (sem editar nem apagar).
--   * Log de sincronização: o que só a organização recebia (nível 20) e o líder agora lê chega a
--     ele também, com `conta_alvo`: notas internas, repertório de rascunho, inscrições, presenças,
--     repetições do ministério e modelos. Líder de ministério arquivado não recebe mais (S6).
--   * Texto de pedido de oração não passa por nada disto.

-- ================================================================ quem lidera

-- Os líderes (vínculo ativo) dos ministérios ATIVOS dados. Base de avisos e do log.
create function uj.lideres_ativos(p_ministerios uuid[])
  returns table (vinculo_id uuid, conta_id uuid, papel text)
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select distinct v.id, v.conta_id, v.papel
      from uj.ministerio_participantes p
      join uj.ministerios m on m.id = p.ministerio_id and m.arquivado_em is null
      join uj.vinculos v on v.id = p.vinculo_id and v.estado = 'ativo'
     where p.ministerio_id = any (p_ministerios) and p.funcao = 'lider'
  $$;
revoke all on function uj.lideres_ativos(uuid[]) from public;

-- Quem cuida de um encontro: os líderes ativos do ministério dele; sem ministério (Geral), com o
-- ministério arquivado ou sem líder ativo, a organização. `p_exceto` (quem causou o aviso) fica de
-- fora; se ela era a única líder, o aviso sobe para a organização.
create function uj.quem_cuida_do_encontro(p_comunidade uuid, p_ministerio uuid, p_exceto uuid)
  returns setof uuid
  language plpgsql stable security definer
  set search_path = pg_catalog, uj
  as $$
begin
  return query
    select l.conta_id from uj.lideres_ativos(array_remove(array[p_ministerio], null)) l
     where l.vinculo_id is distinct from p_exceto;
  if found then
    return;
  end if;
  return query
    select v.conta_id from uj.vinculos v
     where v.comunidade_id = p_comunidade and v.estado = 'ativo'
       and v.papel in ('organizador', 'admin') and v.id is distinct from p_exceto;
end
$$;
revoke all on function uj.quem_cuida_do_encontro(uuid, uuid, uuid) from public;

-- ================================================================ A2: recusa e substituição

-- Igual à de 0023; o aviso vai a quem cuida do encontro (líderes do ministério ou organização).
create or replace function uj.notificar_recusa_de_atribuicao() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  r record;
  ministerio uuid;
begin
  if new.estado <> 'recusada' or old.estado = 'recusada' then
    return null;
  end if;
  select e.ministerio_id into ministerio from uj.eventos e
   where e.id = new.evento_id and e.comunidade_id = new.comunidade_id
     and e.status in ('publicado', 'adiado')
     and e.inicio + make_interval(mins => e.duracao_min) > now();
  if not found then
    return null;
  end if;
  for r in select x as conta_id
             from uj.quem_cuida_do_encontro(new.comunidade_id, ministerio, new.vinculo_id) x loop
    perform uj.enfileirar_notificacao(new.comunidade_id, r.conta_id, 'escalas', 'evento',
      new.evento_id, 'Convocação recusada',
      'Alguém não pode servir num encontro. Toque para convocar outra pessoa.');
  end loop;
  return null;
end
$$;

-- Igual à de 0011; com a equipe vazia, o aviso vai a quem cuida do encontro.
create or replace function uj.notificar_substituicao() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  r record;
  ev uuid;
  ministerio uuid;
  avisados int := 0;
begin
  if tg_op = 'INSERT' then
    if new.para_vinculo_id is not null then
      -- Dirigido: o nome de quem pede é necessário para a pessoa decidir.
      perform uj.enfileirar_notificacao(new.comunidade_id,
        (select conta_id from uj.vinculos where id = new.para_vinculo_id), 'substituicoes',
        'substituicao', new.id, 'Pedido de substituição',
        coalesce(uj.primeiro_nome_do_vinculo(new.pedida_por), 'Alguém')
          || ' pediu para você assumir uma escala. Abra o app para responder.');
    else
      select a.evento_id, e.ministerio_id into ev, ministerio
        from uj.atribuicoes a join uj.eventos e on e.id = a.evento_id
       where a.id = new.atribuicao_id;
      for r in select distinct v.conta_id from uj.atribuicoes a join uj.vinculos v on v.id = a.vinculo_id
                where a.evento_id = ev and a.vinculo_id <> new.pedida_por and v.estado = 'ativo' loop
        perform uj.enfileirar_notificacao(new.comunidade_id, r.conta_id, 'substituicoes',
          'substituicao', new.id, 'Pedido de substituição',
          'Alguém da equipe pediu substituição numa escala. Veja se você pode assumir.');
        avisados := avisados + 1;
      end loop;
      -- Equipe vazia: avisa quem cuida do encontro.
      if avisados = 0 then
        for r in select x as conta_id
                   from uj.quem_cuida_do_encontro(new.comunidade_id, ministerio, new.pedida_por) x loop
          perform uj.enfileirar_notificacao(new.comunidade_id, r.conta_id, 'substituicoes',
            'substituicao', new.id, 'Pedido de substituição',
            'Há um pedido de substituição numa escala sem ninguém para assumir.');
        end loop;
      end if;
    end if;
  elsif new.estado = 'assumida' and old.estado <> 'assumida' then
    perform uj.enfileirar_notificacao(new.comunidade_id,
      (select conta_id from uj.vinculos where id = new.pedida_por), 'substituicoes',
      'substituicao', new.id, 'Substituição aceita',
      'Alguém assumiu a escala que você pediu para trocar.');
  end if;
  return null;
end
$$;

-- ================================================================ A3: desativar não apaga

-- Desativar é reversível (a administração reativa): a participação fica guardada e, enquanto o
-- vínculo não está ativo, não vale (as funções e as rotas filtram vínculo ativo). Sair da
-- comunidade e ser removido (estado `removido`, inclusive o desativado há 12 meses que a rotina
-- remove) apagam, como antes.
drop trigger vinculos_sem_ministerios on uj.vinculos;
create trigger vinculos_sem_ministerios after update of estado on uj.vinculos
  for each row when (new.estado = 'removido' and old.estado <> 'removido')
  execute function uj.apagar_participacoes_do_vinculo();

-- ================================================================ S1: ninguém se nomeia líder

-- Sem `security definer` de propósito: `current_user` precisa ser quem grava (uj_api), e a
-- dona (migrações, demonstração) passa. Ninguém se torna líder sozinho (ADR 0010): nem quem
-- organiza, senão a liderança sobreviveria a um rebaixamento de papel.
create function uj.ninguem_se_nomeia_lider() returns trigger
  language plpgsql
  set search_path = pg_catalog, uj
  as $$
begin
  if current_user = 'uj_dono' then
    return new;
  end if;
  if new.funcao = 'lider' and (tg_op = 'INSERT' or old.funcao <> 'lider')
     and new.vinculo_id = uj.vinculo_da_conta_no_contexto() then
    raise exception 'ninguem se nomeia lider' using errcode = '42501';
  end if;
  return new;
end
$$;
revoke all on function uj.ninguem_se_nomeia_lider() from public;

create trigger ministerio_participantes_ninguem_se_nomeia
  before insert or update of funcao on uj.ministerio_participantes
  for each row execute function uj.ninguem_se_nomeia_lider();

-- ================================================================ M3: sair do ministério

-- A própria pessoa apaga a própria participação (inclusive a de líder). Tirar outra pessoa
-- continua na política de 0034.
create policy ministerio_participantes_sair on uj.ministerio_participantes for delete to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and (select uj.nivel_gravavel_no_contexto()) >= 10
         and vinculo_id = (select uj.vinculo_da_conta_no_contexto()));

-- ================================================================ B4, M10: avisos do caminho de volta

-- Quem é tirado do ministério por outra pessoa fica sabendo; quem sai sozinho, não (a fila já
-- pula a própria conta). Sair da comunidade apaga as participações sem aviso de ministério. Se o
-- último líder ativo sai por conta própria (do ministério ou da comunidade), a organização é
-- avisada, para nomear outro.
create function uj.avisar_saida_do_ministerio() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  m uj.ministerios;
  pessoa uj.vinculos;
  r record;
begin
  select * into m from uj.ministerios where id = old.ministerio_id;
  select * into pessoa from uj.vinculos where id = old.vinculo_id;
  -- Comunidade ou ministério sendo apagados: nada a avisar.
  if m.id is null or pessoa.id is null then
    return null;
  end if;
  if pessoa.estado = 'ativo' and pessoa.conta_id is distinct from uj.conta_atual() then
    -- Recurso novo a cada vez: a deduplicação de 1 h da fila não engole a saída logo depois
    -- da entrada ("Você agora faz parte"). Sem destino no app (ela não está mais lá).
    perform uj.enfileirar_notificacao(old.comunidade_id, pessoa.conta_id, 'ministerios',
      'ministerio_saida', gen_random_uuid(), 'Ministérios',
      'Você não faz mais parte do ministério ' || m.nome || '.');
  end if;
  if old.funcao = 'lider' and m.arquivado_em is null
     and pessoa.conta_id is not distinct from uj.conta_atual()
     and not exists (select 1 from uj.lideres_ativos(array[m.id]) l
                      where l.vinculo_id <> old.vinculo_id) then
    for r in select v.conta_id from uj.vinculos v
              where v.comunidade_id = old.comunidade_id and v.estado = 'ativo'
                and v.papel in ('organizador', 'admin') and v.id <> old.vinculo_id loop
      perform uj.enfileirar_notificacao(old.comunidade_id, r.conta_id, 'ministerios', 'ministerio',
        m.id, 'Ministérios', 'O ministério ' || m.nome || ' ficou sem líder.');
    end loop;
  end if;
  return null;
end
$$;
revoke all on function uj.avisar_saida_do_ministerio() from public;

create trigger ministerio_participantes_avisar_saida after delete on uj.ministerio_participantes
  for each row execute function uj.avisar_saida_do_ministerio();

-- Quem perde a liderança (continua no ministério, como membro) fica sabendo, e abre o ministério.
-- O recurso é o ministério: a deduplicação de 1 h só cala se a pessoa recebeu "Você agora faz
-- parte" dele há menos de uma hora (a nomeação usa a participação como recurso).
create function uj.avisar_lideranca_retirada() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  nome text;
begin
  if not (old.funcao = 'lider' and new.funcao = 'membro') then
    return null;
  end if;
  select m.nome into nome from uj.ministerios m where m.id = new.ministerio_id;
  perform uj.enfileirar_notificacao(new.comunidade_id,
    (select v.conta_id from uj.vinculos v where v.id = new.vinculo_id and v.estado = 'ativo'),
    'ministerios', 'ministerio', new.ministerio_id, 'Ministérios',
    'Você não é mais líder do ministério ' || nome || '.');
  return null;
end
$$;
revoke all on function uj.avisar_lideranca_retirada() from public;

create trigger ministerio_participantes_avisar_lideranca after update of funcao
  on uj.ministerio_participantes
  for each row execute function uj.avisar_lideranca_retirada();

-- Um encontro com gente convocada passa para outro ministério: os líderes do ministério de
-- destino ficam sabendo (agora a equipe é deles). Só encontro que ainda vai acontecer.
create function uj.avisar_encontro_que_mudou_de_ministerio() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  r record;
  nome text;
begin
  if new.ministerio_id is null or new.ministerio_id is not distinct from old.ministerio_id
     or new.status not in ('rascunho', 'publicado', 'adiado')
     or new.inicio + make_interval(mins => new.duracao_min) <= now()
     or not exists (select 1 from uj.atribuicoes a
                     where a.evento_id = new.id and a.estado <> 'recusada') then
    return null;
  end if;
  select m.nome into nome from uj.ministerios m where m.id = new.ministerio_id;
  for r in select l.conta_id from uj.lideres_ativos(array[new.ministerio_id]) l loop
    perform uj.enfileirar_notificacao(new.comunidade_id, r.conta_id, 'ministerios', 'evento',
      new.id, 'Ministérios',
      'Um encontro com pessoas convocadas passou para o ministério ' || nome || '.');
  end loop;
  return null;
end
$$;
revoke all on function uj.avisar_encontro_que_mudou_de_ministerio() from public;

create trigger eventos_avisar_troca_de_ministerio after update of ministerio_id on uj.eventos
  for each row execute function uj.avisar_encontro_que_mudou_de_ministerio();

-- ================================================================ M6: trazer fecha o acompanhamento

-- Quem a liderança traz para o ministério (pela lista de "Quem quer ajudar" ou direto) e estava
-- "Novo" ou "Vou falar" numa área ligada a ele passa a "Já conversamos", por quem trouxe. A
-- pessoa que entra sozinha (não há rota para isso) ou a dona não fecham nada.
create function uj.fechar_acompanhamento_ao_trazer() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  quem uuid := uj.vinculo_da_conta_no_contexto();
begin
  if quem is null or quem = new.vinculo_id then
    return null;
  end if;
  update uj.interesses i
     set acompanhamento = 'conversamos', acompanhado_por = quem, acompanhado_em = now()
   where i.vinculo_id = new.vinculo_id and i.comunidade_id = new.comunidade_id
     and i.acompanhamento in ('novo', 'vou_falar')
     and i.areas && (select m.areas from uj.ministerios m where m.id = new.ministerio_id);
  return null;
end
$$;
revoke all on function uj.fechar_acompanhamento_ao_trazer() from public;

create trigger ministerio_participantes_fechar_acompanhamento after insert
  on uj.ministerio_participantes
  for each row execute function uj.fechar_acompanhamento_ao_trazer();

-- ================================================================ M4: WhatsApp para o líder

-- O WhatsApp de quem marcou área ligada a um ministério ativo que a pessoa do contexto lidera
-- (as mesmas pessoas que ela já vê em "Quem quer ajudar"), e nada além: nem e-mail, nem quem está
-- fora da lista dela. A pessoa deixou o WhatsApp para a liderança falar com ela sobre servir, e o
-- líder é quem vai falar. `uj.pessoas_da_comunidade()` continua dando contato só à organização.
create function uj.whatsapp_para_o_lider() returns table (vinculo_id uuid, whatsapp text)
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select v.id, a.whatsapp
      from uj.interesses i
      join uj.vinculos v on v.id = i.vinculo_id and v.estado = 'ativo'
      join uj.contas a on a.id = v.conta_id and a.estado = 'ativa'
     where i.comunidade_id = uj.comunidade_atual()
       and uj.nivel_no_contexto() >= 10
       and i.areas && uj.areas_que_lidero()
  $$;
revoke all on function uj.whatsapp_para_o_lider() from public;
grant execute on function uj.whatsapp_para_o_lider() to uj_api;

-- ================================================================ M8: inscrições e presença

-- O líder lê as inscrições e as presenças do encontro do ministério dele e registra presença
-- (check-in); a organização como antes; o membro, só as próprias.
drop policy inscricoes_ler on uj.inscricoes;
create policy inscricoes_ler on uj.inscricoes for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_no_contexto()) >= 20
              or vinculo_id = (select uj.vinculo_da_conta_no_contexto())
              or ((select uj.nivel_no_contexto()) >= 10
                  and evento_id = any ((select uj.eventos_que_lidero())::uuid[]))));
drop policy presencas_ler on uj.presencas;
create policy presencas_ler on uj.presencas for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_no_contexto()) >= 20
              or vinculo_id = (select uj.vinculo_da_conta_no_contexto())
              or ((select uj.nivel_no_contexto()) >= 10
                  and evento_id = any ((select uj.eventos_que_lidero())::uuid[]))));
drop policy presencas_gravar on uj.presencas;
create policy presencas_gravar on uj.presencas for all to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_gravavel_no_contexto()) >= 20
              or ((select uj.nivel_gravavel_no_contexto()) >= 10
                  and evento_id = any ((select uj.eventos_que_lidero())::uuid[]))))
  with check (comunidade_id = (select uj.comunidade_atual())
              and ((select uj.nivel_gravavel_no_contexto()) >= 20
                   or ((select uj.nivel_gravavel_no_contexto()) >= 10
                       and evento_id = any ((select uj.eventos_que_lidero())::uuid[])))
              and registrada_por = (select uj.vinculo_da_conta_no_contexto()));

-- ================================================================ B9: modelos

-- Quem lidera algum ministério ativo lê os modelos (para montar o encontro do ministério dele).
drop policy modelos_ler on uj.modelos;
create policy modelos_ler on uj.modelos for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_no_contexto()) >= 20
              or ((select uj.nivel_no_contexto()) >= 10
                  and cardinality((select uj.ministerios_que_lidero())) > 0)));

-- ================================================================ A1: o líder cadastra música

-- Só INSERT, em nome próprio: editar e apagar continuam na política de 0009 (organização).
create policy musicas_cadastrar on uj.musicas for insert to uj_api
  with check (comunidade_id = (select uj.comunidade_atual())
              and (select uj.nivel_gravavel_no_contexto()) >= 10
              and cardinality((select uj.ministerios_que_lidero())) > 0
              and criado_por = (select uj.conta_atual()));

-- ================================================================ log de sincronização

-- Igual à de 0034; líder de ministério arquivado não recebe mais a linha (S6).
create or replace function uj.registrar_mudanca_de_evento() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  linha record;
  ministerios uuid[];
begin
  if tg_op = 'DELETE' then linha := old; else linha := new; end if;
  insert into uj.mudancas (comunidade_id, tabela, registro_id, operacao, nivel_minimo)
    values (linha.comunidade_id, 'eventos', linha.id, left(tg_op, 1),
            case when linha.status = 'rascunho' then 20 else 10 end);
  ministerios := array_remove(array[linha.ministerio_id], null);
  if tg_op = 'UPDATE' then
    if old.status <> 'rascunho' and new.status <> 'rascunho' then
      ministerios := '{}';
    elsif old.ministerio_id is not null and old.ministerio_id is distinct from new.ministerio_id then
      ministerios := ministerios || old.ministerio_id;
    end if;
  elsif linha.status <> 'rascunho' then
    ministerios := '{}';
  end if;
  if cardinality(ministerios) > 0 then
    insert into uj.mudancas (comunidade_id, tabela, registro_id, operacao, nivel_minimo, conta_alvo)
      select distinct linha.comunidade_id, 'eventos', linha.id, left(tg_op, 1), 10, l.conta_id
        from uj.lideres_ativos(ministerios) l
       where l.papel = 'membro';
  end if;
  return null;
end
$$;

-- O que só a organização recebia no log (nível 20) e o líder do ministério também lê ganha uma
-- linha para cada líder (que é membro: a organização já recebe a de nível 20). O argumento diz
-- de onde vem o ministério: `evento` (o do encontro da linha), `evento_rascunho` (idem, só
-- enquanto o encontro é rascunho, como o repertório), `serie` (o da repetição, o antigo e o novo)
-- e `comunidade` (todos os ministérios: os modelos valem para qualquer um).
create function uj.registrar_mudanca_para_lideres() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  linha record;
  ministerios uuid[];
  rascunho boolean;
begin
  if tg_op = 'DELETE' then linha := old; else linha := new; end if;
  case tg_argv[0]
    when 'evento', 'evento_rascunho' then
      select array_remove(array[e.ministerio_id], null), e.status = 'rascunho'
        into ministerios, rascunho
        from uj.eventos e where e.id = linha.evento_id;
      if tg_argv[0] = 'evento_rascunho' and not coalesce(rascunho, false) then
        return null;
      end if;
    when 'serie' then
      ministerios := array_remove(array[linha.ministerio_id], null);
      if tg_op = 'UPDATE' then
        if old.ministerio_id is not null and old.ministerio_id is distinct from new.ministerio_id then
          ministerios := ministerios || old.ministerio_id;
        end if;
      end if;
    when 'comunidade' then
      select coalesce(array_agg(m.id), '{}') into ministerios
        from uj.ministerios m where m.comunidade_id = linha.comunidade_id;
  end case;
  if coalesce(cardinality(ministerios), 0) = 0 then
    return null;
  end if;
  insert into uj.mudancas (comunidade_id, tabela, registro_id, operacao, nivel_minimo, conta_alvo)
    select distinct linha.comunidade_id, tg_table_name, linha.id, left(tg_op, 1), 10, l.conta_id
      from uj.lideres_ativos(ministerios) l
     where l.papel = 'membro';
  return null;
end
$$;
revoke all on function uj.registrar_mudanca_para_lideres() from public;

create trigger notas_mudanca_para_lideres after insert or update or delete on uj.notas_internas
  for each row execute function uj.registrar_mudanca_para_lideres('evento');
create trigger repertorio_itens_mudanca_para_lideres
  after insert or update or delete on uj.repertorio_itens
  for each row execute function uj.registrar_mudanca_para_lideres('evento_rascunho');
create trigger inscricoes_mudanca_para_lideres after insert or update or delete on uj.inscricoes
  for each row execute function uj.registrar_mudanca_para_lideres('evento');
create trigger presencas_mudanca_para_lideres after insert or update or delete on uj.presencas
  for each row execute function uj.registrar_mudanca_para_lideres('evento');
create trigger series_mudanca_para_lideres after insert or update or delete on uj.series
  for each row execute function uj.registrar_mudanca_para_lideres('serie');
create trigger modelos_mudanca_para_lideres after insert or update or delete on uj.modelos
  for each row execute function uj.registrar_mudanca_para_lideres('comunidade');

-- ================================================================ avisos que abrem a tela certa

-- "Um encontro passou para o seu ministério" pode ser de um rascunho: quem lidera o ministério
-- do encontro (ou organiza) enxerga o rascunho no app, então o aviso abre o encontro para essas
-- pessoas. Para as demais, rascunho continua sem destino, como antes (igual à de 0034).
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
           end
      from uj.notificacoes n
     where n.id = p_notificacao
       and n.conta_id = uj.conta_atual()
       and n.comunidade_id = any (uj.comunidades_da_caixa())
  $$;

-- "Você não é mais líder" com recurso próprio: com o ministério como recurso, a deduplicação de
-- 1 h (por conta, tipo e recurso) o calava logo depois de "Você agora faz parte". Sem destino
-- fixo, o app abre a lista de ministérios, onde a pessoa vê o ministério de que continua membro.
create or replace function uj.avisar_lideranca_retirada() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
declare
  nome text;
begin
  if not (old.funcao = 'lider' and new.funcao = 'membro') then
    return null;
  end if;
  select m.nome into nome from uj.ministerios m where m.id = new.ministerio_id;
  perform uj.enfileirar_notificacao(new.comunidade_id,
    (select v.conta_id from uj.vinculos v where v.id = new.vinculo_id and v.estado = 'ativo'),
    'ministerios', 'ministerio_saida', gen_random_uuid(), 'Ministérios',
    'Você não é mais líder do ministério ' || nome || '.');
  return null;
end
$$;
revoke all on function uj.avisar_lideranca_retirada() from public;
