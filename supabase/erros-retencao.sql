-- ============================================================
--  A outra ponta da tabela de erros: quem apaga, e quem lê
--
--  Cole no editor SQL do Supabase e rode. É idempotente: rodar de novo
--  não duplica agendamento nem recria nada.
--
--  ---------- o que o `erros.sql` já resolveu, e vale não estragar ----------
--  A coleta está bem feita e não se mexe aqui: o `observadorService` tem
--  limite de 20 por sessão, dedupe por assinatura e trava anti-laço; o
--  `scrub.js` limpa o `?share=` antes do insert; cada COLUNA tem limite
--  de tamanho no banco, e não só no cliente; e a tabela não tem política
--  de SELECT, então ninguém a lê pela API — nem o dono. Isso é
--  deliberado e está justificado lá.
--
--  ---------- o defeito é a outra ponta ----------
--  A faxina dos 90 dias está escrita como COMENTÁRIO no `erros.sql`:
--
--      delete from erros where created_at < now() - interval '90 days';
--
--  Um comando que alguém precisa lembrar de rodar é um comando que não
--  roda. E até 03/09 essa era a única forma possível — não havia
--  agendador. Agora há: o `pg_cron` foi instalado e está ativo desde
--  então (`em-alta-de-hora-em-hora`, ver o item 12 do PENDENTE.md), e a
--  retenção custa as duas linhas da seção 1.
-- ============================================================


-- ------------------------------------------------------------
-- 0) MEÇA ANTES DE DECIDIR O RESTO
-- ------------------------------------------------------------
-- Rode isto primeiro e olhe o resultado. Ele decide se a seção 2 vale
-- alguma coisa ou é cerimônia: um resumo de quatro linhas é um painel
-- para observar o vazio, e é pior que não ter.
--
-- Esta pergunta NÃO pôde ser respondida por quem escreveu o arquivo:
-- a tabela não tem política de SELECT, então ela só se lê aqui, no
-- editor do painel, que roda como dono. Nenhum número abaixo foi
-- estimado.
select
  count(*)                                        as linhas,
  count(distinct mensagem)                        as erros_distintos,
  min(created_at)                                 as mais_antigo,
  max(created_at)                                 as mais_recente,
  count(*) filter (where created_at < now() - interval '90 days') as fora_da_retencao
from public.erros;


-- ------------------------------------------------------------
-- 1) A faxina, agendada
-- ------------------------------------------------------------
-- Esta seção não depende da medição acima: apagar o que passou de 90
-- dias vale com quatro linhas e com quatro milhões, e é a única metade
-- do item que é claramente trabalho e não decisão.
--
-- 4h23 UTC, e não meia-noite: o minuto 0 e a hora 0 são onde todo
-- agendamento do mundo se acumula, e não há motivo para disputar com
-- eles. Mesmo argumento do minuto 7 do `em-alta.sql`.
--
-- `security definer` não entra aqui: o `pg_cron` roda o comando como o
-- dono do banco, que já atravessa a RLS.
--
-- O `do $$` existe porque este arquivo precisa ser seguro numa
-- instalação limpa, onde o `pg_cron` pode não estar. Um `cron.schedule`
-- solto ali estouraria com "schema cron does not exist" e derrubaria o
-- arquivo inteiro — inclusive a seção 2, que não depende dele.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    -- `cron.schedule` com um `jobname` que já existe SUBSTITUI o
    -- agendamento; não cria um segundo. É o que torna este arquivo
    -- idempotente sem um `unschedule` antes, que falharia na primeira vez.
    perform cron.schedule(
      'erros-faxina-diaria',
      '23 4 * * *',
      $cmd$ delete from public.erros where created_at < now() - interval '90 days' $cmd$
    );
    raise notice 'erros-faxina-diaria agendada (23 4 * * *)';
  else
    raise notice 'pg_cron NÃO instalado: a faxina continua manual. Painel -> Database -> Extensions';
  end if;
end $$;

-- Para conferir depois:
--   select jobname, schedule, active from cron.job;
--   select status, return_message, start_time
--     from cron.job_run_details where jobname = 'erros-faxina-diaria'
--    order by start_time desc limit 5;
--
-- Para desagendar:
--   select cron.unschedule('erros-faxina-diaria');


