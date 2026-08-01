-- ============================================================
--  RETRATO das políticas RLS em produção
--  Exportado de pg_policies em 2026-08-01.
--
--  Isto é um REGISTRO do que está no banco hoje, para dar para
--  revisar as regras de acesso lendo o repositório em vez de abrir o
--  painel. Não rode este arquivo para "consertar" nada: ele recria o
--  estado atual, inclusive os pontos que a auditoria apontou como
--  frouxos (esses estão em correcoes-seguranca.sql).
--
--  RLS ligada em todas as 11 tabelas de public. Nenhuma está com
--  FORCE, o que só afeta o dono da tabela — não o app.
-- ============================================================


-- ---------- obras ----------
-- Escrita só do dono; leitura do dono, dos amigos aceitos e dos
-- colegas de grupo.
create policy "dono pode ver suas obras" on obras for select
  using (auth.uid() = user_id);

create policy "amigos podem ver obras" on obras for select
  using (exists (
    select 1 from amizades a
    where a.status = 'aceita'
      and ((a.de = auth.uid() and a.para = obras.user_id)
        or (a.para = auth.uid() and a.de = obras.user_id))));

create policy "colegas de grupo veem obras" on obras for select
  using (exists (
    select 1 from grupo_membros a
    join grupo_membros b on a.grupo_id = b.grupo_id
    where a.user_id = auth.uid() and b.user_id = obras.user_id));

create policy "dono pode adicionar obras" on obras for insert
  with check (auth.uid() = user_id);
create policy "dono pode atualizar suas obras" on obras for update
  using (auth.uid() = user_id);
create policy "dono pode excluir suas obras" on obras for delete
  using (auth.uid() = user_id);


-- ---------- perfis ----------
-- Repare que "envolvidos em amizade" NÃO exige status aceita: é de
-- propósito, senão a tela de convites recebidos não teria como mostrar
-- o nome de quem convidou.
create policy "dono pode ver seu perfil" on perfis for select
  using (auth.uid() = user_id);

create policy "envolvidos em amizade veem nome" on perfis for select
  using (exists (
    select 1 from amizades a
    where ((a.de = auth.uid() and a.para = perfis.user_id)
        or (a.para = auth.uid() and a.de = perfis.user_id))));

create policy "dono pode criar seu perfil" on perfis for insert
  with check (auth.uid() = user_id);
create policy "dono pode atualizar seu perfil" on perfis for update
  using (auth.uid() = user_id);


-- ---------- amizades ----------
create policy "envolvidos veem a amizade" on amizades for select
  using (auth.uid() = de or auth.uid() = para);
create policy "usuario pode convidar" on amizades for insert
  with check (auth.uid() = de);
create policy "destinatario pode aceitar" on amizades for update
  using (auth.uid() = para);
create policy "envolvidos podem desfazer" on amizades for delete
  using (auth.uid() = de or auth.uid() = para);


-- ---------- mensagens (1 a 1) ----------
-- Sem UPDATE nem DELETE: mensagem enviada não se edita nem se apaga.
create policy "envolvidos leem as mensagens" on mensagens for select
  using (auth.uid() = de or auth.uid() = para);

create policy "amigo pode enviar" on mensagens for insert
  with check (auth.uid() = de and exists (
    select 1 from amizades a
    where a.status = 'aceita'
      and ((a.de = mensagens.de and a.para = mensagens.para)
        or (a.de = mensagens.para and a.para = mensagens.de))));


-- ---------- grupos e chat de grupo ----------
create policy "membros veem o grupo" on grupos for select
  using (eh_membro(id) or dono = auth.uid());
create policy "usuario cria grupo" on grupos for insert
  with check (dono = auth.uid());
create policy "dono edita o grupo" on grupos for update using (dono = auth.uid());
create policy "dono apaga o grupo" on grupos for delete using (dono = auth.uid());

create policy "membros veem a lista de membros" on grupo_membros for select
  using (eh_membro(grupo_id));

-- ATENÇÃO: o "or user_id = auth.uid()" deixa qualquer pessoa se
-- inscrever num grupo cujo id ela conheça. Ver correcoes-seguranca.sql.
create policy "dono adiciona membros" on grupo_membros for insert
  with check (exists (
    select 1 from grupos g where g.id = grupo_membros.grupo_id and g.dono = auth.uid())
    or user_id = auth.uid());

create policy "sair ou dono remove" on grupo_membros for delete
  using (user_id = auth.uid() or exists (
    select 1 from grupos g where g.id = grupo_membros.grupo_id and g.dono = auth.uid()));

create policy "membros leem o chat do grupo" on grupo_mensagens for select
  using (eh_membro(grupo_id));
create policy "membros escrevem no chat do grupo" on grupo_mensagens for insert
  with check (de = auth.uid() and eh_membro(grupo_id));


-- ---------- curtidas ----------
create policy "quem ve a obra ve as curtidas" on curtidas for select
  using (exists (
    select 1 from obras o
    where o.id = curtidas.obra_id
      and (o.user_id = auth.uid() or exists (
        select 1 from amizades a
        where a.status = 'aceita'
          and ((a.de = auth.uid() and a.para = o.user_id)
            or (a.para = auth.uid() and a.de = o.user_id))))));

create policy "amigo pode curtir" on curtidas for insert
  with check (auth.uid() = user_id and exists (
    select 1 from obras o
    join amizades a on a.status = 'aceita'
      and ((a.de = auth.uid() and a.para = o.user_id)
        or (a.para = auth.uid() and a.de = o.user_id))
    where o.id = curtidas.obra_id));

create policy "pode descurtir" on curtidas for delete using (auth.uid() = user_id);


-- ---------- leituras (histórico privado) ----------
-- Só o dono, e só ler e inserir: o histórico não se edita nem se apaga.
create policy "dono pode ver suas leituras" on leituras for select
  using (auth.uid() = user_id);
create policy "dono pode registrar leituras" on leituras for insert
  with check (auth.uid() = user_id);


-- ---------- visitas ----------
-- Só leitura pelo dono. A escrita é exclusiva das funções
-- registrar_visita / registrar_visita_share, que rodam como definer.
create policy "dono ve suas visualizacoes" on visitas for select
  using (auth.uid() = dono);


-- ---------- push_inscricoes ----------
create policy "própria inscrição: ler" on push_inscricoes for select
  using (auth.uid() = user_id);
create policy "própria inscrição: criar" on push_inscricoes for insert
  with check (auth.uid() = user_id);
create policy "própria inscrição: apagar" on push_inscricoes for delete
  using (auth.uid() = user_id);


-- ---------- storage ----------
-- Os dois baldes são de leitura pública (as imagens aparecem na
-- estante de qualquer visitante); escrita e exclusão só na pasta
-- <user_id>/ de quem está logado.
--
-- O balde "capas" tem políticas DUPLICADAS de DELETE, com nomes
-- diferentes e a mesma regra ("capas: apagar da própria pasta" e
-- "usuario apaga sua capa"). Não é falha de segurança — só sujeira.
