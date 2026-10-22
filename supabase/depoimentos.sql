-- ============================================================
--  Depoimentos de amigos — Etapa 10 da personalização do perfil
--
--  Só você roda, no editor SQL do painel. Uma colada só: este arquivo
--  não apaga dado nenhum. Do terminal, se preferir:
--
--    psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/depoimentos.sql
--
--  Depende do `bloqueio.sql` (a `ha_bloqueio`) e do `denuncias.sql` (a
--  tabela e a função que este arquivo estende). Na instalação limpa ele
--  entra depois dos dois — ver a `instalacao/ordem.txt`.
--
--  ---------- o que ele cria ----------
--  Uma tabela `depoimentos`, uma função de leitura (`pode_ver_perfil`),
--  três gatilhos (o que valida a escrita, o que valida a edição, e o que
--  esconde quando a amizade acaba), a RLS das quatro pontas, e o tipo
--  `depoimento` nas denúncias — com a `denunciar()` reescrita para
--  conhecê-lo.
--
--  ---------- o que um depoimento é, para o banco ----------
--  Texto que UMA pessoa escreve sobre OUTRA, e que aparece no perfil da
--  outra. É a primeira coisa deste app em que o conteúdo mora no perfil
--  de quem não o escreveu — e é isso que muda o desenho:
--
--    quem escreve   é o autor: só amigo aceito, sem bloqueio em nenhum
--                   sentido, e só um por dono
--    quem aprova    é o dono: nada aparece para terceiros sem o "sim"
--                   dele, e ele pode recusar ou esconder depois
--    quem vê        é quem vê o perfil do dono — a MESMA regra das
--                   políticas de `perfis`, e nem uma linha a mais
--
--  Os quatro estados, e o que cada um quer dizer:
--
--    pendente   escrito, esperando o dono. Só autor e dono veem.
--    aprovado   o dono disse sim. Aparece para quem vê o perfil.
--    recusado   o dono disse não. Só autor e dono veem, e o autor pode
--               escrever outro (é o único estado que libera a vaga).
--    oculto     a amizade acabou, ou um bloqueou o outro. Ninguém vê
--               além dos dois, e nenhum dos dois consegue reaprovar
--               sem antes ser amigo de novo (o gatilho de inserção não
--               deixaria escrever; a edição do autor volta a `pendente`
--               e o dono só reaprova se quiser).
--
--  ---------- por que tanta coisa em gatilho, e não em política ----------
--  Política de RLS responde "esta linha é sua?". As regras daqui são
--  sobre O QUE muda na linha: o dono só mexe no status, o autor só mexe
--  no texto e ao mexer volta a pendente, ninguém escreve `aprovado` na
--  inserção. Uma política não enxerga OLD e NEW lado a lado; um gatilho
--  `before` enxerga. As políticas ficam com a parte delas — quem
--  alcança a linha — e o gatilho com a parte dele — o que se pode fazer
--  com ela.
--
--  ---------- roda duas vezes sem reclamar ----------
--  `create table if not exists`, `drop ... if exists` antes de cada
--  constraint, política e gatilho, e `create or replace` nas funções.
-- ============================================================