-- ------------------------------------------------------------
-- 2) O resumo — uma VIEW, e não uma tabela nem um e-mail
-- ------------------------------------------------------------
-- A pergunta aberta era onde o resumo aterrissa. As três opções
-- levantadas eram: outra tabela que só o dono lê, um e-mail, ou nada
-- além da faxina. Há uma quarta, e ela é melhor que as três.
--
-- POR QUE NÃO OUTRA TABELA. Um resumo agendado que grava numa tabela
-- exige que alguém a abra para o resumo existir — e quem abre aquela
-- tabela poderia ter rodado o `group by` direto na `erros`, que é a
-- mesma quantidade de trabalho. Ela só acrescenta uma tabela para
-- manter, uma política para escrever e uma segunda retenção para
-- agendar. É a definição de painel para observar o vazio.
--
-- POR QUE NÃO E-MAIL. Não há por onde. Mandar e-mail daqui pede uma
-- Edge Function, um segredo no Vault e um provedor — três peças novas,
-- todas por publicar, para entregar uma contagem que ninguém mediu
-- ainda. E a única infraestrutura de aviso que este projeto tem é o
-- push, que está com ZERO inscritos (PENDENTE.md 3).
--
-- POR QUE UMA VIEW. Ela não roda, não agenda, não guarda e não pesa: é
-- a consulta que o `erros.sql` já trazia como comentário, com nome. O
-- ganho é pequeno e real — quem abre o editor do painel digita
-- `select * from erros_resumo` em vez de reescrever o `group by`, e
-- passa a ver junto o que o comentário não trazia: a primeira
-- ocorrência, quantas telas distintas e o contexto.
--
-- E ela é honesta sobre a periodicidade: o item pedia um resumo
-- PERIÓDICO, e periódico só faz sentido com para onde mandar. Sem
-- destino, "periódico" viraria uma linha gravada de hora em hora numa
-- tabela que ninguém abre. O que dá para entregar de verdade é o resumo
-- pronto na hora em que alguém perguntar.
--
-- ---------- e por que ela não abre nada ----------
-- Uma view em `public` é publicada pelo PostgREST como qualquer tabela,
-- e uma view NÃO tem RLS própria: ela mostra o que quem a executa pode
-- ver. Quem decide isso é o `security_invoker`.
--
-- Isso não é zelo teórico. O `revoke` da linha abaixo é a MESMA segunda
-- tranca do `denuncias.sql`, e pelo mesmo motivo escrito lá: o Supabase
-- concede os direitos de tabela a `anon` e `authenticated` por
-- `alter default privileges`, e "tabela" ali inclui VIEW — ou seja, esta
-- view nasce concedida aos dois papéis, sem ninguém ter pedido. O
-- `revoke` tira isso.
--
-- Mas quem segura de verdade é o `security_invoker`, e a diferença
-- importa: privilégio é uma tranca que outro comando reabre, RLS não.
-- Um `grant all on all tables in schema public to authenticated` desfaz
-- o `revoke` daqui, e mesmo assim a resposta continua sendo nada.
--
-- MEDIDO, num Postgres 16 montado do zero pelo `instalacao/instalar.sh`,
-- com 499 linhas na `erros` e o grant acima já aplicado:
--
--   com    security_invoker: authenticated lê   0 linhas
--   sem    security_invoker: authenticated lê 499 linhas
--   o dono, nos dois casos:                    499 linhas
--
-- Sem ele a view roda com os privilégios de QUEM A CRIOU — o dono — e
-- entrega a tabela inteira por uma porta lateral, que é exatamente o que
-- o `erros.sql` fechou ao não escrever política de SELECT. Com ele, a
-- RLS da `erros` continua valendo através da view, e a resposta é a
-- mesma que a da tabela crua: nada.
--
-- ---------- e num Postgres velho isto não degrada em silêncio ----------
-- `security_invoker` é do Postgres 15 para cima. Num anterior, ele não é
-- IGNORADO — o Postgres recusa opção de view que não conhece, e o
-- arquivo inteiro para, porque o `instalar.sh` roda com
-- `ON_ERROR_STOP=1`. Medido num 16, com uma opção inventada:
--
--   create view v with (nao_existe_essa_opcao = true) as select 1;
--   ERROR:  unrecognized parameter "nao_existe_essa_opcao"
--
-- (O mecanismo foi medido; um Postgres 14 de verdade não foi rodado.)
-- Não existe o caminho em que a view nasce com semântica de DONO sem
-- ninguém ver.
drop view if exists public.erros_resumo;
create view public.erros_resumo
  with (security_invoker = true)
