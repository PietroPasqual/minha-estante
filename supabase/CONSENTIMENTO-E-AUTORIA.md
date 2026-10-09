# Consentimento da amizade e autoria das anotações

Correções DB-1 e DB-2 da revisão de 08/10/2026. São arquivos manuais,
como os demais deste repositório. Adicionar código aqui não aplica SQL
em um projeto Supabase. Não rode `instalar.sh` contra produção.

## O que muda

- `amizades-consentimento.sql`: uma conta autenticada só insere convite
  `pendente`. Só o destinatário aceita um convite ainda pendente e sem
  bloqueio. `id`, `de`, `para` e `created_at` não podem mudar num UPDATE.
  Aceite repetido encontra zero linhas; cancelar, recusar e desfazer
  continuam sendo DELETE pelos participantes. `bloquear()` continua
  removendo a amizade. O gatilho é INVOKER, com `search_path` vazio e sem
  EXECUTE para os papéis da API.
- `notas-vinculo-dono.sql`: as escritas autenticadas exigem obra própria,
  inclusive no UPSERT. A FK `(obra_id, user_id) → obras(id, user_id)`
  protege também operações que contornam a RLS. A chave primária
  `obra_id`, o texto, a marca `publica` e o contrato do cliente permanecem.
  Excluir a obra ainda exclui sua anotação por cascade.

Não se alteram amizades já aceitas: o estado atual não permite inferir
se houve consentimento histórico. O dono do banco continua tendo poder
administrativo de inserir dados; a política de convite protege a API
autenticada. Nenhuma anotação é apagada, transferida ou corrigida por
estes arquivos.

## Aplicação manual, após revisão

1. Tenha um backup verificado e ensaie numa cópia isolada. Confira as
   dependências: `bloqueio.sql` e `notas-no-perfil.sql`, além da instalação
   de políticas já existente.
2. Revise e aplique `amizades-consentimento.sql`. O `bloqueio.sql` também
   foi atualizado para não reabrir o INSERT de amizade aceita se alguém
   reaplicá-lo. Não reaplique os retratos históricos como atualização.
3. Revise e aplique `notas-vinculo-dono.sql`. O prevoo conta associações
   sem o mesmo dono, sem devolver texto ou identificar contas. Se houver
   qualquer divergência, o arquivo aborta inteiro antes de mudar esquema
   ou dados. Trate cada divergência num procedimento separado autorizado;
   não limpe notas automaticamente para fazer a FK passar.
4. Confira no catálogo a RLS ligada, a política de INSERT pendente, o
   USING/WITH CHECK do aceite, o gatilho habilitado e a FK validada. Faça
   as provas de escrita somente no banco descartável.

Os dois patches são separados: uma divergência antiga nas notas não
impede corrigir primeiro a amizade. Ambos têm `BEGIN`/`COMMIT` e
`lock_timeout = '5s'`. A criação/validação da FK bloqueia escritas em
obras/notas durante a transação e a chave única requer um índice;
reserve uma janela compatível com o tamanho dessas tabelas. Se faltar
lock, a tentativa falha sem aplicar metade: encerre/reverta a transação
abortada no editor e tente novamente na janela aprovada. Não remova as
proteções para contornar o erro.

## Provas locais

Depois de instalar num Postgres descartável:

```bash
psql "$DB" -v ON_ERROR_STOP=1 -f supabase/instalacao/provas-consentimento-autoria.sql
cd app-react
DATABASE_URL_TESTE="$DB" npm run instalacao-limpa
```

A prova SQL termina em ROLLBACK. Exercita INSERT direto e UPSERT de
amizade aceita, troca dos quatro campos imutáveis, aceite pelo remetente
ou terceiro, duplicação nos dois sentidos, aceite repetido, bloqueio,
convite antigo bloqueado e os caminhos legítimos de convite/aceite/
cancelamento/recusa/desfazer. Nas notas, cobre reserva e reassociação
entre contas, inclusive de obra visível, UPSERT legítimo, edição,
publicação, exclusão, cascade e a FK sem depender da RLS.

O teste de instalação também reaplica os patches, repete as provas,
confere que o ROLLBACK removeu as contas sintéticas, compara dados
legítimos antes/depois da reaplicação e simula uma divergência antiga
para provar o aborto não destrutivo do prevoo. A simulação retira a FK
temporariamente **somente nesse banco descartável**; limpa as próprias
fixtures e reinstala a FK mesmo se a asserção falhar.

## Referências das regras usadas

- [Supabase: RLS e USING/WITH CHECK](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [PostgreSQL: políticas permissivas e restritivas](https://www.postgresql.org/docs/current/sql-createpolicy.html)
- [PostgreSQL: chaves estrangeiras compostas](https://www.postgresql.org/docs/current/ddl-constraints.html#DDL-CONSTRAINTS-FK)
