-- Agradecimentos ao lado dos pedidos de oração (D121), 11/12/2026.
--
-- O agradecimento mora na mesma tabela do pedido, de propósito: herda a cifra, quem pode ver, o
-- anonimato (a API nem lê a autoria), a denúncia, o bloqueio e a exclusão. Uma tabela nova
-- precisaria repetir cada uma dessas garantias, e uma esquecida seria um vazamento.

alter table uj.pedidos_oracao add column tipo text not null default 'pedido'
  check (tipo in ('pedido', 'agradecimento'));

-- "Respondido" é coisa de pedido: um agradecimento já nasce respondido.
alter table uj.pedidos_oracao add constraint agradecimento_sem_resposta
  check (tipo = 'pedido' or respondido_em is null);

-- Sem update: um pedido em que pessoas marcaram "Estou orando" não vira outra coisa depois.
grant select (tipo), insert (tipo) on uj.pedidos_oracao to uj_api;

-- O tipo de cada publicação da própria conta, para "Baixar os meus dados". Vale para todas as
-- comunidades da pessoa, como o resto do arquivo, e não diz nada sobre publicações alheias.
create function uj.tipos_dos_meus_pedidos() returns table (id uuid, tipo text)
  language sql stable security definer
  set search_path = pg_catalog, uj
  as $$
    select p.id, p.tipo from uj.pedidos_oracao p where p.autor_conta_id = uj.conta_atual()
  $$;
revoke execute on function uj.tipos_dos_meus_pedidos() from public;
grant execute on function uj.tipos_dos_meus_pedidos() to uj_api;
