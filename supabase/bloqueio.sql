-- ============================================================
--  Bloqueio entre pessoas
--
--  Cole no editor SQL do Supabase e rode. Pode rodar mais de uma vez.
--  No fim sai um relatório. Este arquivo NÃO apaga dado de ninguém: o
--  único momento em que linhas somem é dentro da função `bloquear()`,
--  quando uma pessoa pede.
--
--  ---------- o que ele cria ----------
--  Uma tabela `bloqueios`, três funções (`ha_bloqueio`, `bloquear`,
--  `desbloquear`) e a costura em 18 pontos que já existiam: 4 funções
--  reescritas e 10 políticas.
--
--  ---------- o buraco que ele fecha ----------
--  Até as sugestões de perfil, para alguém aparecer na sua tela era
--  preciso que você o tivesse procurado pelo @nick. O
--  `sugestoes-de-perfil.sql` mudou isso, e a denúncia
--  (`DenunciarModal`) resolve o depois — não o durante. Denunciar não
--  tira a pessoa da sua frente.
--
--  ============================================================
--  AS TRÊS DECISÕES, e por que cada uma
--  ============================================================
--
--  ---------- de onde elas vêm ----------
--  São decisões de PRODUTO, propostas com o motivo de cada uma e
--  APROVADAS pelo dono do projeto em 09/09/2026, antes de qualquer
--  migração existir. Não são padrões que alguém adotou por não ter a
--  quem perguntar.
--
--  Isso está escrito porque muda o peso de mexer nelas: quem discordar
--  de uma linha aqui está discordando de uma escolha tomada por uma
--  pessoa, com o argumento do lado — e o argumento continua logo
--  abaixo, para poder ser rebatido em vez de adivinhado.
--
--
--  ---------- 1. o bloqueio é SIMÉTRICO ----------
--  Quem bloqueia deixa de ver, e quem foi bloqueado também. As duas
--  respostas eram defensáveis, e o que decide neste app é o REPOST.
--
--  Num bloqueio assimétrico, o bloqueado continua vendo os posts de
--  quem o bloqueou — e continua podendo repostá-los. O repost copia a
--  atividade para o feed de terceiros. Ou seja: a pessoa que bloqueou
--  perderia de vista exatamente quem está reinjetando o conteúdo dela
--  em telas alheias. Um bloqueio assimétrico só se sustenta num app sem
--  repost; este tem.
--
--  O custo, e é real: quem bloqueia perde a capacidade de conferir o
--  que o outro anda fazendo, e para algumas pessoas essa conferência é
--  o que dá segurança. O caminho para isso é "silenciar", que é outro
--  recurso e não está aqui.
--
--  A simetria vira uma linha de código, e não um `or` repetido em 14
--  lugares: a `ha_bloqueio(a, b)` olha os dois sentidos por dentro.
--  Trocar de ideia depois é editar uma função.
--
--  ---------- 2. filtra na leitura, NUNCA apaga ----------
--  Comentário, curtida e repost do bloqueado somem para os dois lados e
--  CONTINUAM para terceiros.
--
--  A alternativa — apagar — foi descartada porque reescreve a conversa
--  de gente que não bloqueou ninguém. Um post com oito comentários, um
--  deles seu, não é mais o mesmo post com sete; e quem já leu os oito
--  volta e encontra um buraco que não sabe explicar. O bloqueio é entre
--  duas pessoas, e o efeito dele deve caber nas duas.
--
--  A consequência que vale saber: as CONTAGENS passam a depender de
--  quem pergunta. Um post com 8 curtidas mostra 7 para quem bloqueou um
--  dos que curtiram. Isso é o certo — a contagem descreve o que a
--  pessoa pode ver —, e é o tipo de coisa que assusta quem for depurar
--  sem saber. Está escrito aqui por isso.
--
--  ---------- 3. o que acontece com relação que já existe ----------
--
--    amizade   DESFEITA nos dois sentidos, dentro da `bloquear()`.
--              Desbloquear NÃO devolve: a amizade era uma linha, e a
--              linha foi embora. Reconvidar é dois toques, e uma
--              amizade que volta sozinha depois de um bloqueio é
--              exatamente a surpresa que ninguém quer.
--
--    seguir    APAGADO nos dois sentidos. É o que fecha o único
--              caminho unilateral do app: hoje o seguido não pode
--              apagar a linha, e o próprio seguidores.sql escreveu por
--              quê — "tirar alguém de seguidor é bloqueio, e bloqueio
--              não existe neste app ainda". Existe agora.
--
--    grupo     NINGUÉM É EXPULSO. Corta a visão e deixa a
--              participação. Esta é a decisão menos óbvia do arquivo,
--              então: um grupo é de terceiro. Se bloquear expulsasse,
--              qualquer pessoa poderia tirar outra de um grupo alheio
--              sem o dono opinar — bloqueio viraria arma. E se não
--              cortasse nada, o bloqueio não protegeria, porque colega
--              de grupo LÊ A ESTANTE INTEIRA pela `pode_ver_estante`.
--              A saída é cortar a visão pelos dois lados e deixar o
--              dono do grupo decidir o resto. Os dois continuam na
--              lista de membros e não veem as mensagens um do outro.
--
--    conversa  O HISTÓRICO FICA, e não aceita mensagem nova.
--              Apagar destruiria a metade que é do outro. E "aceitar e
--              esconder" — gravar a mensagem que o bloqueado manda e
--              nunca entregá-la — foi descartado por ser mentira no
--              banco: este app não tem indicador de entrega para
--              fingir, então a recusa é honesta e a tela diz o que
--              houve.
--
--  ---------- o que o bloqueio NÃO alcança, e é honesto dizer ----------
--
--    1. O LINK PÚBLICO (`?share=`) e a lista por link. Quem abre um
--       link não tem conta, então não há quem bloquear. Um bloqueio que
--       prometesse cobrir o link estaria mentindo. Quem quer fechar o
--       link desliga o link.
--
--    2. O `nick_disponivel`. Ele responde "ocupado" para qualquer nick
--       que exista, inclusive o de quem bloqueou você — é a função que
--       o cadastro usa, e ela precisa dizer a verdade sobre o que está
--       livre. Então "some da busca" quer dizer "some da busca", e não
--       "deixa de existir". Fingir o contrário seria proteção de
--       fachada, que é pior que nenhuma porque quem confia nela para de
--       tomar cuidado.
--
--    3. Conta nova. Bloqueio é por `user_id`. Ninguém resolve isso com
--       SQL, e nenhum app do mundo resolve.
--
--  ---------- por que TUDO isto num arquivo só ----------
--  Porque meio bloqueio é pior que nenhum. A pessoa que aperta o botão
--  acredita que sumiu; se um dos 14 pontos ficar para depois, ela
--  continua visível por ali e não tem como saber. Ou entra inteiro, ou
--  não entra.
-- ============================================================


