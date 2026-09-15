-- ============================================================
--  APLICADO EM PRODUÇÃO em 15/09/2026. O dono rodou no painel e mediu
--  na mesma janela: `denunciante_id` e `alvo_dono_id` voltaram os dois
--  com `is_nullable = YES`.
--
--  O arquivo FICA, e o `ordem.txt` continua apontando para ele: o
--  `denuncias.sql` ainda cria a coluna como `not null`, então uma
--  instalação limpa precisa deste afrouxamento em seguida. O texto
--  abaixo descreve o estado de 03/09/2026, que é a história de por que
--  ele existe — e não o estado de hoje.
-- ============================================================

-- ============================================================
--  `denuncias.denunciante_id` passa a aceitar nulo
--
--  O PRIMEIRO passo da exclusão de conta, e não o último.
--
--  A seção 4.2 do `supabase/EXCLUSAO-DE-CONTA.md` decidiu, em
--  03/09/2026: a denúncia FICA e o `denunciante_id` vira nulo. O
--  registro de moderação sobrevive, a ligação com a pessoa não —
--  apagá-la esconderia por que algo foi tirado do ar, e quem apagou a
--  conta não deveria conseguir apagar junto o histórico do que denunciou.
--  É também o que a LGPD pede em espírito: o dado deixa de ser pessoal
--  sem que o fato desapareça.
--
--  Só que o `update ... set denunciante_id = null` NÃO RODA hoje:
--
--      alvo_dono_id      aceita nulo:  SIM
--      denunciante_id    aceita nulo:  NÃO   <-- é not null
--
--  Conferido no banco em 03/09/2026. Sem este arquivo, a
--  `apagar-conta` para no passo `denuncias_anonimizadas`, o Auth não é
--  apagado, e a pessoa fica com a conta inteira. Esse é o comportamento
--  certo para uma pendência — mas a pendência é esta linha.
--
--  ---------- por que é seguro ----------
--  `drop not null` é AFROUXAMENTO: tudo que era válido continua válido.
--  Nenhuma linha é lida, nenhuma é escrita, nenhum índice é
--  reconstruído — o Postgres só apaga o atributo `attnotnull` do
--  catálogo. Roda em milissegundos mesmo com a tabela cheia.
--
--  E é compatível com o frontend publicado (regra 9): quem lê
--  `denuncias` hoje já trata a lista inteira, e nenhuma linha existente
--  muda. O que passa a ser possível é gravar nulo ali — coisa que só a
--  função de exclusão faz.
--
--  ---------- o que ele NÃO faz ----------
--  Não anula nada. Anular é `update`, e quem faz isso é a
--  `apagar-conta`, para a conta certa, no momento certo. Um `update`
--  aqui seria anonimizar denúncia de gente que não pediu para sair.
-- ============================================================

alter table public.denuncias alter column denunciante_id drop not null;

notify pgrst, 'reload schema';

-- ---------- conferência ----------
-- As duas colunas têm de aceitar nulo. `is_nullable` vem do
-- information_schema, que é o mesmo lugar de onde a medição de 03/09
-- saiu.
select column_name,
       is_nullable
  from information_schema.columns
 where table_schema = 'public'
   and table_name = 'denuncias'
   and column_name in ('denunciante_id', 'alvo_dono_id')
 order by column_name;
