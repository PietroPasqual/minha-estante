# App Atual (em produção)

Esta é a versão **completa e funcional** do Minha Estante, que está no ar.
Foi separada em 3 arquivos para facilitar a manutenção.

> **Mantendo sincronizado:** estes 3 arquivos são a separação do `index.html`
> que está publicado. Se você editar o app pelo arquivo único, regere-os
> (extraia o `<style>` para `style.css` e o script principal para `app.js`,
> trocando-os por `<link>` e `<script src>`). O script curto do tema e o do
> Service Worker devem continuar inline.

## Arquivos

- **index.html** — estrutura da página. Carrega o `style.css` e o `app.js`.
  Contém um pequeno script inline no `<head>` que aplica o tema (claro/escuro)
  antes da página pintar, para evitar "flash" de tema errado.
- **style.css** — todo o CSS (~2000 linhas), incluindo o suporte a tema claro/escuro
  via variáveis CSS e as media queries para celular.
- **app.js** — toda a lógica (~2800 linhas): login, CRUD de obras, abas, busca,
  filtros, estatísticas, amigos, grupos, chat em tempo real, etc.

## Como publicar no Netlify

Não precisa de build. É só arrastar a **pasta inteira** (ou os 3 arquivos juntos)
na aba *Deploys* do Netlify. Eles precisam ficar na mesma pasta, porque o
`index.html` referencia `style.css` e `app.js` por caminho relativo.

## Configuração do Supabase

As credenciais estão no topo do `app.js`:

```js
const SUPABASE_URL = "https://...supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_...";
```

> A chave `anon`/`publishable` é feita para ser pública (fica exposta no navegador
> em qualquer app web). A segurança de verdade vem das **RLS policies** no Supabase.

## Observação sobre o Supabase gratuito

O projeto no plano gratuito do Supabase **pausa após 7 dias sem uso**. Se o app
parar de carregar dados, entre no painel do Supabase e clique em *Restore/Resume*.