-- ------------------------------------------------------------
-- 1) A tabela
-- ------------------------------------------------------------
-- A chave primária é o par, e é ela que faz "bloquear duas vezes" ser
-- inofensivo — mesmo desenho do `seguidores`.
--
-- Sem `updated_at` e sem trigger: a linha é (quem, quem, quando) e não
-- há o que editar. Não existe política de UPDATE mais abaixo pelo mesmo
-- motivo.
--
-- O `on delete cascade` nas duas pontas: quando uma conta é apagada,
-- os bloqueios dela vão junto nos dois sentidos. Sem isso, apagar a
-- conta deixaria linhas apontando para um usuário que não existe, e a
-- `ha_bloqueio` continuaria respondendo `true` para um fantasma.
create table if not exists public.bloqueios (
  bloqueador uuid        not null references auth.users (id) on delete cascade,
  bloqueado  uuid        not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (bloqueador, bloqueado),
  constraint bloqueios_nao_a_si_mesmo check (bloqueador <> bloqueado)
);

-- A primária (bloqueador, bloqueado) já atende "quem eu bloqueei". O
-- outro sentido — "quem me bloqueou" — é metade de TODA chamada da
-- `ha_bloqueio`, que por sua vez roda dentro de política de RLS. Sem
-- este índice, cada verificação varre a tabela.
create index if not exists bloqueios_bloqueado_idx
  on public.bloqueios (bloqueado);

alter table public.bloqueios enable row level security;


-- ------------------------------------------------------------
-- 2) Quem lê, e quem escreve
-- ------------------------------------------------------------
-- ---------- o bloqueado NÃO pode ler a linha ----------
-- Só o `bloqueador` enxerga as próprias. Não é detalhe: se o bloqueado
-- pudesse consultar a tabela, o bloqueio viraria uma notificação — e
-- "fulano te bloqueou" é a informação que mais provoca a retaliação que
-- o bloqueio existe para evitar.
--
-- Isso obriga toda verificação simétrica a passar pela `ha_bloqueio`,
-- que roda como dono e não enxerga esta política. É de propósito: a
-- regra é aplicada em todo lugar.
--
-- ⚠️ Mas esta política SOZINHA não entrega o que a frase acima parece
-- prometer, e a primeira versão do arquivo não dizia isso. A
-- `ha_bloqueio` precisa ser executável por `authenticated` (senão as 14
-- políticas caem), e o PostgREST publica como RPC tudo que tem EXECUTE
-- — então a pergunta que esta política recusa continuava sendo
-- respondida pela função, ao lado. O conserto está no bloco de aviso da
-- seção 3, com a medição; leia-o antes de mexer em qualquer uma das
-- duas.
revoke all on public.bloqueios from anon;
revoke insert, update, delete on public.bloqueios from authenticated;
grant  select, delete on public.bloqueios to authenticated;

drop policy if exists "cada um ve os proprios bloqueios" on public.bloqueios;
create policy "cada um ve os proprios bloqueios" on public.bloqueios for select
  using ((select auth.uid()) = bloqueador);

-- Desbloquear é apagar a própria linha, e pode ser política: apagar um
-- bloqueio seu não mexe em dado de mais ninguém, e não tem efeito
-- colateral para desfazer. O oposto não vale — ver a `bloquear()`.
drop policy if exists "cada um desfaz o proprio bloqueio" on public.bloqueios;
create policy "cada um desfaz o proprio bloqueio" on public.bloqueios for delete
  using ((select auth.uid()) = bloqueador);

-- Nenhuma política de INSERT. Bloquear tem efeito colateral — desfaz
-- amizade e seguir, nos dois sentidos — e três passos separados no
-- cliente não são uma transação: um `insert` que dá certo seguido de um
-- `delete` que falha deixa a pessoa bloqueada e ainda amiga. Escrever é
-- só pela função abaixo, que roda os quatro comandos numa vez só.
drop policy if exists "cada um bloqueia por si" on public.bloqueios;


