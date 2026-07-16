# Minha Estante — versão React + Vite

Reestruturação do app (antes um único `index.html`) para uma arquitetura
modular com React, Vite, Zustand e camada de serviços.

## Como rodar

Precisa do **Node.js** (https://nodejs.org — versão LTS).

```bash
npm install       # instala dependências (primeira vez)
npm run dev       # desenvolvimento (localhost:3000)
npm run build     # gera dist/ para publicar
npm run test      # roda os testes automatizados
```

## Deploy no Netlify

Automático via GitHub: *Add new site → Import from GitHub*.
- **Build command:** `npm run build`
- **Publish directory:** `dist`

## Arquitetura

```
src/
├── main.jsx            ponto de entrada
├── App.jsx             raiz: auth + layout (FAB, bottom nav)
│
├── pages/              TELAS INTEIRAS (compõem features)
│   └── HomePage.jsx
│
├── features/           BLOCOS por área de negócio
│   ├── estante/        lista + toolbar  ✅
│   ├── social/         amigos, grupos   🚧
│   ├── chat/           chat realtime    🚧
│   └── perfil/         perfil, nick     🚧
│
├── components/         PEÇAS reutilizáveis
│   ├── Card.jsx
│   ├── Masthead.jsx
│   ├── Tabs.jsx
│   └── BottomNav.jsx
│
├── services/           COMUNICAÇÃO com o Supabase (isolada)
│   ├── estanteService.js
│   ├── authService.js
│   └── perfilService.js
│
├── store/              ESTADO GLOBAL (Zustand)
│   ├── useStore.js
│   └── useStore.test.js
│
├── hooks/              lógica reutilizável (useAuth)
├── lib/                supabase (cliente) + helpers + testes
├── assets/             recursos visuais importados no código
└── styles/             CSS global
```

## Conceitos da arquitetura

- **pages/ vs features/vs components/**: `pages` são telas (compõem tudo),
  `features` são blocos por área (estante, social...), `components` são peças
  reutilizáveis (Card, Tabs).
- **services/**: TODA conversa com o Supabase fica aqui. Os componentes e o
  store chamam essas funções — nunca o `sb` diretamente. Facilita manutenção e testes.
- **store/**: estado global com Zustand (substitui as ~79 variáveis globais soltas
  do app antigo).

## Testes

Rode `npm run test`. Há testes para os helpers (`lib/helpers.test.js`) e para o
store (`store/useStore.test.js`). Use-os como modelo ao migrar novas features.

## O que falta migrar

`features/social`, `features/chat`, `features/perfil`, modal de Nova Obra,
estatísticas e roleta. Migre uma de cada vez, testando com `npm run dev`.
Veja a ordem sugerida no histórico do projeto.

## Próximo passo opcional: TypeScript

O Vite suporta `.tsx`/`.ts` nativamente. Migrar pra TypeScript ajudaria a tipar
os dados que vêm do Supabase (Obra, Perfil, Mensagem) e pegar erros antes de rodar.
