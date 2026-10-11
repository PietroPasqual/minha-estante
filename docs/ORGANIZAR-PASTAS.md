# Organização das pastas

Dentro de uma pasta, **Organizar** permite destacar até três obras para o leque de capas. A aparência original das pastas é preservada na lista e na grade. **Automático** volta à escolha padrão; se você destacar menos de três obras, as demais completam a pilha. A ordem de leitura é ajustada pelos botões de subir/descer, também acessíveis por teclado. **Restaurar A–Z** remove a sequência manual. Cancelar descarta o rascunho.

No modo de seleção da estante, **Mover para pasta** transfere as obras marcadas para uma pasta existente ou para **Sem pasta**. A pasta esvaziada permanece disponível. Se a gravação falhar, o diálogo mantém o destino e a seleção para tentar novamente.

## Persistência e compatibilidade

A associação continua em `obras.serie`, com os nomes exatos existentes. `colecoes.capas_obras` guarda as obras em destaque; `colecoes.ordem_obras` guarda a sequência de leitura. As duas escolhas são independentes. IDs removidos são ignorados; novas obras entram no fim, em ordem alfabética. Obras arquivadas não aparecem no editor, mas sua sequência relativa é preservada.

Os links compartilhados e as listas do perfil respeitam a ordem manual. A prévia no perfil prioriza as obras escolhidas para as capas. Visibilidade, tokens de compartilhamento, progresso, notas e favoritos são preservados.

A movimentação usa `mover_obras_pasta`, uma transação com `SECURITY INVOKER`, RLS e identidade obtida de `auth.uid()`. O retorno JSONB evita truncar confirmações em lotes com mais de 1.000 obras.

## Banco e publicação

Aplicar, na ordem, `supabase/migrations/20261011190524_organizar_pastas.sql` e `supabase/migrations/20261011193156_capas_empilhadas_das_pastas.sql` antes de publicar o app desta versão. As migrações adicionam campos com padrões compatíveis com a versão anterior; não renomeia pastas nem regrava obras. A instalação limpa inclui as migrações em `supabase/instalacao/ordem.txt`.

Aplicadas no projeto Supabase do Estanty em 11/10/2026. Verificados os campos, a RLS de `colecoes`/`obras` e a nova função: invoker, `search_path` vazio, execução permitida somente para contas autenticadas entre os papéis do navegador. O comparativo dos advisors não apresentou novos alertas. Permanecem os avisos anteriores sobre [funções públicas com privilégios próprios](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable) e [proteção de senhas vazadas](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection), fora do escopo desta alteração.

Para validar num Postgres descartável depois da instalação:

```bash
psql "$DATABASE_URL_TESTE" -v ON_ERROR_STOP=1 -f supabase/instalacao/provas-organizar-pastas.sql
```

As provas cobrem ordem pública, capa, pasta privada, arquivo, isolamento entre contas, destinos inválidos, retirada da pasta, preservação de progresso e lote de 1.001 obras. Todos os dados de teste revertem no final.

## Capturas

- [Celular, tema escuro](telas/pastas-organizar-celular.png)
- [Desktop, tema claro](telas/pastas-organizar-desktop.png)
- [Movimentação no celular](telas/pastas-mover-celular.png)

- [Leque na lista](telas/pastas-leque-lista.png)
- [Leque na grade](telas/pastas-leque-grade.png)