-- ------------------------------------------------------------
-- 1) A tabela
-- ------------------------------------------------------------
-- As duas chaves apontam para `auth.users` com `on delete cascade`:
-- apagar a conta do autor leva o que ele escreveu, apagar a do dono
-- leva o que foi escrito sobre ele. É o comportamento certo nos dois
-- sentidos, e é o que faz o `apagar-conta` não precisar de passo novo —
-- ver a tabela da seção 3 do EXCLUSAO-DE-CONTA.md.
create table if not exists public.depoimentos (
  id         uuid        not null default gen_random_uuid(),
  autor_id   uuid        not null references auth.users (id) on delete cascade,
  dono_id    uuid        not null references auth.users (id) on delete cascade,
  texto      text        not null,
  status     text        not null default 'pendente',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.depoimentos drop constraint if exists depoimentos_pkey;
alter table public.depoimentos add constraint depoimentos_pkey primary key (id);

-- ---------- as travas de conteúdo ----------
-- O texto é o único campo livre, e é o que aparece na tela de terceiros:
-- limite no banco, e não só no `maxLength` do navegador, porque a tabela
-- é gravável pela API com a chave anon do bundle. `btrim` para "500
-- espaços" não contar como depoimento. Sem `\r`: a tela mostra o texto
-- com quebras de linha preservadas (`white-space: pre-wrap`), e um `\r`
-- solto vira caractere invisível que só dá problema depois.
alter table public.depoimentos drop constraint if exists depoimentos_texto_check;
alter table public.depoimentos add constraint depoimentos_texto_check check (
  char_length(btrim(texto)) between 1 and 500
  and texto !~ '\r'
);

alter table public.depoimentos drop constraint if exists depoimentos_status_check;
alter table public.depoimentos add constraint depoimentos_status_check check (
  status in ('pendente', 'aprovado', 'recusado', 'oculto')
);

-- Ninguém escreve depoimento sobre si mesmo. O gatilho de inserção
-- também recusa, mas a constraint é a que vale contra qualquer caminho
-- que não passe por ele.
alter table public.depoimentos drop constraint if exists depoimentos_autor_nao_e_dono;
alter table public.depoimentos add constraint depoimentos_autor_nao_e_dono check (
  autor_id <> dono_id
);

-- ---------- um por par, enquanto não recusado ----------
-- Índice parcial, e não UNIQUE da tabela: o depoimento recusado libera a
-- vaga — a pessoa pode tentar de novo com outro texto. Pendente,
-- aprovado e oculto ocupam a vaga; para escrever outro, o autor apaga o
-- que existe (é o `delete` dele, seção 5).
create unique index if not exists depoimentos_um_por_par_idx
  on public.depoimentos (autor_id, dono_id)
  where status <> 'recusado';

-- A leitura mais comum é "os depoimentos deste perfil, aprovados, do
-- mais novo ao mais velho"; a segunda é "o que eu escrevi".
create index if not exists depoimentos_do_dono_idx
  on public.depoimentos (dono_id, status, created_at desc);
create index if not exists depoimentos_do_autor_idx
  on public.depoimentos (autor_id);

alter table public.depoimentos enable row level security;

-- ---------- a segunda tranca, além da política ----------
-- Mesma razão do `denuncias.sql`: o Supabase concede os direitos de
-- tabela a `anon` e `authenticated` por `alter default privileges`, e
-- as duas defesas são independentes. O `anon` não lê depoimento — quem
-- abre o link `?share=` não tem conta, e o link mostra a estante, não o
-- perfil.
revoke all on public.depoimentos from anon;
grant select, insert, update, delete on public.depoimentos to authenticated;


-- ------------------------------------------------------------
-- 2) Quem vê o perfil de alguém, numa função só
-- ------------------------------------------------------------
-- As três políticas de SELECT de `perfis` que alcançam outra pessoa
-- (bloqueio.sql, 5.5) dizem, somadas: amizade em qualquer status, ou
-- seguidor com `visibilidade` em ('amigos', 'publico'), ou qualquer
-- pessoa logada com `visibilidade = 'publico'` — sempre sem bloqueio.
-- O depoimento aprovado aparece exatamente para essa gente, e nem uma
-- pessoa a mais: a personalização não abre porta que a `visibilidade`
-- e o bloqueio já fecharam.
--
-- ---------- por que uma função, e não a condição repetida ----------
-- A condição tem quatro cláusulas, e ela vai ser escrita na política de
-- SELECT desta tabela e dentro da `denunciar()`. Copiada em dois
-- lugares, ela diverge no dia em que alguém corrigir um — e o sintoma
-- de divergência para MAIS é silêncio. É o mesmo argumento da
-- `pode_ver_estante` no estante-visivel.sql, que é a irmã desta para a
-- outra pergunta ("quem vê o que leio", e não "quem me vê").
--
-- `security definer` porque ela lê `amizades`, `seguidores` e `perfis`,
-- e a RLS de quem pergunta poderia esconder a linha de amizade de quem
-- não faz parte dela. `stable`: uma vez por consulta, e não por linha.
--
-- O espelho no navegador é o `podeVerPerfil` de lib/relacao.js. Se os
-- dois discordarem, este vence.
create or replace function public.pode_ver_perfil(alvo uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select auth.uid() is not null
     and alvo is not null
     and (
       alvo = auth.uid()
       or (
         not public.ha_bloqueio(auth.uid(), alvo)
         and (
           exists (
             select 1 from public.amizades a
              where (a.de = auth.uid() and a.para = alvo)
                 or (a.para = auth.uid() and a.de = alvo)
           )
           or exists (
             select 1 from public.seguidores s
               join public.perfis p on p.user_id = s.seguido
              where s.seguidor = auth.uid() and s.seguido = alvo
                and p.visibilidade in ('amigos', 'publico')
           )
           or exists (
             select 1 from public.perfis p
              where p.user_id = alvo and p.visibilidade = 'publico'
           )
         )
       )
     )
$$;

revoke all on function public.pode_ver_perfil(uuid) from anon, public;
grant execute on function public.pode_ver_perfil(uuid) to authenticated;


-- ------------------------------------------------------------
-- 3) Escrever: o gatilho de inserção
-- ------------------------------------------------------------
-- A política de INSERT (seção 5) confere só `auth.uid() = autor_id`. O
-- resto mora aqui porque precisa ler outras tabelas como dono do banco:
-- a amizade (que a RLS de quem escreve até deixaria ver, mas o gatilho
-- não deve depender disso) e os bloqueios (que a RLS NÃO deixa ver — o
-- bloqueado não enxerga a linha de quem o bloqueou, de propósito).
--
-- ---------- o status é forçado, e não conferido ----------
-- Recusar `status = 'aprovado'` na inserção com erro daria a quem monta
-- a chamada à mão uma mensagem para ajustar e tentar de novo. Forçar
-- `pendente` fecha a pergunta: não há valor que o cliente mande que
-- resulte em depoimento aprovado sem o dono.
--
-- ---------- o teto por dia ----------
-- Cinco em 24 horas, contando o que a pessoa ESCREVEU e não o que está
-- de pé: apagar e reescrever não zera o contador. Um amigo escreve um
-- depoimento por perfil, e cinco perfis por dia é mais do que qualquer
-- uso real; o teto existe contra o laço, não contra a pessoa.
create or replace function public.depoimentos_antes_de_inserir()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recentes integer;
begin
  if new.autor_id is distinct from auth.uid() then
    raise exception 'autor_precisa_ser_voce' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.amizades a
     where a.status = 'aceita'
       and ((a.de = new.autor_id and a.para = new.dono_id)
         or (a.para = new.autor_id and a.de = new.dono_id))
  ) then
    raise exception 'so_amigos' using errcode = '42501';
  end if;

  -- Direto na tabela, e não pela `ha_bloqueio`: ela só responde sobre
  -- pares de que `auth.uid()` faz parte — e aqui ele faz, mas escrever
  -- a pergunta inteira deixa o gatilho certo mesmo se a função mudar.
  if exists (
    select 1 from public.bloqueios x
     where (x.bloqueador = new.autor_id and x.bloqueado = new.dono_id)
        or (x.bloqueador = new.dono_id and x.bloqueado = new.autor_id)
  ) then
    raise exception 'bloqueio' using errcode = '42501';
  end if;

  select count(*) into v_recentes
    from public.depoimentos d
   where d.autor_id = new.autor_id
     and d.created_at > now() - interval '24 hours';
  if v_recentes >= 5 then
    raise exception 'limite' using errcode = '42901';
  end if;

  new.status := 'pendente';
  new.created_at := now();
  new.updated_at := now();
  return new;
