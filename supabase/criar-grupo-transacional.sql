-- ============================================================
--  Criar grupo e membros de uma vez só
--  Rode este SQL uma vez no editor SQL do Supabase.
--
--  ---------- o que estava frágil ----------
--  `criarGrupo` fazia três idas ao servidor:
--
--    1. insert em `grupos`
--    2. insert em `grupo_membros` (dono + convidados, numa leva)
--    3. se o passo 2 falhar, delete do grupo recém-criado
--
--  O passo 3 é COMPENSAÇÃO, não transação — e ele mesmo pode falhar. Se
--  a rede cair entre o 2 e o 3, ou a aba fechar, sobra um grupo sem
--  membro nenhum. E como `listarGrupos` parte de `grupo_membros`, esse
--  grupo não aparece nem para o dono: fica órfão no banco, invisível.
--
--  Aqui os dois inserts acontecem na MESMA transação. Se um convidado
--  for recusado, nada fica salvo — sem passo de limpeza para dar errado.
--
--  ---------- por que `security definer`, e o cuidado que ele exige ----------
--  A função precisa inserir em `grupos` e em `grupo_membros` na mesma
--  transação, e o INSERT de membro tem uma política que só o dono passa
--  — mas o grupo ainda está sendo criado quando ela é avaliada.
--
--  `security definer` resolve, e cria a obrigação de repetir aqui a
--  regra que a política guarda. Ela não é detalhe: o
--  `grupo-so-com-amigos.sql` a escreveu para fechar um FURO — qualquer
--  pessoa adicionava a vítima a um grupo e lia a estante inteira dela,
--  `notes` incluso. Uma função definer que não repetisse isso reabriria
--  o furo por outra porta.
--
--  Então: só amigo ACEITO entra. Amizade pendente não vale, porque
--  aceitar o convite É o consentimento.
-- ============================================================

create or replace function public.criar_grupo(
  p_nome       text,
  p_emoji      text,
  p_convidados uuid[] default '{}'
)
returns public.grupos
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_grupo  public.grupos;
  v_extra  uuid[];
  v_nao_amigo uuid;
begin
  if v_uid is null then
    raise exception 'sem sessão' using errcode = '42501';
  end if;

  -- Os mesmos limites da tabela, conferidos antes de gastar a inserção.
  if p_nome is null or char_length(btrim(p_nome)) = 0 then
    raise exception 'o grupo precisa de um nome' using errcode = '23514';
  end if;

  -- Sem repetidos, sem nulos, e sem o próprio dono (ele entra abaixo,
  -- com papel diferente). Um convidado repetido faria o insert inteiro
  -- bater na chave primária e derrubar a criação por nada.
  select coalesce(array_agg(distinct c), '{}')
    into v_extra
    from unnest(coalesce(p_convidados, '{}')) c
   where c is not null and c <> v_uid;

  -- ---------- a regra do `grupo-so-com-amigos.sql`, repetida ----------
  -- Repetida porque `security definer` desliga a política. Recusar UM
  -- convidado derruba a transação inteira: é o comportamento que se
  -- quer, e é o que "nada deve ficar salvo" significa.
  select c into v_nao_amigo
    from unnest(v_extra) c
   where not exists (
     select 1 from public.amizades a
      where a.status = 'aceita'
        and ((a.de = v_uid and a.para = c) or (a.para = v_uid and a.de = c))
   )
   limit 1;

  if v_nao_amigo is not null then
    raise exception 'só amigos aceitos podem entrar no grupo'
      using errcode = '42501', detail = v_nao_amigo::text;
  end if;

  insert into public.grupos (nome, emoji, dono)
  values (btrim(p_nome), p_emoji, v_uid)
  returning * into v_grupo;

  insert into public.grupo_membros (grupo_id, user_id, papel)
  select v_grupo.id, v_uid, 'dono'
  union all
  select v_grupo.id, c, 'membro' from unnest(v_extra) c;

  return v_grupo;
end;
$$;

grant execute on function public.criar_grupo(text, text, uuid[]) to authenticated;

-- ---------- o `grant` não é a história toda ----------
-- O Postgres dá EXECUTE a PUBLIC em toda função nova, e o Supabase ainda
-- concede a `anon` por cima. Um `grant ... to authenticated` acrescenta;
-- não tira o que já estava lá. Resultado: a função ficava chamável por
-- quem não fez login — foi o que o advisor de segurança do painel
-- apontou (`anon_security_definer_function_executable`).
--
-- Na prática ela já se defendia sozinha (sem sessão, `auth.uid()` é nulo
-- e a função devolve vazio ou levanta erro), mas uma função
-- `security definer` alcançável sem login é superfície que não precisa
-- existir. Aplicado em produção em 02/09/2026; fica aqui para a
-- instalação limpa nascer igual.
revoke execute on function public.criar_grupo(text, text, uuid[]) from public, anon;


-- ============================================================
--  Conferência
-- ============================================================
select p.proname,
       pg_get_function_identity_arguments(p.oid) as argumentos,
       p.prosecdef                               as security_definer,
       p.proconfig                               as search_path
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname = 'criar_grupo';
