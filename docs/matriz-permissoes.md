# Matriz de permissões

> Gerado de `packages/dominio/src/permissoes.ts` por `npm run gerar:matriz`. Não edite à mão:
> o teste `matriz-documento` reprova quando este arquivo diverge do código.

Hierarquia: Administrador (30) > Organizador (20) > Membro (10). "Criador" é o proprietário
da plataforma, um atributo global e não um papel de comunidade. Tudo que não está listado é negado.

"Líder do ministério do registro" (ADR 0010) não é papel: é quem lidera o ministério ativo do
encontro (ou o próprio ministério, ou o ligado às áreas da pessoa). Encontro sem ministério
("Geral") não tem líder.

| Recurso | Ação | Quem pode |
| --- | --- | --- |
| plataforma | criar_comunidade | Criador (sem 2FA) |
| plataforma | suspender_comunidade | Criador (2FA) |
| plataforma | arquivar_comunidade | Criador (2FA) |
| plataforma | excluir_comunidade | Criador (2FA) |
| plataforma | nomear_admin | Criador (2FA) |
| plataforma | intervir_em_vinculo | Criador (2FA) |
| plataforma | transferir_propriedade | Criador (2FA) |
| plataforma | ler_auditoria_da_plataforma | Criador (2FA) |
| plataforma | ler_saude_da_plataforma | Criador (2FA) |
| plataforma | ler_comunidades | Criador (sem 2FA) |
| plataforma | verificar_comunidade | Criador (sem 2FA) |
| plataforma | ler_denuncias_de_comunidade | Criador (sem 2FA) |
| plataforma | resolver_denuncia_de_comunidade | Criador (sem 2FA) |
| plataforma | ler_assinaturas | Criador (sem 2FA) |
| plataforma | alterar_assinatura | Criador (sem 2FA) |
| plataforma | simular_pagamento | Criador (sem 2FA) |
| plataforma | ler_pedidos_de_acesso | Criador (sem 2FA) |
| plataforma | decidir_pedido_de_acesso | Criador (sem 2FA) |
| comunidade | ler | Membro ou acima |
| comunidade | configurar | Administrador ou acima |
| comunidade | trocar_logo | Administrador ou acima |
| comunidade | ver_codigo | Administrador ou acima |
| comunidade | trocar_codigo | Administrador ou acima |
| comunidade | aceitar_termo_do_admin | Administrador ou acima |
| comunidade | excluir | Administrador ou acima |
| comunidade | desfazer_exclusao | Administrador ou acima |
| pedido_entrada | ler | Organizador ou acima |
| pedido_entrada | decidir | Organizador ou acima |
| vinculo | listar | Membro ou acima |
| vinculo | ver_contato | Organizador ou acima |
| vinculo | alterar_papel | Administrador ou acima |
| vinculo | desativar | Administrador ou acima |
| vinculo | remover | Administrador ou acima |
| vinculo | designar_equipe_oracao | Administrador ou acima |
| vinculo | sair | Membro ou acima, só o próprio |
| convite | listar | Administrador ou acima |
| convite | criar | Administrador ou acima |
| convite | revogar | Administrador ou acima |
| evento | ler | Membro ou acima |
| evento | criar | Organizador ou acima; líder do ministério do registro |
| evento | editar | Organizador ou acima; líder do ministério do registro |
| evento | publicar | Organizador ou acima; líder do ministério do registro |
| evento | cancelar_ou_adiar | Organizador ou acima; líder do ministério do registro |
| evento | excluir | Organizador ou acima; líder do ministério do registro |
| evento | limpar_proximos | Organizador ou acima |
| evento | ler_pacote_offline | Membro ou acima |
| modelo | ler | Organizador ou acima; líder do ministério do registro |
| modelo | gerenciar | Organizador ou acima |
| etapa | ler | Membro ou acima |
| etapa | gerenciar | Organizador ou acima; líder do ministério do registro |
| escala | ler | Membro ou acima |
| escala | atribuir | Organizador ou acima; líder do ministério do registro |
| escala | confirmar | Membro ou acima, só o próprio |
| escala | pedir_substituicao | Membro ou acima, só o próprio |
| escala | assumir_substituicao | Membro ou acima |
| disponibilidade | ler | Organizador ou acima; Membro ou acima, só o próprio |
| disponibilidade | informar | Membro ou acima, só o próprio |
| interesse | ler | Organizador ou acima; Membro ou acima, só o próprio; líder do ministério do registro |
| interesse | informar | Membro ou acima, só o próprio |
| interesse | acompanhar_pessoas | Organizador ou acima; líder do ministério do registro |
| ministerio | ler | Membro ou acima |
| ministerio | gerenciar | Organizador ou acima |
| ministerio | nomear_lider | Organizador ou acima |
| ministerio | gerenciar_membros | Organizador ou acima; líder do ministério do registro |
| ministerio | convidar | Organizador ou acima; líder do ministério do registro |
| ministerio | sair | Membro ou acima, só o próprio |
| tarefa | ler | Membro ou acima |
| tarefa | gerenciar | Organizador ou acima; líder do ministério do registro |
| tarefa | concluir | Organizador ou acima; Membro ou acima, só o próprio; líder do ministério do registro |
| material | ler | Membro ou acima |
| material | gerenciar | Organizador ou acima; líder do ministério do registro |
| checklist | ler | Membro ou acima |
| checklist | gerenciar | Organizador ou acima; líder do ministério do registro |
| checklist | marcar | Organizador ou acima; Membro ou acima, só o próprio; líder do ministério do registro |
| nota_interna | ler | Organizador ou acima; líder do ministério do registro |
| nota_interna | gerenciar | Organizador ou acima; líder do ministério do registro |
| anexo | ler | Membro ou acima |
| anexo | gerenciar | Organizador ou acima; líder do ministério do registro |
| inscricao | ler_lista | Organizador ou acima; líder do ministério do registro |
| inscricao | inscrever_se | Membro ou acima, só o próprio |
| inscricao | ler_proprias | Membro ou acima, só o próprio |
| inscricao | cancelar | Organizador ou acima; Membro ou acima, só o próprio |
| inscricao | gerenciar | Organizador ou acima |
| presenca | ler | Organizador ou acima; líder do ministério do registro |
| presenca | registrar | Organizador ou acima; líder do ministério do registro |
| ao_vivo | acompanhar | Membro ou acima |
| ao_vivo | conduzir | Organizador ou acima; líder do ministério do registro |
| sugestao | criar | Membro ou acima |
| sugestao | ler | Organizador ou acima; Membro ou acima, só o próprio |
| sugestao | moderar | Organizador ou acima |
| pedido_oracao | criar | Membro ou acima |
| pedido_oracao | editar | Membro ou acima, só o próprio |
| pedido_oracao | excluir | Membro ou acima, só o próprio |
| pedido_oracao | mudar_visibilidade | Membro ou acima, só o próprio |
| pedido_oracao | marcar_respondido | Membro ou acima, só o próprio |
| pedido_oracao | orar | Membro ou acima |
| conteudo | ler | Membro ou acima |
| conteudo | cadastrar | Organizador ou acima; líder do ministério do registro |
| conteudo | gerenciar | Organizador ou acima |
| aviso | ler | Membro ou acima |
| aviso | publicar | Organizador ou acima |
| relatorio | ler | Organizador ou acima |
| aniversario | ver | Membro ou acima |
| frequencia | ver | Organizador ou acima; Membro ou acima, só o próprio; líder do ministério do registro |
| resumo | ver | Organizador ou acima |
| assinatura | ver | Administrador ou acima |
| exportacao | sem_contatos | Organizador ou acima |
| exportacao | com_contatos | Administrador ou acima |
| exportacao | baixar | Organizador ou acima, só o próprio |
| auditoria | ler | Administrador ou acima |
| denuncia | criar | Membro ou acima |
| denuncia | ler | Administrador ou acima |
| denuncia | resolver | Administrador ou acima |
| bloqueio | criar | Membro ou acima |
| bloqueio | ler_proprios | Membro ou acima, só o próprio |
| bloqueio | desfazer | Membro ou acima, só o próprio |
| notificacao | configurar_proprias | Membro ou acima |
| sincronizacao | ler_mudancas | Membro ou acima |
| sincronizacao | enviar_operacoes | Membro ou acima |

## Pedidos de oração

| Visibilidade | Quem lê |
| --- | --- |
| somente_eu | Só você. |
| equipe_oracao | Você e as pessoas designadas para a equipe de oração desta comunidade. Administradores não veem, a menos que estejam na equipe. |
| comunidade | Você e todos os membros ativos desta comunidade. |

Administradores e o Criador não recebem acesso automático a pedidos de outras pessoas.