end $$;

revoke all on function public.depoimentos_antes_de_inserir() from anon, public;

drop trigger if exists depoimentos_antes_de_inserir on public.depoimentos;
create trigger depoimentos_antes_de_inserir
  before insert on public.depoimentos
  for each row execute function public.depoimentos_antes_de_inserir();


-- ------------------------------------------------------------
-- 4) Editar: o gatilho de atualização
-- ------------------------------------------------------------
-- Dois papéis, dois direitos, e nada em comum:
--
--   dono    mexe SÓ no status, e só para aprovado, recusado ou oculto.
--           Não volta a `pendente`: pendente é "o autor pediu", e o
--           dono não pede em nome dele.
--   autor   mexe SÓ no texto, e ao mexer o status VOLTA a `pendente`:
--           um depoimento aprovado com o texto trocado depois seria um
--           texto que o dono nunca leu, aparecendo com o "sim" dele.
--
-- Tudo o mais — `autor_id`, `dono_id`, `created_at` — é imutável para os
-- dois. `updated_at` é do banco.
--
-- A comparação é contra OLD, coluna a coluna: "só o status mudou" é a
-- pergunta certa, e "o cliente mandou só o status" não é (o PostgREST
-- manda a linha inteira num PATCH parcial, e NEW chega completo).
create or replace function public.depoimentos_antes_de_atualizar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  -- ---------- a amizade é conferida de novo em dois momentos ----------
  -- Aprovar e reescrever são os dois gestos que PÕEM texto de volta na
  -- fila ou na tela. Um depoimento `oculto` porque a amizade acabou (ou
  -- porque um bloqueou o outro) não pode voltar por nenhum dos dois sem
  -- que a amizade exista de novo: o autor bloqueado reescrevendo o texto
  -- faria o depoimento reaparecer como `pendente` na moderação de quem
  -- o bloqueou — que é justamente a pessoa que pediu para não vê-lo.
  -- Recusar e esconder continuam livres: eles só tiram de vista.
  ainda_amigos boolean := exists (
    select 1 from public.amizades a
     where a.status = 'aceita'
       and ((a.de = old.autor_id and a.para = old.dono_id)
         or (a.para = old.autor_id and a.de = old.dono_id))
  ) and not exists (
    select 1 from public.bloqueios x
     where (x.bloqueador = old.autor_id and x.bloqueado = old.dono_id)
        or (x.bloqueador = old.dono_id and x.bloqueado = old.autor_id)
  );
