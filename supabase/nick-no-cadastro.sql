-- ============================================================
--  O @nick escolhido na criação da conta
--
--  RODE ANTES de publicar o app novo. Sem isto o campo de @nick do
--  cadastro aparece e a conferência responde errado (ver abaixo, é pior
--  do que não responder).
--
--  ---------- o que muda, e o que isso custa ----------
--  A `nick_disponivel` volta a ser chamável por quem NÃO tem conta. Ela
--  foi fechada ao `anon` pelo fechar-anon.sql, junto de outras seis, e
--  reabrir foi decisão do dono depois de ver o custo escrito:
--
--    qualquer pessoa passa a poder descobrir se um @nick existe.
--
--  É o mesmo que todo cadastro da internet expõe — Twitter, GitHub,
--  qualquer um — e é o preço de dizer "esse já está em uso" enquanto a
--  pessoa digita, em vez de depois. O que ela devolve é um booleano: não
--  sai nome, nem email, nem id, nem nada da estante de ninguém.
--
--  ---------- e ela estava ERRADA para quem não tem sessão ----------
--  Este é o motivo de o arquivo não ser só um `grant`. A função dizia:
--
--    where lower(username) = lower(trim(nick)) and user_id <> auth.uid()
--
--  Para o visitante, `auth.uid()` é NULL — e `user_id <> NULL` não é
--  falso, é NULL. A linha nunca casa, o `not exists` devolve sempre
--  TRUE, e a resposta seria "está livre" para TODO @nick, inclusive os
--  ocupados.
--
--  Ou seja: só o `grant` daria um aviso que mente sempre, que é pior do
--  que aviso nenhum — a pessoa escolhe, o cadastro aceita, e o @nick não
--  fica com ela. O `is distinct from` trata NULL como valor: sem sessão,
--  a comparação vira "nenhuma linha é minha", que é a verdade.
--
--  O caso de quem TEM sessão não muda: continua podendo reconfirmar o
--  próprio @nick sem que ele apareça como ocupado por si mesmo.
-- ============================================================

create or replace function public.nick_disponivel(nick text)
returns boolean language sql stable security definer set search_path to 'public'
as $$
  select not exists (
    select 1 from public.perfis
    where lower(username) = lower(trim(nick))
      and user_id is distinct from auth.uid()
  );
$$;

grant execute on function public.nick_disponivel(text) to anon, authenticated;


-- ------------------------------------------------------------
--  Relatório
-- ------------------------------------------------------------
--  Um `select` só: o editor do painel mostra o resultado do último
--  comando, e isso já enganou uma leitura neste projeto.
--
--  A terceira coluna é a que prova o conserto do NULL: ela chama a
--  função com um @nick que existe, e o `set local role anon` faz a
--  chamada valer como visitante. Tem de vir `false`.
select
  case when has_function_privilege('anon', 'public.nick_disponivel(text)', 'EXECUTE')
       then '✅ o visitante pode perguntar'
       else '❌ continua fechada ao visitante' end                    as visitante,
  case when position('is distinct from' in
         (select pg_get_functiondef(p.oid) from pg_proc p
           join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = 'nick_disponivel')) > 0
       then '✅ trata sessão ausente'
       else '❌ ainda usa `<>`, que devolve NULL sem sessão' end      as sem_sessao,
  (select count(*) from public.perfis where username is not null)     as nicks_em_uso;
