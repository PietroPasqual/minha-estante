-- ============================================================
--  Denúncias de conteúdo do social
--
--  Cole no editor SQL do Supabase e rode. Pode rodar mais de uma vez.
--  No fim sai um relatório; nada aqui apaga nem altera dado existente.
--
--  ---------- o que este arquivo cria ----------
--  Uma tabela `denuncias`, duas funções (`denunciar` e
--  `cancelar_denuncia`) e a RLS das duas pontas.
--
--  ---------- por que TUDO passa por função ----------
--  A tabela não tem política de INSERT. Não é esquecimento: um insert
--  direto teria de confiar no `denunciante_id` que o navegador mandasse,
--  e a chave `anon` é pública por natureza — qualquer pessoa monta a
--  chamada à mão. Com a escrita só pela função, o autor é `auth.uid()`,
--  lido do token, e não existe caminho em que o cliente escolha quem
--  denunciou.
--
--  A função também é o único lugar onde dá para responder "este alvo
--  existe E você pode vê-lo?" antes de gravar. Sem isso, a tabela
--  viraria um oráculo: mandar ids ao acaso e ver quais são aceitos diz
--  quais existem.
--
--  ---------- o que o denunciado NÃO pode descobrir ----------
--  Não há política de SELECT que alcance o alvo. Quem lê uma denúncia é
--  só quem a fez (as próprias) e o editor SQL do painel, que roda como
--  dono. O denunciado não tem consulta que devolva a linha — nem para
--  contar quantas, nem para saber que existe.
--
--  ---------- moderação ----------
--  Não há painel administrativo nesta fase, de propósito. A leitura é
--  pelo editor SQL (consultas prontas no fim do arquivo), e o backend
--  já está pronto para um moderador com credencial própria: o status
--  vive na tabela e nenhuma política deixa usuário comum escrevê-lo.
-- ============================================================