begin
  if new.autor_id is distinct from old.autor_id
     or new.dono_id is distinct from old.dono_id
     or new.created_at is distinct from old.created_at then
    raise exception 'imutavel' using errcode = '42501';
  end if;

  if eu = old.dono_id then
    if new.texto is distinct from old.texto then
      raise exception 'dono_nao_edita_texto' using errcode = '42501';
    end if;
    if new.status not in ('aprovado', 'recusado', 'oculto') then
      raise exception 'status_invalido_para_o_dono' using errcode = '42501';
    end if;
    if new.status = 'aprovado' and old.status <> 'aprovado' and not ainda_amigos then
      raise exception 'so_amigos' using errcode = '42501';
    end if;

  elsif eu = old.autor_id then
    if new.status is distinct from old.status then
      raise exception 'autor_nao_muda_status' using errcode = '42501';
    end if;
    if new.texto is distinct from old.texto then
      if not ainda_amigos then
        raise exception 'so_amigos' using errcode = '42501';
      end if;
      new.status := 'pendente';
    end if;

  else
    -- A política de UPDATE já não deixa um terceiro chegar aqui. A linha
    -- fica por causa do `security definer`: se um dia alguém chamar a
    -- função de outro lugar, ela recusa sozinha.
    raise exception 'nao_e_seu' using errcode = '42501';
  end if;

  new.updated_at := now();
  return new;
end $$;

revoke all on function public.depoimentos_antes_de_atualizar() from anon, public;

drop trigger if exists depoimentos_antes_de_atualizar on public.depoimentos;
create trigger depoimentos_antes_de_atualizar
  before update on public.depoimentos
  for each row execute function public.depoimentos_antes_de_atualizar();


-- ------------------------------------------------------------
-- 5) Quem alcança o quê
-- ------------------------------------------------------------
-- `(select auth.uid())`, e não `auth.uid()` solto: entre parênteses de
-- subconsulta ela é avaliada uma vez por consulta, e não uma por linha.
-- O valor é o mesmo. É a forma que o `rls-uma-vez-por-consulta.sql`
-- impõe nas outras tabelas; escrita aqui direto, rodar este arquivo de
-- novo não devolve a forma lenta (advisor 0003_auth_rls_initplan, que
-- acusou estas cinco em 21/10/2026).
-- ---------- SELECT ----------
-- Dono vê todos os seus (é ele quem modera); autor vê os próprios (é
-- ele quem edita); o resto do mundo vê só `aprovado`, e só se pode ver
-- o perfil do dono E não tem bloqueio com o autor. A segunda metade é a
-- que se esquece: quem bloqueou o autor não quer ler o texto dele nem no
-- perfil de um amigo em comum.
drop policy if exists "dono e autor veem o depoimento" on public.depoimentos;
create policy "dono e autor veem o depoimento" on public.depoimentos
  for select using ((select auth.uid()) = dono_id or (select auth.uid()) = autor_id);

drop policy if exists "aprovado aparece para quem ve o perfil" on public.depoimentos;
create policy "aprovado aparece para quem ve o perfil" on public.depoimentos
  for select using (
    status = 'aprovado'
    and public.pode_ver_perfil(dono_id)
    and not public.ha_bloqueio((select auth.uid()), autor_id)
  );

-- ---------- INSERT ----------
-- Só o autor. Amizade, bloqueio, teto e o status forçado moram no
-- gatilho da seção 3, que roda depois desta conferência.
drop policy if exists "amigo escreve o proprio depoimento" on public.depoimentos;
create policy "amigo escreve o proprio depoimento" on public.depoimentos
  for insert with check ((select auth.uid()) = autor_id);

