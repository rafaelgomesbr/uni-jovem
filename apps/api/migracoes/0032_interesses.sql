-- 0032: "Tenho interesse" (D85). Cada pessoa marca as áreas da igreja em que
-- gostaria de servir (Música, Desbravadores, Cozinha...) e a liderança vê quem
-- quer ajudar em quê. Segue o padrão de 0006 (disponibilidade):
--
--   * Uma linha por vínculo (`unique (vinculo_id)`): a pessoa tem um conjunto de
--     áreas por comunidade. As áreas são os identificadores de
--     `packages/dominio/src/interesses.ts`; a API valida a lista antes de chegar
--     aqui, e o banco só limita o tamanho (nada de texto livre na lista).
--   * RLS: a pessoa lê e grava só a sua; organizador e admin leem as de todos.
--     Gravar exige vínculo ativo e nível gravável (comunidade em exclusão não grava).
--   * Fim do vínculo: ao sair, ser removido ou desativado, os interesses daquela
--     comunidade somem (gatilho em `uj.vinculos`). Excluir a comunidade apaga em
--     cascata (`on delete cascade` nas duas chaves).
--   * Exportar meus dados (LGPD, portabilidade): entram os interesses.

create table uj.interesses (
  id uuid primary key default gen_random_uuid(),
  comunidade_id uuid not null references uj.comunidades (id) on delete cascade,
  vinculo_id uuid not null unique references uj.vinculos (id) on delete cascade,
  areas text[] not null default '{}' check (cardinality(areas) <= 40),
  observacao text check (length(observacao) <= 300),
  atualizado_em timestamptz not null default now()
);
create index interesses_comunidade on uj.interesses (comunidade_id);

create trigger interesses_atualizado before update on uj.interesses
  for each row execute function uj.tocar_atualizado_em();
create trigger interesses_mudanca after insert or update or delete on uj.interesses
  for each row execute function uj.registrar_mudanca('20');

alter table uj.interesses enable row level security;

create policy interesses_ler on uj.interesses for select to uj_api
  using (comunidade_id = (select uj.comunidade_atual())
         and ((select uj.nivel_no_contexto()) >= 20
              or vinculo_id = (select uj.vinculo_da_conta_no_contexto())));
create policy interesses_gravar on uj.interesses for all to uj_api
  using (comunidade_id = (select uj.comunidade_atual()) and (select uj.nivel_gravavel_no_contexto()) >= 10
         and vinculo_id = (select uj.vinculo_da_conta_no_contexto()))
  with check (comunidade_id = (select uj.comunidade_atual()) and (select uj.nivel_gravavel_no_contexto()) >= 10
         and vinculo_id = (select uj.vinculo_da_conta_no_contexto()));

grant select, delete on uj.interesses to uj_api;
grant insert (comunidade_id, vinculo_id, areas, observacao),
  update (areas, observacao) on uj.interesses to uj_api;

-- ---------------------------------------------------------------- fim do vínculo

-- Quem sai da comunidade (ou é removido ou desativado) não continua na lista de
-- "quem quer ajudar". Roda como dona da tabela: a pessoa que remove outra não
-- tem permissão de apagar a linha dela pela RLS.
create function uj.apagar_interesses_do_vinculo() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, uj
  as $$
begin
  delete from uj.interesses where vinculo_id = new.id;
  return null;
end
$$;
revoke all on function uj.apagar_interesses_do_vinculo() from public;

create trigger vinculos_sem_interesses after update of estado on uj.vinculos
  for each row when (new.estado <> 'ativo' and old.estado = 'ativo')
  execute function uj.apagar_interesses_do_vinculo();

-- ================================================================ exportar meus dados

-- Igual à de 0024, com os interesses.
create or replace function uj.exportar_meus_dados() returns jsonb
  language plpgsql stable security definer
  set search_path = pg_catalog, uj
  as $$
declare
  eu uuid := uj.conta_atual();
  vs uuid[];
  r jsonb;