-- ------------------------------------------------------------
-- 3) A pergunta, feita uma vez só
-- ------------------------------------------------------------
-- Esta função é o arquivo inteiro. Tudo o que vem depois dela é uma
-- chamada.
--
-- ---------- por que ela olha os DOIS sentidos ----------
-- É aqui que a simetria mora. Se ela olhasse um sentido só, a decisão 1
-- estaria espalhada por 14 `or` — e mudar de ideia significaria achar
-- os 14. Assim, "simétrico" é uma linha, e assimétrico seria apagar
-- outra.
--
-- ---------- security definer, e por quê ----------
-- Sem ele, a política de SELECT de `bloqueios` valeria aqui dentro e a
-- função só enxergaria as linhas de quem CHAMA — respondendo `false`
-- justamente no caso que importa, o de quem foi bloqueado. A função
-- ficaria correta para um lado e cega para o outro.
--
-- Não há recursão a temer: ela lê `bloqueios`, e nenhuma política de
-- `bloqueios` a chama. O `repost-fix-recursao.sql` conta o que acontece
-- quando esse cuidado falta.
--
-- `stable` e `set search_path = ''` pelas razões de sempre: uma
-- avaliação por consulta em vez de uma por linha, e nomes qualificados
-- obrigatórios numa função que roda com os privilégios do dono.
--
-- ============================================================
--  ⚠️ A LINHA DO `auth.uid()`, e o furo que ela fecha
-- ============================================================
-- A primeira versão desta função não tinha a terceira linha do `select`.
-- Sem ela, o arquivo se contradizia: a seção 2 esconde a linha do
-- bloqueado com uma política, e esta função — que existe justamente
-- para ATRAVESSAR aquela política, e que precisa ser executável por
-- `authenticated` — respondia a pergunta em texto puro, sobre QUALQUER
-- par de pessoas.
--
-- Medido, num banco com A tendo bloqueado B:
--
--     -- entrando como B, o bloqueado:
--     select count(*) from public.bloqueios;              -->  0
--     select public.ha_bloqueio('<B>', '<A>');            -->  t
--
-- E o PostgREST publica toda função com EXECUTE como RPC, então isso é
-- um `POST /rest/v1/rpc/ha_bloqueio {"a":"…","b":"…"}` com a chave
-- `anon`, que está no bundle. Qualquer pessoa logada podia varrer o
-- GRAFO INTEIRO de quem bloqueou quem — inclusive entre terceiros, que
-- é informação que ninguém consegue inferir olhando a própria tela.
--
-- ---------- por que a correção não é tirar o GRANT ----------
-- Foi a primeira tentativa, e ela quebra tudo: uma expressão de política
-- de RLS é avaliada com os privilégios de QUEM CONSULTA, então revogar o
-- EXECUTE derruba as 14 políticas com "permission denied for function
-- ha_bloqueio". Toda função usada dentro de política é, obrigatoriamente,
-- chamável por RPC. Não dá para esconder o endpoint; dá para estreitar
-- a pergunta.
--
-- Daí a linha: a função só responde sobre um par de que QUEM PERGUNTA
-- faz parte. Todas as 14 políticas passam `auth.uid()` de um dos lados,
-- então nenhuma muda de comportamento. E `ha_bloqueio('<C>','<D>')`
-- entre dois estranhos passa a ser sempre `false`.
--
-- ---------- o que ela NÃO fecha, e é honesto dizer ----------
-- O bloqueado ainda descobre o PRÓPRIO bloqueio: `ha_bloqueio(eu, A)`
-- continua devolvendo `true`, e tem de continuar — é essa resposta que
-- faz a simetria valer para o lado dele.
--
-- E isso não é reparável, nem aqui nem em app nenhum: depois de um
-- bloqueio o perfil some, o @nick não acha e os posts desaparecem. A
-- ausência já conta a história. O que dava para fechar — e é o que esta
-- linha fecha — é a diferença entre "eu consigo inferir o meu" e "eu
-- consulto o de todo mundo". Está registrado no PENDENTE.md 12.5.
create or replace function public.ha_bloqueio(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select a is not null
     and b is not null
     -- Só sobre um par de que quem pergunta faz parte. Ver o bloco
     -- acima: sem esta linha a função vira um oráculo do grafo de
     -- bloqueios, e as 14 políticas continuam funcionando igual porque
     -- todas passam `auth.uid()` de um dos lados.
     and (a = auth.uid() or b = auth.uid())
     and exists (
       select 1 from public.bloqueios x
        where (x.bloqueador = a and x.bloqueado = b)
           or (x.bloqueador = b and x.bloqueado = a)
     )
$$;

-- O `anon` não pergunta isto. Ele não tem `auth.uid()`, então a
-- resposta seria sempre `false` — mas uma função que aceita dois uuid e
-- diz se duas pessoas se bloquearam não é assunto de visitante.
revoke all on function public.ha_bloqueio(uuid, uuid) from anon, public;
grant execute on function public.ha_bloqueio(uuid, uuid) to authenticated;


-- ------------------------------------------------------------
-- 4) Bloquear, numa transação
-- ------------------------------------------------------------
-- Quatro comandos que precisam acontecer juntos: grava o bloqueio,
-- desfaz a amizade nos dois sentidos e apaga o seguir nos dois
-- sentidos. Uma função é uma transação; três chamadas do cliente não
-- são.
--
-- ---------- o que ela NÃO faz ----------
-- Não mexe em `grupo_membros` (decisão 3: ninguém é expulso), não
-- apaga mensagem, comentário, curtida nem repost (decisão 2: filtra na
-- leitura). O `delete` desta função é o único do arquivo, e é curto de
-- propósito.
--
-- ---------- por que devolve void ----------
-- Não há resultado interessante. "Já estava bloqueado" não é erro — o
-- `on conflict do nothing` faz o segundo toque ser inofensivo, igual ao
-- que a `seguir()` do socialService já trata no 23505.
create or replace function public.bloquear(p_alvo uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  eu uuid := auth.uid();
begin
  if eu is null then
    raise exception 'precisa estar logado para bloquear';
  end if;
  if p_alvo is null or p_alvo = eu then
    raise exception 'nao da para bloquear a si mesmo';
  end if;
  -- Existir de verdade: sem isto, mandar uuid ao acaso e ver qual é
  -- aceito diz quais contas existem. Mesma armadilha que o
  -- `denunciar()` descreve — a tabela viraria um oráculo.
  if not exists (select 1 from public.perfis p where p.user_id = p_alvo) then
    raise exception 'pessoa nao encontrada';
  end if;

  insert into public.bloqueios (bloqueador, bloqueado)
  values (eu, p_alvo)
  on conflict do nothing;

  -- Amizade: os dois sentidos, qualquer status. Um convite PARADO
  -- também some — senão bloquear alguém deixaria o convite dele
  -- pendurado na sua tela de convites, que é justamente a tela onde
  -- você não quer vê-lo.
  delete from public.amizades a
   where (a.de = eu and a.para = p_alvo)
      or (a.de = p_alvo and a.para = eu);

  -- Seguir: os dois sentidos.
  delete from public.seguidores s
   where (s.seguidor = eu and s.seguido = p_alvo)
      or (s.seguidor = p_alvo and s.seguido = eu);
end;
$$;

revoke all on function public.bloquear(uuid) from anon, public;
grant execute on function public.bloquear(uuid) to authenticated;


-- ------------------------------------------------------------
-- 5) A costura, ponto a ponto
-- ------------------------------------------------------------
-- Daqui para baixo é sempre a mesma linha acrescentada a coisa que já
-- existia. Cada bloco diz qual caminho ele fecha.
--
-- ---------- por que as políticas de AMIZADE também levam a linha ----------
-- A `bloquear()` já apagou a amizade, então "amigos veem a atividade"
-- deixaria de valer sozinha — a regra se conserta pelo dado. Ainda
-- assim a verificação entra ali.
--
-- O motivo é que uma invariante que depende da ORDEM em que os dados
-- foram limpos quebra calada no dia em que aparecer um segundo caminho
-- para criar amizade (uma importação, um convite por link, um script de
-- manutenção). Com a linha escrita na política, a regra vale pelo que
-- ela diz, e não pelo que alguém lembrou de apagar antes. Custa uma
-- consulta de índice numa função `stable`.


