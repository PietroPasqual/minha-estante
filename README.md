# Minha Estante 📚

Sua estante pessoal para acompanhar mangás, manhwas, séries, animes, doramas,
filmes e livros — com capítulos, notas, tags, favoritos, amigos, grupos e chat
em tempo real. Feito com Supabase (banco + login + realtime) e publicado no Netlify.

Site no ar: https://minhaestantepessoal.netlify.app

---

## 📁 Este repositório tem duas versões do app

Estou reestruturando o projeto. As duas versões convivem aqui:

### `app-atual/` — versão em produção ✅
O app **completo e funcionando**, que está no ar hoje. Foi separado em 3 arquivos
para facilitar a manutenção (antes era tudo num `index.html` só):

```
app-atual/
├── index.html   → o HTML (≈570 linhas)
├── style.css    → todo o visual (≈2250 linhas)
└── app.js       → toda a lógica (≈3260 linhas)
```

Estes arquivos espelham a versão publicada em produção.

**Como publicar:** arraste os 3 arquivos (ou a pasta) na aba *Deploys* do Netlify.
Não precisa de build nem instalação — é HTML/CSS/JS puro.

### `app-react/` — versão nova, em migração 🚧
Reescrita em **React + Vite + Zustand**, com arquitetura modular, camada de
serviços e testes (Vitest). Já dá para **entrar, cadastrar, ver a estante nas 3
visualizações, criar/editar/excluir obras (com Desfazer)** — com o mesmo visual
do app atual. Faltam social, chat, perfil, stats e a fila offline.
Veja a tabela de status em `app-react/README.md`.

**Como rodar:**
```bash
cd app-react
npm install
npm run dev      # abre localhost:3000
```

Veja o `app-react/README.md` para detalhes e a ordem de migração.

---

## Por que duas versões?

A migração pra React é feita **feature por feature**, com calma. Enquanto isso,
o `app-atual/` continua sendo o que está no ar de verdade. Quando o `app-react/`
estiver completo, ele assume o lugar.

## Tecnologias

- **Backend:** Supabase (PostgreSQL, Auth, Storage, Realtime)
- **Hospedagem:** Netlify
- **app-atual:** HTML + CSS + JavaScript puro
- **app-react:** React 18, Vite, Zustand