-- ------------------------------------------------------------
-- 1) A tabela
-- ------------------------------------------------------------
-- `alvo_id` sem chave estrangeira porque o alvo é polimórfico: hoje
-- aponta para `perfis`, `obras`, `mensagens` ou `grupo_mensagens`, e uma
-- FK só serve a UMA tabela. Quem garante que o alvo existe é a função —
-- no momento do insert, que é quando importa.
--
-- `alvo_dono_id` e `alvo_titulo` são o contexto mínimo, copiado no
-- insert: se o conteúdo for apagado depois, a denúncia continua
-- analisável. Deliberadamente NÃO se copia o texto do alvo — ver o
-- comentário da função.
create table if not exists public.denuncias (
  id             uuid        not null default gen_random_uuid(),
  denunciante_id uuid        not null,
  tipo_alvo      text        not null,
  alvo_id        uuid        not null,
  alvo_dono_id   uuid,
  alvo_titulo    text,
  motivo         text        not null,
  detalhes       text,
  status         text        not null default 'pendente',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

alter table public.denuncias drop constraint if exists denuncias_pkey;
alter table public.denuncias add constraint denuncias_pkey primary key (id);

-- Os três domínios fechados. `publicacao` e `comentario` entram na lista
-- embora o Feed esteja DESLIGADO (ver o uiSlice do app): o banco aceitar
-- não custa nada e evita uma migração no dia em que ele voltar. O que
-- não existe é tela para eles — construir interface para conteúdo que
-- ninguém alcança seria código sem uso e sem teste de verdade.
alter table public.denuncias drop constraint if exists denuncias_tipo_alvo_check;
alter table public.denuncias add constraint denuncias_tipo_alvo_check check (
  tipo_alvo in ('perfil', 'obra', 'mensagem', 'mensagem_grupo', 'publicacao', 'comentario')
);

alter table public.denuncias drop constraint if exists denuncias_motivo_check;
alter table public.denuncias add constraint denuncias_motivo_check check (
  motivo in ('spam', 'assedio', 'ofensivo', 'sexual', 'ilegal', 'enganosa', 'direitos', 'outro')
);

alter table public.denuncias drop constraint if exists denuncias_status_check;
alter table public.denuncias add constraint denuncias_status_check check (
  status in ('pendente', 'em_analise', 'resolvida', 'rejeitada', 'cancelada')
);

-- Limite de tamanho no BANCO, e não só no cliente: o cliente já corta,
-- mas quem chama a função é o navegador, e sem teto do lado de cá o
-- campo livre vira depósito de texto arbitrário. Mesmo raciocínio do
-- `erros_tamanho_check`.
alter table public.denuncias drop constraint if exists denuncias_tamanho_check;
alter table public.denuncias add constraint denuncias_tamanho_check check (
  char_length(coalesce(detalhes, '')) <= 1000
  and char_length(coalesce(alvo_titulo, '')) <= 200
);

-- Uma PENDENTE por denunciante/tipo/alvo. Índice parcial e não UNIQUE
-- da tabela: depois de resolvida ou cancelada, a mesma pessoa pode
-- denunciar o mesmo alvo de novo — é conteúdo que voltou a incomodar, e
-- não duplicata.
create unique index if not exists denuncias_pendente_unica_idx
  on public.denuncias (denunciante_id, tipo_alvo, alvo_id)
  where status = 'pendente';

create index if not exists denuncias_fila_idx
  on public.denuncias (created_at desc) where status = 'pendente';
create index if not exists denuncias_alvo_idx
  on public.denuncias (tipo_alvo, alvo_id);
create index if not exists denuncias_minhas_idx
  on public.denuncias (denunciante_id, created_at desc);

alter table public.denuncias enable row level security;

-- ---------- a segunda tranca, além da política ----------
-- O Supabase concede os direitos de tabela a `anon` e `authenticated`
-- por `alter default privileges`, então uma tabela nova já nasce com
-- INSERT/UPDATE/DELETE concedidos aos dois papéis. Hoje a RLS segura
-- tudo isso (não existe política de escrita), mas as duas defesas são
-- independentes: no dia em que alguém criar uma política de UPDATE sem
-- pensar no `anon`, é este `revoke` que continua de pé.
--
-- E o `anon` perde até o SELECT: denúncia não é assunto de visitante.
revoke all    on public.denuncias from anon;
revoke insert, update, delete on public.denuncias from authenticated;
grant  select on public.denuncias to authenticated;


-- ------------------------------------------------------------
-- 2) Quem lê o quê
-- ------------------------------------------------------------
-- Só as próprias, e só as próprias. Sem esta política ninguém lê nada
-- pela API — o que já seria seguro, mas deixaria a pessoa sem saber que
-- a denúncia dela foi registrada.
drop policy if exists "cada um ve as proprias denuncias" on public.denuncias;
create policy "cada um ve as proprias denuncias" on public.denuncias
  for select using (auth.uid() = denunciante_id);

-- Nenhuma política de INSERT, UPDATE ou DELETE. Escrever é só pelas
-- duas funções abaixo, que rodam como dono. Uma política de UPDATE
-- "própria e pendente" pareceria equivalente ao cancelamento, mas
-- deixaria trocar `motivo` e `detalhes` junto — reescrevendo a denúncia
-- depois de enviada.
drop policy if exists "denunciante insere" on public.denuncias;
drop policy if exists "denunciante cancela" on public.denuncias;


-- ------------------------------------------------------------
-- 3) A função que denuncia
-- ------------------------------------------------------------
-- `security definer` para poder ler as tabelas de alvo e escrever numa
-- tabela sem política de insert; `set search_path = ''` obriga tudo aqui
-- dentro a ser qualificado. Numa função definer isso não é estilo: sem
-- ele, um schema plantado na frente do `public` faria `obras` resolver
-- para outra tabela — com os privilégios do dono da função.
--
-- ---------- a visibilidade é reimplementada, e é de propósito ----------
-- A função roda como DONO, então a RLS do chamador não vale aqui
-- dentro: `select ... from obras` enxerga tudo. Por isso cada tipo tem
-- a sua condição escrita à mão, espelhando a política daquela tabela.
--
-- Onde a regra daqui difere da política, ela é a MAIS estreita: exige
-- um laço concreto (amizade aceita, ou grupo em comum, ou ser parte da
-- conversa). Uma regra estreita demais deixa alguém sem conseguir
-- denunciar algo que vê; uma larga demais transforma a função num
-- oráculo de existência. As três telas que chamam isto — perfil do
-- amigo, estante do amigo e conversa — todas já exigem esse laço.
--
-- ---------- o que se copia do alvo ----------
-- Dono e um rótulo curto: o nome do perfil, o título da obra, o nome do
-- grupo. O TEXTO do alvo não é copiado, e a diferença importa mais no
-- chat: copiar a mensagem levaria conteúdo de conversa privada para uma
-- tabela que o dono da conversa não controla. Para analisar, o id basta
-- — a leitura é pelo editor SQL, que alcança a mensagem original.
create or replace function public.denunciar(
  p_tipo     text,
  p_alvo     uuid,
  p_motivo   text,
  p_detalhes text default null
)
returns uuid
language plpgsql
security definer
volatile
set search_path = ''
as $$
declare
  v_uid       uuid := auth.uid();
  v_dono      uuid;
  v_titulo    text;
  v_achou     boolean := false;
  v_recentes  integer;
  v_id        uuid;