-- ---------- 5.1 sugestão de perfil ----------
-- O quarto `not exists` que o sugestoes-de-perfil.sql deixou marcado.
-- É a única alteração daquele arquivo, e ela é literalmente o que o
-- comentário de lá prometia.
--
-- Ele fica dentro do `elegiveis`, junto das outras três exclusões, e
-- por isso corta ANTES do cruzamento de obras — o bloqueado não chega a
-- ser contado.
create or replace function public.sugestoes_de_perfil(limite int default 10)
returns table (
  user_id uuid,
  display_name text,
  avatar_url text,
  em_comum int,
  exemplos text[]
)
language sql
stable
security definer
set search_path = ''
as $$
  with eu as (
    select auth.uid() as id
  ),
  minhas as (
    select o.midia_id
      from public.obras o, eu
     where o.user_id = eu.id
       and o.midia_id is not null
     group by o.midia_id
     order by max(o.updated_at) desc
     limit 500
  ),
  elegiveis as (
    select p.user_id, p.display_name, p.avatar_url
      from public.perfis p, eu
     where eu.id is not null
       and p.user_id <> eu.id
       and p.visibilidade = 'publico'
       and p.estante_visivel = 'publico'
       and not exists (
         select 1 from public.amizades a
          where (a.de = eu.id and a.para = p.user_id)
             or (a.para = eu.id and a.de = p.user_id)
       )
       and not exists (
         select 1 from public.seguidores s
          where s.seguidor = eu.id and s.seguido = p.user_id
       )
       -- O BLOQUEIO, que estava marcado aqui. Os dois sentidos vêm de
       -- dentro da `ha_bloqueio`.
       and not public.ha_bloqueio(eu.id, p.user_id)
  ),
  cruzamento as (
    select e.user_id, o.midia_id
      from elegiveis e
      join public.obras o
        on o.user_id = e.user_id
       and o.midia_id is not null
      join minhas m on m.midia_id = o.midia_id
     limit 20000
  ),
  contagem as (
    select c.user_id,
           count(distinct c.midia_id)::int as em_comum,
           array_agg(distinct c.midia_id)  as ids
      from cruzamento c
     group by c.user_id
    having count(distinct c.midia_id) >= 3
  )
  select
    ct.user_id,
    e.display_name,
    e.avatar_url,
    ct.em_comum,
    (
      select array_agg(t.titulo order by t.titulo)
        from (
          select m.titulo
            from public.midias m
           where m.id = any (ct.ids)
           order by m.titulo
           limit 3
        ) t
    ) as exemplos
  from contagem ct
  join elegiveis e on e.user_id = ct.user_id
  order by ct.em_comum desc, e.display_name
  limit limite
$$;