-- ---------- UPDATE ----------
-- Dono e autor alcançam a linha; O QUE cada um pode mudar é o gatilho
-- da seção 4. O `with check` repete o `using` para a linha não poder
-- mudar de dono nem de autor — o gatilho também recusa, e as duas
-- travas são independentes de propósito.
drop policy if exists "dono e autor atualizam" on public.depoimentos;
create policy "dono e autor atualizam" on public.depoimentos
  for update
  using ((select auth.uid()) = dono_id or (select auth.uid()) = autor_id)
  with check ((select auth.uid()) = dono_id or (select auth.uid()) = autor_id);

-- ---------- DELETE ----------
-- Os dois: o autor tira o que escreveu, o dono tira o que está no
-- próprio perfil. Apagar é o gesto que libera a vaga sem passar por
-- `recusado`.
drop policy if exists "dono e autor apagam" on public.depoimentos;
create policy "dono e autor apagam" on public.depoimentos
  for delete using ((select auth.uid()) = dono_id or (select auth.uid()) = autor_id);


-- ------------------------------------------------------------
-- 6) Quando a amizade acaba, o depoimento se esconde
-- ------------------------------------------------------------
-- Desfazer a amizade apaga a linha de `amizades`; bloquear chama a
-- `bloquear()`, que apaga a amizade nos dois sentidos E grava em
-- `bloqueios`. Um gatilho em cada tabela, e os dois fazem a mesma coisa:
-- tudo que está de pé entre as duas pessoas vira `oculto`.
--
-- ---------- por que `oculto`, e não apagar ----------
-- É a decisão 2 do bloqueio.sql, aplicada aqui: filtra na leitura, nunca
-- apaga. O texto é do autor; o "sim" era do dono. Apagar destruiria a
-- metade que é do outro, e uma amizade refeita não teria como
-- recuperar o que foi escrito. Oculto, nenhum dos dois vê o depoimento
-- no perfil, e os dois continuam podendo apagá-lo.
--
-- `recusado` fica como está: ele já não aparece para ninguém, e trocar
-- o carimbo apagaria a informação de que o dono disse não.
--
-- `security definer`: a linha de `amizades` que está sendo apagada
-- pode ter sido apagada pela `bloquear()` (que roda como dona) ou por
-- um dos dois pela política — nos dois casos o gatilho precisa alcançar
-- `depoimentos` sem depender da RLS de quem disparou.
create or replace function public.depoimentos_ocultar_entre(a uuid, b uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.depoimentos d
     set status = 'oculto', updated_at = now()
   where d.status in ('pendente', 'aprovado')
     and ((d.autor_id = a and d.dono_id = b)
       or (d.autor_id = b and d.dono_id = a));
$$;

revoke all on function public.depoimentos_ocultar_entre(uuid, uuid) from anon, public;

create or replace function public.depoimentos_ao_desfazer_amizade()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Só amizade que ERA aceita: recusar um convite pendente também apaga
  -- a linha, e não há depoimento a esconder (o gatilho de inserção não
  -- deixou escrever sem amizade aceita).
  if old.status = 'aceita' then
    perform public.depoimentos_ocultar_entre(old.de, old.para);
  end if;
  return old;
end $$;

revoke all on function public.depoimentos_ao_desfazer_amizade() from anon, public;

drop trigger if exists depoimentos_ao_desfazer_amizade on public.amizades;
create trigger depoimentos_ao_desfazer_amizade
  after delete on public.amizades
  for each row execute function public.depoimentos_ao_desfazer_amizade();

create or replace function public.depoimentos_ao_bloquear()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.depoimentos_ocultar_entre(new.bloqueador, new.bloqueado);
  return new;
end $$;

revoke all on function public.depoimentos_ao_bloquear() from anon, public;

drop trigger if exists depoimentos_ao_bloquear on public.bloqueios;
create trigger depoimentos_ao_bloquear
  after insert on public.bloqueios
  for each row execute function public.depoimentos_ao_bloquear();


-- ------------------------------------------------------------
-- 7) Denunciar um depoimento
-- ------------------------------------------------------------
-- O `check` de `denuncias.tipo_alvo` ganha `depoimento`, e a
-- `denunciar()` ganha o ramo que confere existência e visibilidade. A
-- função é reescrita INTEIRA — é `create or replace`, e uma função não
-- se emenda pela metade. Os ramos que já existiam estão iguais aos do
-- denuncias.sql; só o `elsif p_tipo = 'depoimento'` é novo.
--
-- ---------- o dono da denúncia é o AUTOR do texto ----------
-- `alvo_dono_id` recebe `autor_id`, e não `dono_id`: quem responde pelo
-- conteúdo é quem o escreveu. O perfil onde ele aparece é só o lugar.
--
-- ---------- e o texto É copiado, ao contrário do chat ----------
-- O denuncias.sql não copia o texto de mensagem porque conversa é
-- privada. Depoimento aprovado é público para quem vê o perfil — foi
-- escrito para ser lido —, e é justamente o texto que a moderação
-- precisa ler. Vai para `alvo_titulo`, cortado em 200 como os outros
-- rótulos.
alter table public.denuncias drop constraint if exists denuncias_tipo_alvo_check;
alter table public.denuncias add constraint denuncias_tipo_alvo_check check (
  tipo_alvo in ('perfil', 'obra', 'mensagem', 'mensagem_grupo', 'publicacao', 'comentario',
                'depoimento')
);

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

  select count(*) into v_recentes
    from public.denuncias d
   where d.denunciante_id = v_uid
     and d.created_at > now() - interval '1 hour';
  if v_recentes >= 10 then
    raise exception 'limite' using errcode = '42901';
  end if;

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
    select true, m.de, null
      into v_achou, v_dono, v_titulo
      from public.mensagens m
     where m.id = p_alvo
       and (m.de = v_uid or m.para = v_uid);

  elsif p_tipo = 'mensagem_grupo' then
    select true, gm.de, g.nome
      into v_achou, v_dono, v_titulo
      from public.grupo_mensagens gm
      join public.grupos g on g.id = gm.grupo_id
     where gm.id = p_alvo
       and exists (
         select 1 from public.grupo_membros m
          where m.grupo_id = gm.grupo_id and m.user_id = v_uid
       );

  elsif p_tipo = 'depoimento' then
    -- Visível para quem denuncia: o dono do perfil vê todos os seus
    -- (inclusive pendente — é na moderação que ele mais precisa
    -- denunciar), e terceiros só o aprovado no perfil de alguém que
    -- podem ver. É a mesma regra da política de SELECT, reescrita aqui
    -- porque a função roda como dona e a política não vale dentro dela.
    select true, d.autor_id, left(d.texto, 200)
      into v_achou, v_dono, v_titulo
      from public.depoimentos d
     where d.id = p_alvo
       and (
         d.dono_id = v_uid
         or (d.status = 'aprovado' and public.pode_ver_perfil(d.dono_id))
       );

  else
    raise exception 'tipo_invalido' using errcode = '22023';
  end if;

  if not coalesce(v_achou, false) then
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
    raise exception 'duplicada' using errcode = '23505';