begin
  if v_uid is null then
    raise exception 'sem_sessao' using errcode = '42501';
  end if;

  -- ---------- limite contra envio repetitivo ----------
  -- Dez por hora, contando TODAS as denúncias da pessoa e não só as de
  -- um alvo: quem está inundando a fila troca de alvo, não repete o
  -- mesmo (esse caso o índice único já barra). O teto mora aqui e não
  -- no cliente porque no cliente é sugestão — a chamada se monta à mão.
  select count(*) into v_recentes
    from public.denuncias d
   where d.denunciante_id = v_uid
     and d.created_at > now() - interval '1 hour';
  if v_recentes >= 10 then
    raise exception 'limite' using errcode = '42901';
  end if;

  -- ---------- existência e visibilidade, por tipo ----------
  if p_tipo = 'perfil' then
    select true,
           p.user_id,
           coalesce(nullif(p.display_name, ''), nullif(p.username, ''))
      into v_achou, v_dono, v_titulo
      from public.perfis p
     where p.user_id = p_alvo
       and (
         exists (
           select 1 from public.amizades a
            where (a.de = v_uid and a.para = p.user_id)
               or (a.para = v_uid and a.de = p.user_id)
         )
         or exists (
           select 1 from public.grupo_membros m1
             join public.grupo_membros m2 on m1.grupo_id = m2.grupo_id
            where m1.user_id = v_uid and m2.user_id = p.user_id
         )
       );

  elsif p_tipo = 'obra' then
    select true, o.user_id, o.name
      into v_achou, v_dono, v_titulo
      from public.obras o
     where o.id = p_alvo
       and (
         exists (
           select 1 from public.amizades a
            where a.status = 'aceita'
              and ((a.de = v_uid and a.para = o.user_id)
                or (a.para = v_uid and a.de = o.user_id))
         )
         or exists (
           select 1 from public.grupo_membros m1
             join public.grupo_membros m2 on m1.grupo_id = m2.grupo_id
            where m1.user_id = v_uid and m2.user_id = o.user_id
         )
       );

  elsif p_tipo = 'mensagem' then
    -- Sem título: a conversa é de duas pessoas e o rótulo seria o texto.
    select true, m.de, null
      into v_achou, v_dono, v_titulo
      from public.mensagens m
     where m.id = p_alvo
       and (m.de = v_uid or m.para = v_uid);

  elsif p_tipo = 'mensagem_grupo' then
    -- O rótulo é o nome do GRUPO, não a mensagem: diz ao moderador onde
    -- olhar sem trazer o conteúdo junto.
    select true, gm.de, g.nome
      into v_achou, v_dono, v_titulo
      from public.grupo_mensagens gm
      join public.grupos g on g.id = gm.grupo_id
     where gm.id = p_alvo
       and exists (
         select 1 from public.grupo_membros m
          where m.grupo_id = gm.grupo_id and m.user_id = v_uid
       );

  else
    -- `publicacao` e `comentario` passam pelo check da tabela mas não
    -- têm tela hoje. Recusar aqui é melhor que aceitar sem validar: uma
    -- denúncia gravada sem conferir alvo é uma linha em que não se pode
    -- confiar depois.
    raise exception 'tipo_invalido' using errcode = '22023';
  end if;

  if not coalesce(v_achou, false) then
    -- Mesma resposta para "não existe" e "existe mas você não vê". Se
    -- fossem mensagens diferentes, a função diria quais ids existem.
    raise exception 'alvo_inexistente' using errcode = '42501';
  end if;

  if v_dono = v_uid then
    raise exception 'proprio_conteudo' using errcode = '22023';
  end if;

  insert into public.denuncias
    (denunciante_id, tipo_alvo, alvo_id, alvo_dono_id, alvo_titulo, motivo, detalhes)
  values
    (v_uid, p_tipo, p_alvo, v_dono, left(v_titulo, 200), p_motivo,
     nullif(btrim(coalesce(p_detalhes, '')), ''))
  returning id into v_id;

  return v_id;
