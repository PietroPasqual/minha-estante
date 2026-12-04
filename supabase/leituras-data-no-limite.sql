-- ============================================================
--  A data de uma leitura não pode ser inventada
--
--  Idempotente. Roda no editor SQL do painel, ou pela instalação
--  (instalacao/ordem.txt).
--
--  ---------- o buraco ----------
--  A única regra de INSERT em `leituras` é "dono pode registrar
--  leituras": `auth.uid() = user_id`. Ninguém olhava o `created_at`, e
--  qualquer pessoa logada gravava leitura com a data que quisesse.
--  Achado em 04/12/2026, com prova em produção: uma conta criada em
--  14/08/2026 tinha leituras em 31/12/2099 e duas em 01/01/1900, numa
--  obra chamada "VULN - FALTA SANITIZAÇÃO DO BACK" — alguém testando,
--  e o teste passou.
--
--  ---------- por que importa para OUTRAS pessoas ----------
--  `leituras` só é legível pelo dono, mas duas funções definer somam as
--  leituras e mostram o resultado a terceiros:
--
--    ranking_semanal_dos_amigos   conta `created_at >= início da semana`,
--                                 SEM teto. Uma leitura em 2099 é "desta
--                                 semana" em toda semana, para sempre, no
--                                 ranking que cada amigo vê — e o `delta`
--                                 aceita até 999.999.
--    estatisticas_publicas        a "maior maratona" do perfil: um dia
--                                 inventado vira o recorde.
--
--  ---------- por que AJUSTAR a data, e não recusar nem ignorar ----------
--  O app manda `created_at` DE PROPÓSITO (statsService.js,
--  `registrarLeituraNoBanco`): a fila offline guarda o instante da
--  leitura e reenvia depois, para ela cair no dia em que aconteceu e não
--  no dia em que o aparelho reencontrou a rede. O app nativo faz o mesmo.
--  E a fila não tem prazo — uma leitura pode esperar semanas.
--
--  Então:
--    * ignorar e carimbar `now()` apagaria o histórico de quem leu sem
--      internet;
--    * RECUSAR mandaria a leitura para a quarentena da fila como erro
--      permanente (fila.js), por causa de um relógio de celular adiantado.
--
--  O gatilho só puxa a data para dentro do único intervalo possível:
--
--    depois de agora      vira agora. Ninguém leu no futuro; um relógio
--                         adiantado perde só a diferença.
--    antes da conta       vira a criação da conta. Ninguém leu no app
--                         antes de ter conta nele.
--
--  Dentro disso a data passa como veio, e a fila offline continua
--  funcionando igual.
--
--  `security definer` porque a criação da conta mora em `auth.users`, que
--  quem insere não lê. A função só devolve a própria linha ajustada — não
--  entrega nada a ninguém.
-- ============================================================

create or replace function public.leituras_data_no_limite()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  conta_criada timestamptz;
begin
  if new.created_at is null then
    new.created_at := now();
  end if;

  if new.created_at > now() then
    new.created_at := now();
  end if;

  select u.created_at into conta_criada from auth.users u where u.id = new.user_id;
  if conta_criada is not null and new.created_at < conta_criada then
    new.created_at := conta_criada;
  end if;

  return new;
end;
$$;

-- Ninguém chama isto direto; só o gatilho.
revoke all on function public.leituras_data_no_limite() from public, anon, authenticated;

drop trigger if exists leituras_data_no_limite on public.leituras;
create trigger leituras_data_no_limite
  before insert on public.leituras
  for each row execute function public.leituras_data_no_limite();

-- Só INSERT: `leituras` não tem política de UPDATE, então a data que
-- entra é a que fica.


-- ============================================================
--  As que JÁ entraram — rodar UMA vez, no editor do painel
--
--  Comentado de propósito: apaga linhas. Mesmo caminho do
--  `limpar-leituras-invalidas.sql` — a linha vai para
--  `leituras_invalidas_backup` antes de sair, e volta com o insert do
--  fim. Apagar, e não ajustar a data: não há data certa para recuperar
--  de uma leitura que nunca aconteceu. Ajustar 2099 para hoje poria 5
--  capítulos inventados nesta semana.
--
--  RODADO em 04/12/2026: 61 linhas, todas da mesma conta de teste e da
--  mesma obra — as 3 em 1900/2099 e 58 de antes de a conta existir (29
--  dias seguidos, 16/07 a 13/08, com 1.000 e 5 capítulos por dia; 29.170
--  ao todo). Guardadas no `leituras_invalidas_backup` com o `guardado_em`
--  daquela execução.
-- ============================================================
--
-- -- 1. olhar (não muda nada)
-- select l.id, l.created_at, l.delta
--   from public.leituras l join auth.users u on u.id = l.user_id
--  where l.created_at > now() or l.created_at < u.created_at;
--
-- -- 2. guardar e tirar, numa transação
-- begin;
-- insert into public.leituras_invalidas_backup
--   select l.*, now() from public.leituras l join auth.users u on u.id = l.user_id
--    where l.created_at > now() or l.created_at < u.created_at;
-- delete from public.leituras l using auth.users u
--  where u.id = l.user_id and (l.created_at > now() or l.created_at < u.created_at);
-- commit;
--
-- -- 3. desfazer, se precisar: as linhas guardadas no passo 2 são as
-- --    que têm o `guardado_em` daquela execução. Antes de devolver,
-- --    `drop trigger leituras_data_no_limite on public.leituras`, ou
-- --    o gatilho ajusta a data de novo — e depois recrie-o rodando
-- --    este arquivo.
-- -- insert into public.leituras (id, user_id, obra_id, delta, created_at)
-- --   select id, user_id, obra_id, delta, created_at
-- --     from public.leituras_invalidas_backup
-- --    where guardado_em = '<o instante do passo 2>';