begin
  if eu is null or not exists (select 1 from uj.contas where id = eu and estado = 'ativa') then
    raise exception 'conta invalida' using errcode = 'UJ004';
  end if;
  select coalesce(array_agg(id), '{}') into vs from uj.vinculos where conta_id = eu;
  select jsonb_build_object(
    'conta', (select jsonb_build_object('id', a.id, 'nome', a.nome, 'email', a.email,
                'whatsapp', a.whatsapp, 'faixaEtaria', a.faixa_etaria,
                'emailVerificadoEm', a.email_verificado_em, 'doisFatores', a.totp_ativado_em is not null,
                'criador', a.plataforma_proprietario, 'criadoEm', a.criado_em,
                'foto', (select jsonb_build_object('tipo', f.tipo, 'bytes', octet_length(f.conteudo),
                           'atualizadaEm', f.atualizado_em)
                           from uj.fotos_contas f where f.conta_id = a.id))
                from uj.contas a where a.id = eu),
    'preferencias', jsonb_build_object(
      'conta', (select to_jsonb(p) - 'conta_id' from uj.preferencias_conta p where p.conta_id = eu),
      'notificacoes', coalesce((select jsonb_agg(jsonb_build_object('comunidadeId', p.comunidade_id,
                         'tipo', p.tipo, 'ativo', p.ativo)) from uj.preferencias_notificacao p
                         where p.conta_id = eu), '[]')),
    'consentimentos', coalesce((select jsonb_agg(jsonb_build_object('texto', c.texto_id,
                         'versao', c.versao, 'comunidadeId', c.comunidade_id, 'forma', c.forma,
                         'faixaEtaria', c.faixa_etaria, 'confirmacaoAdicional', c.confirmacao_adicional,
                         'concedidoEm', c.concedido_em, 'revogadoEm', c.revogado_em)
                         order by c.concedido_em) from uj.consentimentos c where c.conta_id = eu), '[]'),
    'comunidades', coalesce((select jsonb_agg(jsonb_build_object('vinculoId', v.id,
                         'comunidadeId', v.comunidade_id, 'comunidade', m.nome, 'papel', v.papel,
                         'estado', v.estado, 'designacoes', v.designacoes, 'desde', v.criado_em,
                         'removidoEm', v.removido_em) order by m.nome)
                         from uj.vinculos v join uj.comunidades m on m.id = v.comunidade_id
                        where v.conta_id = eu), '[]'),
    'escalas', coalesce((select jsonb_agg(jsonb_build_object('comunidadeId', a.comunidade_id,
                         'evento', e.titulo, 'inicio', e.inicio, 'etapa', t.titulo, 'funcao', a.funcao,
                         'estado', a.estado) order by e.inicio)
                         from uj.atribuicoes a join uj.eventos e on e.id = a.evento_id
                         left join uj.etapas t on t.id = a.etapa_id
                        where a.vinculo_id = any (vs)), '[]'),
    'substituicoes', coalesce((select jsonb_agg(jsonb_build_object('comunidadeId', s.comunidade_id,
                         'pedidaPorMim', s.pedida_por = any (vs), 'assumidaPorMim', s.assumida_por = any (vs),
                         'motivo', case when s.pedida_por = any (vs) then s.motivo end,
                         'estado', s.estado, 'criadoEm', s.criado_em, 'resolvidaEm', s.resolvida_em)
                         order by s.criado_em) from uj.substituicoes s
                        where s.pedida_por = any (vs) or s.assumida_por = any (vs)), '[]'),
    'disponibilidades', coalesce((select jsonb_agg(jsonb_build_object('comunidadeId', d.comunidade_id,
                         'data', d.data, 'disponivel', d.disponivel, 'observacao', d.observacao)
                         order by d.data) from uj.disponibilidades d where d.vinculo_id = any (vs)), '[]'),
    'interesses', coalesce((select jsonb_agg(jsonb_build_object('comunidadeId', x.comunidade_id,
                         'areas', x.areas, 'observacao', x.observacao, 'atualizadoEm', x.atualizado_em)
                         order by x.atualizado_em) from uj.interesses x where x.vinculo_id = any (vs)), '[]'),
    'inscricoes', coalesce((select jsonb_agg(jsonb_build_object('comunidadeId', i.comunidade_id,
                         'evento', e.titulo, 'inicio', e.inicio, 'estado', i.estado,
                         'criadoEm', i.criado_em, 'canceladaEm', i.cancelada_em)
                         order by i.criado_em) from uj.inscricoes i join uj.eventos e on e.id = i.evento_id
                        where i.vinculo_id = any (vs)), '[]'),
    'presencas', coalesce((select jsonb_agg(jsonb_build_object('comunidadeId', p.comunidade_id,
                         'evento', e.titulo, 'ocorridaEm', p.ocorrida_em, 'origem', p.origem)
                         order by p.ocorrida_em) from uj.presencas p join uj.eventos e on e.id = p.evento_id
                        where p.vinculo_id = any (vs)
                           or p.inscricao_id in (select id from uj.inscricoes where vinculo_id = any (vs))), '[]'),
    'pedidosDeOracao', coalesce((select jsonb_agg(jsonb_build_object('id', p.id,
                         'comunidadeId', p.comunidade_id, 'textoCifrado', encode(p.texto_cifrado, 'base64'),
                         'visibilidade', p.visibilidade, 'anonimo', p.anonimo, 'respondidoEm', p.respondido_em,
                         'criadoEm', p.criado_em,
                         'pessoasOrando', (select count(*) from uj.intercessoes i where i.pedido_id = p.id))
                         order by p.criado_em) from uj.pedidos_oracao p where p.autor_conta_id = eu), '[]'),
    'intercessoes', coalesce((select jsonb_agg(jsonb_build_object('comunidadeId', i.comunidade_id,
                         'pedidoId', i.pedido_id, 'criadoEm', i.criado_em) order by i.criado_em)
                         from uj.intercessoes i where i.conta_id = eu), '[]'),
    'sugestoes', coalesce((select jsonb_agg(jsonb_build_object('comunidadeId', s.comunidade_id,
                         'titulo', s.titulo, 'texto', s.texto, 'anonima', s.anonima, 'status', s.status,
                         'resposta', s.resposta, 'criadoEm', s.criado_em) order by s.criado_em)
                         from uj.sugestoes s where s.autor_conta_id = eu), '[]'),
    'avisos', coalesce((select jsonb_agg(jsonb_build_object('comunidadeId', x.comunidade_id,
                         'titulo', x.titulo, 'texto', x.texto, 'estado', x.estado, 'criadoEm', x.criado_em)
                         order by x.criado_em) from uj.avisos x where x.criado_por = eu), '[]'),
    'notasInternas', coalesce((select jsonb_agg(jsonb_build_object('comunidadeId', n.comunidade_id,
                         'evento', e.titulo, 'texto', n.texto, 'criadoEm', n.criado_em) order by n.criado_em)
                         from uj.notas_internas n join uj.eventos e on e.id = n.evento_id
                        where n.autor_conta_id = eu), '[]'),
    'denuncias', coalesce((select jsonb_agg(jsonb_build_object('comunidadeId', d.comunidade_id,
                         'tipo', d.recurso_tipo, 'motivo', d.motivo, 'detalhe', d.detalhe,
                         'estado', d.estado, 'criadoEm', d.criado_em) order by d.criado_em)
                         from uj.denuncias d where d.denunciante_conta_id = eu), '[]'),
    'sessoes', coalesce((select jsonb_agg(jsonb_build_object('aparelho', s.aparelho,
                         'plataforma', s.plataforma, 'criadoEm', s.criado_em, 'ultimoUso', s.ultimo_uso_em,
                         'revogadaEm', s.revogada_em) order by s.criado_em)
                         from uj.sessoes s where s.conta_id = eu and s.substituida_em is null), '[]'),
    'aparelhosDeNotificacao', coalesce((select jsonb_agg(jsonb_build_object('plataforma', p.plataforma,
                         'criadoEm', p.criado_em)) from uj.aparelhos_push p where p.conta_id = eu), '[]'),
    'auditoria', coalesce((select jsonb_agg(jsonb_build_object('momento', x.momento,
                         'comunidadeId', x.comunidade_id, 'acao', x.acao, 'recursoTipo', x.recurso_tipo)
                         order by x.momento) from uj.auditoria x where x.conta_id = eu), '[]')
  ) into r;
  return r;
end
$$;