exception
  when unique_violation then
    -- O índice parcial. Vira mensagem própria porque o cliente precisa
    -- distinguir isto de erro de verdade: "você já denunciou" é aviso,
    -- não falha.
    raise exception 'duplicada' using errcode = '23505';
end $$;


-- ------------------------------------------------------------
-- 4) A função que cancela
-- ------------------------------------------------------------
-- Só a própria, e só enquanto pendente. Depois que a moderação mexeu,
-- cancelar apagaria o rastro do que já foi analisado.
create or replace function public.cancelar_denuncia(p_id uuid)
returns boolean
language plpgsql
security definer
volatile
set search_path = ''
as $$
declare v_uid uuid := auth.uid(); v_n integer;
begin
  if v_uid is null then
    raise exception 'sem_sessao' using errcode = '42501';
  end if;

  update public.denuncias
     set status = 'cancelada', updated_at = now()
   where id = p_id
     and denunciante_id = v_uid
     and status = 'pendente';

  get diagnostics v_n = row_count;
  return v_n > 0;
end $$;


-- ------------------------------------------------------------
-- 5) Quem pode chamar
-- ------------------------------------------------------------
-- `revoke ... from public` NÃO fecha o `anon`: o Supabase concede
-- EXECUTE direto ao papel, por `alter default privileges`. Foi um furo
-- real deste repositório, medido e corrigido no fechar-anon.sql — aqui
-- já nasce fechado. Denunciar exige sessão, e a função recusa
-- `auth.uid()` nulo de qualquer jeito; fechar o papel é a segunda
-- tranca, para o visitante nem alcançar a porta.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as assinatura
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('denunciar', 'cancelar_denuncia')
  loop
    execute format('revoke execute on function %s from anon',   f.assinatura);
    execute format('revoke execute on function %s from public', f.assinatura);
    execute format('grant  execute on function %s to authenticated', f.assinatura);
    raise notice 'fechada para anon: %', f.assinatura;
  end loop;
end $$;


-- ------------------------------------------------------------
-- 6) Relatório
-- ------------------------------------------------------------
-- Não muda nada; só mostra. As duas funções têm de aparecer com
-- `anon_pode = false` e `logado_pode = true`, e a tabela com RLS ligada
-- e UMA política (a de select).
-- O `::text` nas duas pernas não é enfeite: sem ele o `union` tenta
-- converter o rótulo da segunda para `regprocedure` e o comando morre
-- com "invalid name syntax" — o relatório inteiro sumia por causa da
-- linha da tabela. Visto acontecer aqui antes de o arquivo sair.
select (p.oid::regprocedure)::text                            as item,
       has_function_privilege('anon', p.oid, 'EXECUTE')          as anon_pode,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as logado_pode
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('denunciar', 'cancelar_denuncia')
union all
select 'tabela denuncias (rls / politicas)'::text,
       c.relrowsecurity,
       (select count(*) = 1 from pg_policies where tablename = 'denuncias')
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relname = 'denuncias';


-- ============================================================
--  Moderar pelo editor SQL (nada disto o app faz)
--
--  A fila:
--    select id, created_at, tipo_alvo, alvo_id, alvo_titulo, motivo, detalhes
--      from denuncias where status = 'pendente' order by created_at;
--
--  Alvo mais denunciado (por gente diferente, que é o que importa):
--    select tipo_alvo, alvo_id, max(alvo_titulo) as titulo,
--           count(distinct denunciante_id) as pessoas
--      from denuncias where status = 'pendente'
--     group by 1, 2 order by pessoas desc;
--
--  Andar com uma:
--    update denuncias set status = 'em_analise', updated_at = now() where id = '...';
--    update denuncias set status = 'resolvida',  updated_at = now() where id = '...';
--    update denuncias set status = 'rejeitada',  updated_at = now() where id = '...';
-- ============================================================
