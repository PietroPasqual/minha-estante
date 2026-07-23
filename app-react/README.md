# Minha Estante — versão React + Vite

Migração do app (antes um `index.html` único) para arquitetura modular:
React + Vite + Zustand + camada de serviços + testes com Vitest.

## Rodar

```bash
npm install     # primeira vez
npm run dev     # localhost:3000
npm run test    # testes
npm run build   # gera dist/ para publicar
```

Deploy no Netlify: **build** `npm run build`, **publish** `dist`.

## Status da migração

| Área | Situação |
|---|---|
| Login, cadastro, recuperar senha | ✅ migrado |
| Sessão e carregamento da estante | ✅ migrado |
| Cabeçalho, abas, busca, filtros, ordenação | ✅ migrado |
| Card completo (status, favorito, +/−, progresso, selos, tags) | ✅ migrado |
| 3 visualizações (lista, grade, compacta) | ✅ migrado |
| Nova obra / editar (com "mais detalhes") | ✅ migrado |
| Excluir com confirmação + Desfazer | ✅ migrado |
| Design completo (CSS espelhado do app atual, dark mode) | ✅ migrado |
| Ícones SVG como componentes | ✅ migrado |
| Amigos (convite por @nick, aceitar/recusar) | ✅ migrado |
| Grupos (criar, listar, sair/excluir) | ✅ migrado |
| Ver estante de amigo (leitura) | ✅ migrado |
| Trilha (comparar capítulos com amigos) | ✅ migrado |
| Chat 1-a-1 e de grupo (tempo real) | ✅ migrado |
| Perfil, @nick, senha, tema, estante pública | ✅ migrado |
| Stats + gráfico semanal | ✅ migrado |
| 44 conquistas | ✅ migrado |
| Estante Wrapped | ✅ migrado |
| Roleta (sortear o que ler) | ✅ migrado |
| Backup (exportar/importar) | ✅ migrado |
| Meta semanal | ✅ migrado |
| Busca de capítulos + capa automática | ✅ migrado |
| Fila de sincronização offline | ✅ migrado |

## Estrutura

```
src/
├── main.jsx            entrada
├── App.jsx             decide entre login e app
├── pages/HomePage.jsx  compõe a tela principal
├── features/
│   ├── auth/           tela de entrada
│   ├── estante/        lista, toolbar, formulário de obra
│   ├── social/         (placeholder)
│   ├── chat/           (placeholder)
│   └── perfil/         (placeholder)
├── components/         Card, Tabs, Masthead, BottomNav, Toast, Icons
├── services/           toda a conversa com o Supabase
├── store/useStore.js   estado global (Zustand) + testes
├── hooks/useAuth.js    sessão
├── lib/                supabase, helpers + testes
└── styles/index.css    CSS espelhado do app atual
```

## Paridade alcançada 🎉

Todas as funcionalidades do `app-atual/` foram migradas. O que ainda difere:

- **Extensão do Chrome** e **estante pública por link** (`?share=`) continuam
  atendidas pelo `app-atual/`, que segue publicado.
- **Guia da Estante** e **dicas rotativas** não foram trazidos (conteúdo, não lógica).

### Antes de trocar o deploy

1. Rode `npm run dev` e use o app por alguns dias com sua conta real.
2. Confira as regras de RLS no chat e na estante de amigos.
3. No Netlify, mude a *base directory* para `app-react`, com build
   `npm run build` e publish `dist`.

Enquanto isso, o `app-atual/` continua sendo o que está no ar.