end $$;

-- A reescrita não muda quem chama, mas `create or replace` mantém os
-- privilégios que a função já tinha — e num banco novo ela acabou de
-- nascer. O revoke/grant de novo custa nada e não deixa o caso novo
-- dependendo do caso antigo.
revoke execute on function public.denunciar(text, uuid, text, text) from anon, public;
grant  execute on function public.denunciar(text, uuid, text, text) to authenticated;


-- ------------------------------------------------------------
-- 8) Relatório
-- ------------------------------------------------------------
-- Último de propósito: o editor do painel mostra o resultado do último
-- comando e só dele. Tudo tem de vir `true`, e as duas contagens em 0
-- logo depois de rodar.
select
  (select c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'depoimentos')       as rls_ligada,
  (select count(*) from pg_policies where tablename = 'depoimentos') = 5
                                                                    as cinco_politicas,
  (select count(*) from pg_trigger
    where tgname in ('depoimentos_antes_de_inserir', 'depoimentos_antes_de_atualizar',
                     'depoimentos_ao_desfazer_amizade', 'depoimentos_ao_bloquear')) = 4
                                                                    as quatro_gatilhos,
  (select not has_table_privilege('anon', 'public.depoimentos', 'SELECT'))
                                                                    as anon_nao_le,
  (select not has_function_privilege('anon', 'public.pode_ver_perfil(uuid)', 'EXECUTE'))
                                                                    as pode_ver_perfil_fechada,
  (select pg_get_constraintdef(oid) like '%depoimento%' from pg_constraint
    where conname = 'denuncias_tipo_alvo_check')                    as denuncia_aceita_depoimento,
  (select pg_get_functiondef(p.oid) like '%depoimento%' from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'denunciar')         as denunciar_conhece_depoimento,
  (select count(*) from public.depoimentos)                         as depoimentos,
  (select count(*) from public.depoimentos where status = 'pendente') as pendentes;