as
select
  mensagem,
  count(*)                        as vezes,
  max(created_at)                 as ultima,
  min(created_at)                 as primeira,
  count(distinct url)             as telas,
  min(contexto)                   as contexto
from public.erros
group by mensagem
order by count(*) desc, max(created_at) desc;

-- Nenhum `grant`: quem lê é o editor do painel, que roda como dono.
-- Escrito aqui porque a AUSÊNCIA de grant é a decisão, e ausência não
-- aparece no diff de quem for reler isto depois. O `revoke` é o
-- cinto — quem segura de verdade é o `security_invoker` acima.
revoke all on public.erros_resumo from anon, authenticated;


-- ------------------------------------------------------------
-- 3) O que este arquivo NÃO faz, e a decisão que sobra para você
-- ------------------------------------------------------------
-- A ESCRITA CONTINUA SEM TETO DE LINHAS. A política é
-- `for insert with check (true)`, sem login — decisão certa, e o motivo
-- está no `erros.sql`: erro na estante pública acontece com quem não
-- tem conta, e é justamente o caso que ninguém reporta.
--
-- O limite de 20 por sessão é do CLIENTE (`observadorService.js:23`),
-- que é justamente quem um script ignora. Cada LINHA é limitada pelo
-- `erros_tamanho_check`; a CONTAGEM não é limitada por nada. Retenção
-- de 90 dias não fecha isso: dentro da janela, cabe quanto o atacante
-- quiser escrever.
--
-- O bloco abaixo fecharia, e ele NÃO foi aplicado de propósito.
--
--   1. Não há medição que o justifique. A regra desta casa é não
--      otimizar contra projeção, e "alguém pode floodar" é projeção
--      enquanto a seção 0 não disser quantas linhas há. Se forem quatro,
--      isto é uma trava contra um evento que nunca aconteceu.
--   2. Ele tem um custo assimétrico e ruim: um teto por hora silencia o
--      relator exatamente no momento em que ele mais serve — um defeito
--      novo em produção gera muitos erros ao mesmo tempo, e isso é
--      indistinguível de um flood pela contagem. A trava apagaria o
--      sinal junto com o ruído.
--   3. E ele custa um índice-scan por insert, num caminho que hoje é
--      um insert e nada mais.
--
-- Ou seja: é decisão sua, e depende do número da seção 0. Se ela
-- devolver algo como quatro linhas, NÃO rode isto.
--
-- Ele foi RODADO antes de ser deixado aqui, num Postgres 16 montado do
-- zero pelo `instalacao/instalar.sh`: com o gatilho ligado, um
-- `insert ... generate_series(1,600)` entrou 497 linhas e parou — a
-- tabela ficou com exatamente 500 na janela, e o insert reportou
-- `INSERT 0 497` sem erro. O descarte é silencioso mesmo, como o
-- comentário promete. Não é bloco não testado esperando alguém colar.
--
--   create or replace function public.erros_com_teto()
--   returns trigger language plpgsql as $$
--   begin
--     if (select count(*) from public.erros
--          where created_at > now() - interval '1 hour') >= 500 then
--       return null;  -- descarta em silêncio; o relator já falha calado
--     end if;
--     return new;
--   end $$;
--
--   create trigger erros_teto before insert on public.erros
--     for each row execute function public.erros_com_teto();
--
-- Se rodar, desfaz-se com:
--   drop trigger if exists erros_teto on public.erros;
--   drop function if exists public.erros_com_teto();
