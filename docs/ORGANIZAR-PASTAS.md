# Organização das pastas

Dentro de uma pasta, **Organizar** permite usar a capa de uma de suas obras, colar um link de imagem ou voltar à capa padrão. A ordem de leitura é ajustada pelos botões de subir/descer, também acessíveis por teclado. **Restaurar A–Z** remove a sequência manual. Cancelar descarta o rascunho.

No modo de seleção da estante, **Mover para pasta** transfere as obras marcadas para uma pasta existente ou para **Sem pasta**. A pasta esvaziada permanece disponível. Se a gravação falhar, o diálogo mantém o destino e a seleção para tentar novamente.

## Persistência e compatibilidade

A associação continua em `obras.serie`, com os nomes exatos existentes. `colecoes.capa_url` e `colecoes.ordem_obras` guardam as preferências. IDs removidos são ignorados; novas obras entram no fim, em ordem alfabética. Obras arquivadas não aparecem no editor, mas sua sequência relativa é preservada.

Os links compartilhados e as listas do perfil respeitam a ordem manual. A prévia no perfil usa a capa escolhida. Visibilidade, tokens de compartilhamento, progresso, notas e favoritos são preservados.

A movimentação usa `mover_obras_pasta`, uma transação com `SECURITY INVOKER`, RLS e identidade obtida de `auth.uid()`. O retorno JSONB evita truncar confirmações em lotes com mais de 1.000 obras.

## Banco e publicação

Aplicar `supabase/migrations/20261011190524_organizar_pastas.sql` antes de publicar o app desta versão. A migração adiciona campos com padrões compatíveis com a versão anterior; não renomeia pastas nem regrava obras. A instalação limpa inclui a migração em `supabase/instalacao/ordem.txt`.

Aplicada no projeto Supabase do Estanty em 11/10/2026. Verificados os campos, a RLS de `colecoes`/`obras` e a nova função: invoker, `search_path` vazio, execução permitida somente para contas autenticadas entre os papéis do navegador. O comparativo dos advisors não apresentou novos alertas. Permanecem os avisos anteriores sobre [funções públicas com privilégios próprios](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable) e [proteção de senhas vazadas](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection), fora do escopo desta alteração.

Para validar num Postgres descartável depois da instalação:

```bash
psql "$DATABASE_URL_TESTE" -v ON_ERROR_STOP=1 -f supabase/instalacao/provas-organizar-pastas.sql
```

As provas cobrem ordem pública, capa, pasta privada, arquivo, isolamento entre contas, destinos inválidos, retirada da pasta, preservação de progresso e lote de 1.001 obras. Todos os dados de teste revertem no final.

## Capturas

- [Celular, tema claro](telas/pastas-organizar-celular.png)
- [Desktop, tema escuro](telas/pastas-organizar-desktop.png)
- [Movimentação no celular](telas/pastas-mover-celular.png)