revoke all on function public.sugestoes_de_perfil(int) from anon, public;
grant execute on function public.sugestoes_de_perfil(int) to authenticated;


-- ---------- 5.2 a estante ----------
-- `pode_ver_estante` é o gargalo de sete caminhos: a estante do amigo,
-- a estante pelo perfil, a leitura por colega de grupo, as curtidas de
-- obra e o que o `estante_do_perfil` devolve.
--
-- É AQUI que a decisão do grupo se cumpre: os dois continuam membros, e
-- nenhum lê a estante do outro. Sem esta linha, bloquear alguém do seu
-- grupo não faria nada — e era o furo mais largo dos 14, porque a
-- estante carrega `notes`, a anotação privada.
create or replace function public.pode_ver_estante(dono uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null
     and not public.ha_bloqueio(auth.uid(), dono)
     and (
       dono = auth.uid()
       or coalesce(
            (select p.estante_visivel from public.perfis p where p.user_id = dono),
            'amigos'
          ) = 'publico'
       or (
         coalesce(
           (select p.estante_visivel from public.perfis p where p.user_id = dono),
           'amigos'
         ) <> 'privado'
         and (
           exists (
             select 1 from public.amizades a
              where a.status = 'aceita'
                and ((a.de = auth.uid() and a.para = dono)
                  or (a.para = auth.uid() and a.de = dono))
           )
           or exists (
             select 1 from public.grupo_membros a
               join public.grupo_membros b on a.grupo_id = b.grupo_id
              where a.user_id = auth.uid() and b.user_id = dono
           )
         )
       )
     )
$$;


-- ---------- 5.3 a atividade, e portanto o repost ----------
-- `atividade_visivel_para` responde "quem pode repostar isto". Com a
-- linha nova, o bloqueado não vê a atividade e o `with check` do insert
-- de `atividades` recusa o repost — a decisão 1 se cumpre aqui, e sem
-- código novo.
--
-- ---------- e só responde por quem pergunta (23/09/2026) ----------
-- A versão original aceitava qualquer `quem`: uma conta perguntava "a
-- atividade X é visível para Fulano?" e descobria se Fulano é amigo ou
-- seguidor do dono de X. A política de `atividades` sempre passa
-- `auth.uid()`, então a trava não muda nada do app. Escrita AQUI também,
-- e não só no definer-privilegio-minimo.sql: rodar este arquivo de novo
-- não pode reabrir o oráculo.
create or replace function public.atividade_visivel_para(atividade_id uuid, quem uuid)
returns boolean
language sql
security definer
set search_path = ''
stable
as $$
  select quem is not null
     and quem = auth.uid()
     and exists (
       select 1 from public.atividades a
        where a.id = atividade_id
          and not public.ha_bloqueio(quem, a.user_id)
          and (
            a.user_id = quem
            or exists (
              select 1 from public.amizades am
               where am.status = 'aceita'
                 and ((am.de = quem and am.para = a.user_id)
                   or (am.para = quem and am.de = a.user_id)))
            or exists (
              select 1 from public.seguidores s
                join public.perfis p on p.user_id = s.seguido
               where s.seguido = a.user_id
                 and s.seguidor = quem
                 and p.visibilidade in ('amigos', 'publico'))
          )
     );
$$;


-- ---------- 5.4 a busca por @nick ----------
-- O bloqueado digita o @nick e não encontra ninguém. É o caminho por
-- onde este app começou — "para alguém aparecer na sua tela era preciso
-- que você o tivesse procurado" —, então fechá-lo é o mínimo.
--
-- Zero linhas, e não erro: a tela já sabe dizer "não encontrei ninguém
-- com esse @", e uma mensagem diferente para o bloqueado contaria o que
-- a política de SELECT da tabela existe para não contar.
--
-- O `nick_disponivel` continua respondendo "ocupado" para este mesmo
-- nick. Está no cabeçalho, na lista do que o bloqueio não alcança.
--
-- ---------- e sem o e-mail (23/09/2026) ----------
-- Quem não tem nome de exibição aparecia com o começo do e-mail
-- (`split_part(u.email, '@', 1)`) — que costuma ser o nome da pessoa, e
-- não é dado que o app publica. A reserva agora é o próprio @nick, que é
-- o que quem buscou acabou de digitar. Mesmo motivo do bloco acima para
-- estar escrito aqui também.
create or replace function public.buscar_por_nick(nick text)
returns table (user_id uuid, display_name text, username text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.user_id,
         coalesce(nullif(pg_catalog.btrim(p.display_name), ''), p.username),
         p.username
    from public.perfis p
   where lower(p.username) = lower(pg_catalog.btrim(nick))
     and not public.ha_bloqueio(auth.uid(), p.user_id)
   limit 1;
$$;


-- ---------- 5.5 o perfil ----------
-- As três políticas de SELECT que alcançam outra pessoa. A do dono
-- (`auth.uid() = user_id`) não entra: ninguém bloqueia a si mesmo, e o
-- `check` da tabela garante.
drop policy if exists "perfil publico e publico"        on public.perfis;
drop policy if exists "seguidores veem o perfil"        on public.perfis;
drop policy if exists "envolvidos em amizade veem nome" on public.perfis;

create policy "perfil publico e publico" on public.perfis for select
  using (
    perfis.visibilidade = 'publico'
    and (select auth.uid()) is not null
    and not public.ha_bloqueio((select auth.uid()), perfis.user_id)
  );

create policy "seguidores veem o perfil" on public.perfis for select
  using (
    perfis.visibilidade in ('amigos', 'publico')
    and not public.ha_bloqueio((select auth.uid()), perfis.user_id)
    and exists (
      select 1 from public.seguidores s
      where s.seguido = perfis.user_id and s.seguidor = (select auth.uid()))
  );

create policy "envolvidos em amizade veem nome" on public.perfis for select
  using (
    not public.ha_bloqueio((select auth.uid()), perfis.user_id)
    and exists (
      select 1 from public.amizades a
      where ((a.de = (select auth.uid()) and a.para = perfis.user_id)
          or (a.para = (select auth.uid()) and a.de = perfis.user_id)))
  );


-- ---------- 5.6 o feed ----------
-- ---------- a política que NÃO está aqui ----------
-- A primeira versão deste bloco recriava a "atividade publica e
-- publica", do feed-publico.sql. Rodando o arquivo num banco montado do
-- zero, o `drop` avisou que ela não existia — e o motivo está no
-- feed-desligado.sql: ela foi DERRUBADA de propósito, porque o padrão
-- de visibilidade virou `publico` e a atividade de quem nunca escolheu
-- aparecer para estranhos ficou legível por estranhos.
--
-- Recriá-la aqui, ainda que com o bloqueio dentro, reabriria esse
-- buraco — em nome de fechar outro. Um arquivo de bloqueio que alarga a
-- leitura é o oposto do que ele diz ser. Ela fica fora, e `atividades`
-- continua com o que o atividades.sql e o seguidores.sql definem.
--
-- E ela é DERRUBADA aqui, não só deixada de fora. O feed-desligado.sql
-- já a derruba, e mesmo assim: enquanto essa política existir, ela é um
-- caminho por fora do bloqueio — qualquer logado lê a atividade de
-- qualquer perfil `publico`, bloqueado ou não. Um banco onde alguém
-- rodou o feed-publico.sql depois do feed-desligado.sql tem o furo de
-- volta, e este arquivo não pode depender da ordem em que os outros
-- foram rodados. Foi o relatório do passo 8 que apontou isto, numa
-- execução de verdade.
drop policy if exists "atividade publica e publica" on public.atividades;
drop policy if exists "seguidores veem a atividade" on public.atividades;
drop policy if exists "amigos veem a atividade"     on public.atividades;

create policy "seguidores veem a atividade" on public.atividades for select
  using (
    not public.ha_bloqueio((select auth.uid()), atividades.user_id)
    and exists (
      select 1 from public.seguidores s
      join public.perfis p on p.user_id = s.seguido
      where s.seguido = atividades.user_id
        and s.seguidor = (select auth.uid())
        and p.visibilidade in ('amigos', 'publico'))
  );

create policy "amigos veem a atividade" on public.atividades for select
  using (
    not public.ha_bloqueio((select auth.uid()), atividades.user_id)
    and exists (
      select 1 from public.amizades a
      where a.status = 'aceita'
        and ((a.de = (select auth.uid())   and a.para = atividades.user_id)
          or (a.para = (select auth.uid()) and a.de   = atividades.user_id)))
  );


-- ---------- 5.7 comentário e curtida no feed ----------
-- Decisão 2 em código: o filtro é sobre o AUTOR do comentário, não
-- sobre o dono do post. Um comentário do bloqueado num post de terceiro
-- some para você; o post continua inteiro para todo mundo.
--
-- É por isto que a contagem passa a depender de quem pergunta — está no
-- cabeçalho, e não é defeito.
drop policy if exists "quem ve o post ve os comentarios" on public.comentarios;
create policy "quem ve o post ve os comentarios" on public.comentarios for select
  using (
    not public.ha_bloqueio((select auth.uid()), comentarios.user_id)
    and exists (
      select 1 from public.atividades a where a.id = comentarios.atividade_id)
  );

drop policy if exists "quem ve o post ve quem curtiu" on public.curtidas_atividade;
create policy "quem ve o post ve quem curtiu" on public.curtidas_atividade for select
  using (
    not public.ha_bloqueio((select auth.uid()), curtidas_atividade.user_id)
    and exists (
      select 1 from public.atividades a where a.id = curtidas_atividade.atividade_id)
  );


-- ---------- 5.8 curtida em obra ----------
-- O `pode_ver_estante` do 5.2 já esconde a obra do bloqueado. Falta o
-- outro lado: a curtida DELE numa obra que você continua vendo.
drop policy if exists "quem ve a obra ve as curtidas" on public.curtidas;
create policy "quem ve a obra ve as curtidas" on public.curtidas for select
  using (
    not public.ha_bloqueio((select auth.uid()), curtidas.user_id)
    and exists (
      select 1 from public.obras o
      where o.id = curtidas.obra_id
        and (o.user_id = (select auth.uid()) or exists (
          select 1 from public.amizades a
          where a.status = 'aceita'
            and ((a.de = (select auth.uid()) and a.para = o.user_id)
              or (a.para = (select auth.uid()) and a.de = o.user_id)))))
  );


-- ---------- 5.9 a estante, pelas políticas ----------
-- A `pode_ver_estante` cobre as funções (`estante_do_perfil`), e estas
-- duas cobrem a leitura direta da tabela, que é o que o
-- `obrasDeVarios` e o `resumo_dos_amigos` fazem. A de grupo é a que
-- cumpre a decisão do grupo na leitura crua.
--
-- ============================================================
--  ⚠️ O `coalesce` DO `estante_visivel` NÃO É OPCIONAL
-- ============================================================
-- A primeira versão destas duas políticas não tinha a segunda condição,
-- e o efeito era apagar o "Só eu" da estante.
--
-- A causa foi ler a fonte errada: escrevi a reescrita a partir do
-- `politicas-atuais.sql`, que é um RETRATO datado de 01/08/2026, e não a
-- partir do `estante-visivel.sql`, que veio depois e acrescentou
-- exatamente esta condição às duas. O retrato é uma foto do banco num
-- dia; ele não é a fonte da verdade, e quem reescreve política a partir
-- dele herda o banco daquele dia.
--
-- Medido, num banco montado do zero, com a Ana em `estante_visivel =
-- 'privado'` e o Beto como amigo aceito:
--
--     select public.pode_ver_estante('<ana>');   -->  f   (a função recusa)
--     select resenha from public.obras
--      where user_id = '<ana>';                  -->  'RESENHA PRIVADA DA ANA'
--
-- Ou seja: a função dizia não e a tabela dizia sim. E a leitura crua é
-- justamente a que devolve a LINHA INTEIRA, com as colunas que a lista
-- branca do `estante_do_perfil` deixa de fora de propósito — `resenha`,
-- `resenha_spoiler`, `link`, `serie`. O app chega à tabela por esse
-- caminho no `obrasDeVarios` e no `resumo_dos_amigos`.
--
-- O `estante-visivel.sql` tem um relatório que confere isto, mas ele não
-- roda de novo depois deste arquivo — por isso a regressão era silenciosa,
-- e por isso a conferência 11 da seção 6 e a prova 16 existem.
--
-- O `coalesce` também não é enfeite: quem tem obra e nunca abriu as
-- Configurações não tem linha em `perfis`, e sem o padrão o `<> 'privado'`
-- compararia com nulo e apagaria a estante dessa pessoa para os amigos
-- dela. O motivo está escrito no estante-visivel.sql.
drop policy if exists "amigos podem ver obras"      on public.obras;
drop policy if exists "colegas de grupo veem obras" on public.obras;

create policy "amigos podem ver obras" on public.obras for select
  using (
    not public.ha_bloqueio((select auth.uid()), obras.user_id)
    and coalesce(
      (select p.estante_visivel from public.perfis p where p.user_id = obras.user_id),
      'amigos'
    ) <> 'privado'
    and exists (
      select 1 from public.amizades a
      where a.status = 'aceita'
        and ((a.de = (select auth.uid()) and a.para = obras.user_id)
          or (a.para = (select auth.uid()) and a.de = obras.user_id)))
  );

-- "Sem isto, 'Só eu' seria mentira para quem participa de um grupo — e
-- entrar num grupo é bem mais fácil que virar amigo de alguém." A frase
-- é do estante-visivel.sql, e continua valendo palavra por palavra.
create policy "colegas de grupo veem obras" on public.obras for select
  using (
    not public.ha_bloqueio((select auth.uid()), obras.user_id)
    and coalesce(
      (select p.estante_visivel from public.perfis p where p.user_id = obras.user_id),
      'amigos'
    ) <> 'privado'
    and exists (
      select 1 from public.grupo_membros a
      join public.grupo_membros b on a.grupo_id = b.grupo_id
      where a.user_id = (select auth.uid()) and b.user_id = obras.user_id)
  );


-- ---------- 5.10 o chat direto ----------
-- SELECT fica como está: o histórico é dos dois, e apagar a metade do
-- outro não é bloqueio, é destruição de dado alheio (decisão 3).
--
-- INSERT recusa. A amizade já foi desfeita pela `bloquear()`, então a
-- política antiga sozinha já recusaria — a linha explícita está aqui
-- pelo motivo escrito no começo da seção 5.
drop policy if exists "amigo pode enviar" on public.mensagens;
create policy "amigo pode enviar" on public.mensagens for insert
  with check (
    (select auth.uid()) = mensagens.de
    and not public.ha_bloqueio(mensagens.de, mensagens.para)
    and exists (
      select 1 from public.amizades a
      where a.status = 'aceita'
        and ((a.de = mensagens.de and a.para = mensagens.para)
          or (a.de = mensagens.para and a.para = mensagens.de)))
  );


-- ---------- 5.11 o chat de grupo ----------
-- Aqui a decisão do grupo aparece na tela: os dois continuam na lista
-- de membros, e as mensagens de um somem para o outro. As mensagens
-- continuam para os demais membros — decisão 2, de novo.
drop policy if exists "membros leem o chat do grupo" on public.grupo_mensagens;
create policy "membros leem o chat do grupo" on public.grupo_mensagens for select
  using (
    public.eh_membro(grupo_mensagens.grupo_id)
    and not public.ha_bloqueio((select auth.uid()), grupo_mensagens.de)
  );


-- ---------- 5.12 seguir e convidar ----------
-- As duas portas de criar laço novo. Sem elas o bloqueio duraria até o
-- outro apertar "seguir" de novo — e o `seguidores.sql` já tinha dito
-- que meia proteção é pior que nenhuma.
drop policy if exists "so voce segue por voce" on public.seguidores;
create policy "so voce segue por voce" on public.seguidores for insert
  with check (
    (select auth.uid()) = seguidores.seguidor
    and not public.ha_bloqueio(seguidores.seguidor, seguidores.seguido)
  );

drop policy if exists "usuario pode convidar" on public.amizades;
create policy "usuario pode convidar" on public.amizades for insert to authenticated
  with check (
    (select auth.uid()) = amizades.de
    and amizades.status = 'pendente'
    and not public.ha_bloqueio(amizades.de, amizades.para)
  );


-- ------------------------------------------------------------
-- 6) Relatório
-- ------------------------------------------------------------
-- Sem número de linha: num banco onde ninguém bloqueou ninguém ainda, a
-- resposta certa é zero, e um relatório que conta linhas diria "vazio"
-- para um bloqueio perfeito. O que ele confere é se as PEÇAS estão de
-- pé.
select 1 as ordem, 'tabela bloqueios existe' as conferencia,
  case when to_regclass('public.bloqueios') is not null
       then 'ok' else 'FALTA' end as resultado

union all select 2, 'RLS ligada em bloqueios',
  case when (select c.relrowsecurity from pg_class c
              where c.oid = 'public.bloqueios'::regclass)
       then 'ok' else 'DESLIGADA' end

union all select 3, 'o bloqueado nao le a tabela',
  -- Uma política de SELECT só, e ela tem de falar de `bloqueador`. Se
  -- alguém acrescentar uma que mencione `bloqueado`, o bloqueio vira
  -- notificação — ver a seção 2.
  --
  -- `\m` e `\M` são as bordas de palavra do Postgres, e não são
  -- preciosismo: a primeira versão usava `not like '%bloqueado%'` e
  -- acusava CONFERIR A MAO num banco correto, porque "bloqueador"
  -- CONTÉM "bloqueado". Um relatório que acusa o certo ensina a ignorar
  -- o relatório.
  case when (select count(*) from pg_policy
              where polrelid = 'public.bloqueios'::regclass and polcmd = 'r') = 1
        and (select pg_get_expr(polqual, polrelid) from pg_policy
              where polrelid = 'public.bloqueios'::regclass and polcmd = 'r')
            !~ '\mbloqueado\M'
       then 'ok' else 'CONFERIR A MAO' end

union all select 4, 'sem politica de insert em bloqueios',
  case when (select count(*) from pg_policy
              where polrelid = 'public.bloqueios'::regclass and polcmd = 'a') = 0
       then 'ok' else 'TEM INSERT DIRETO' end

union all select 5, 'as tres funcoes existem',
  case when (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public'
                and p.proname in ('ha_bloqueio', 'bloquear')) = 2
       then 'ok' else 'FALTA ALGUMA' end

union all select 6, 'ha_bloqueio olha os dois sentidos',
  -- A simetria é a decisão 1. Se alguém a reduzir a um sentido, isto
  -- acusa — e não é preciosismo: o arquivo inteiro delega a simetria a
  -- esta função.
  case when (select count(*) from regexp_matches(
               (select pg_get_functiondef(p.oid) from pg_proc p
                 join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and p.proname = 'ha_bloqueio'),
               'x\.bloqueador', 'g')) = 2
       then 'ok' else 'ASSIMETRICA' end

union all select 7, 'as 4 funcoes costuradas chamam ha_bloqueio',
  case when (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public'
                and p.proname in ('sugestoes_de_perfil', 'pode_ver_estante',
                                  'atividade_visivel_para', 'buscar_por_nick')
                and pg_get_functiondef(p.oid) like '%ha_bloqueio%') = 4
       then 'ok' else 'FALTA EM ALGUMA' end

union all select 8, 'as 14 politicas costuradas chamam ha_bloqueio',
  case when (select count(*) from pg_policy
              where coalesce(pg_get_expr(polqual, polrelid), '')
                    || coalesce(pg_get_expr(polwithcheck, polrelid), '')
                    like '%ha_bloqueio%') = 14
       then 'ok' else
         'ESPERADO 14, ACHOU ' || (select count(*)::text from pg_policy
           where coalesce(pg_get_expr(polqual, polrelid), '')
                 || coalesce(pg_get_expr(polwithcheck, polrelid), '')
                 like '%ha_bloqueio%')
       end

union all select 9, 'ha_bloqueio so responde sobre quem pergunta',
  -- A linha que impede o grafo de bloqueios de ser consultável por
  -- terceiro. Ela não dá para conferir por GRANT (a função TEM de ser
  -- executável por `authenticated`), então o que se confere é que ela
  -- continua escrita. Ver o bloco de aviso da seção 3.
  case when (select pg_get_functiondef(p.oid) from pg_proc p
              join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'ha_bloqueio')
            like '%a = auth.uid() or b = auth.uid()%'
       then 'ok' else 'ORACULO DO GRAFO' end

union all select 11, 'as duas politicas de obras respeitam o "So eu"',
  -- O `estante-visivel.sql` acrescentou o `estante_visivel <> privado` a
  -- estas duas, e este arquivo as reescreve. Um `drop`+`create` que
  -- esqueça a condição apaga o "Só eu" sem quebrar nada — foi o que
  -- aconteceu na primeira versão. O relatório daquele arquivo não roda
  -- de novo depois deste; esta linha roda.
  case when (select count(*) from pg_policy
              where polrelid = 'public.obras'::regclass
                and polname in ('amigos podem ver obras', 'colegas de grupo veem obras')
                and pg_get_expr(polqual, polrelid) like '%estante_visivel%') = 2
       then 'ok' else 'O "SO EU" FUROU' end

union all select 10, 'anon nao chama nada disto',
  case when not exists (
         select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public'
            and p.proname in ('ha_bloqueio', 'bloquear')
            and has_function_privilege('anon', p.oid, 'execute'))
       then 'ok' else 'ANON ALCANCA' end

order by ordem;
