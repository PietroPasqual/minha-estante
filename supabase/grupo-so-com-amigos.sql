-- ============================================================
--  Grupo: só entra quem é amigo do dono — ou você mesmo
--
--  RODE ISTO. É conserto de furo, não melhoria.
--
--  ---------- o furo, reproduzido ----------
--  Num PostgreSQL 16 com as políticas EXATAS que estão em produção
--  (exportadas pelo politicas-atuais.sql), com dois usuários e RLS
--  ligada, o atacante:
--
--    1. cria um grupo           (política: `dono = auth.uid()` — qualquer um)
--    2. insere a VÍTIMA nele    (política: só confere que ELE é o dono
--                                do grupo; não pede consentimento nenhum
--                                de quem está sendo adicionado)
--    3. lê a estante inteira    (política "colegas de grupo veem obras")
--
--  E leu. Saída literal do teste:
--
--    Obra da vítima  ->  notes: SEGREDO-DA-VITIMA
--
--  O `notes` é a anotação PRIVADA (está escrito assim no
--  esquema-atual.sql). Basta ter o uuid da pessoa, que o
--  `buscar_por_nick` e o perfil público entregam.
--
--  ---------- por que o app não mostrava isso ----------
--  A tela de criar grupo (features/social/NovoGrupo.jsx) só oferece
--  AMIGOS como convidados. Então pelo app o furo não acontece — e é
--  justamente esse o ponto: a educação do cliente não é uma regra. Quem
--  chama a API direto não passa pela tela.
--
--  A política escrita abaixo é a que a tela já obedecia. Ela não muda
--  nada do que o app faz hoje; fecha o que só dava para fazer por fora.
--
--  ---------- e o que ela deixa passar de propósito ----------
--  O DONO entrando no próprio grupo (`user_id = auth.uid()` junto do
--  `dono = auth.uid()`): é o que o `criarGrupo` faz na primeira linha,
--  ao pôr o dono como membro.
--
--  Repare que o `user_id = auth.uid()` está dentro do `and`, e não ao
--  lado dele — era esse `or` solto o furo. Ou seja: um "entrar no
--  grupo" por convite, no futuro, NÃO passa por aqui; quem não é dono
--  não se insere. Ele vai precisar da própria política, com o
--  consentimento do dono escrito nela (um convite aceito), e é assim
--  que tem de ser.
-- ============================================================

drop policy if exists "dono adiciona membros" on public.grupo_membros;

create policy "dono adiciona amigos, ou voce entra"
  on public.grupo_membros
  for insert
  with check (
    -- quem insere precisa ser o dono do grupo, como antes
    exists (
      select 1 from public.grupos g
       where g.id = grupo_membros.grupo_id
         and g.dono = auth.uid()
    )
    and (
      -- ...e o adicionado é ele mesmo (o dono entrando no próprio grupo)
      grupo_membros.user_id = auth.uid()
      -- ...ou é amigo ACEITO dele. Amizade pendente não vale: aceitar o
      -- convite é o consentimento, e é ele que falta no furo acima.
      or exists (
        select 1 from public.amizades a
         where a.status = 'aceita'
           and (
             (a.de = auth.uid() and a.para = grupo_membros.user_id) or
             (a.para = auth.uid() and a.de = grupo_membros.user_id)
           )
      )
    )
  );


-- ------------------------------------------------------------
--  Relatório
-- ------------------------------------------------------------
--  Um `select` só, porque o editor do painel mostra o resultado do
--  último comando — foi assim que o conferir.sql já enganou uma leitura
--  neste projeto.
select
  case when exists (
         select 1 from pg_policies
          where schemaname = 'public' and tablename = 'grupo_membros'
            and policyname = 'dono adiciona amigos, ou voce entra')
       then '✅ política nova no lugar'
       else '❌ não aplicou' end                                as situacao,
  case when exists (
         select 1 from pg_policies
          where schemaname = 'public' and tablename = 'grupo_membros'
            and policyname = 'dono adiciona membros')
       then '❌ a política antiga AINDA EXISTE — o furo continua aberto'
       else '✅ a política antiga saiu' end                     as antiga,
  (select count(*) from public.grupo_membros)                  as membros_hoje,
  'quem já está em grupo continua onde está: isto só vale para INSERT novo' as observacao;
