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

## Paridade

Tudo do `app-atual/` foi migrado, incluindo estante pública por link (`?share=`),
tela de nova senha, pastas/coleções, barra de tags, curtidas, importar obra de
amigo e sincronização em tempo real entre dispositivos.

Também migrados: upload de capa por arquivo, capítulo inicial, aviso de
mensagem não lida, convite de amigos ao criar grupo, contador de visualizações
da estante, última atividade dos amigos e persistência de aba/ordem/filtro.

Conferência feita comparando **tabelas, RPCs e chaves de armazenamento** dos
dois apps: todas as tabelas e RPCs usadas pelo `app-atual/` já são usadas aqui.

Migrados também: Guia da Estante, dicas rotativas, barra de amigos, nota por
estrelas, capítulo rápido (digitar direto no card), tiles completos na grade,
avatares dos membros nos grupos, esqueleto de carregamento e voltar ao topo.

Os modais também fecham arrastando para baixo no celular, e as anotações do
card expandem ao toque.

**Ainda não trazido:** a **extensão do Chrome**, que continua apontando para o
`app-atual/`.

## Correções recentes

- **Faltava o redirect de SPA no Netlify (`public/_redirects`):** sem ele, abrir
  um link `?share=` direto ou recarregar a página daria 404 em produção — logo,
  a estante pública não abriria para quem recebesse o link. Corrigido.
- **Service worker podia falhar em vez de degradar:** ao ficar offline sem o
  recurso em cache, retornava `undefined` (erro de rede). Agora sempre devolve
  uma resposta válida, com fallback para a raiz em navegação. Versão do cache
  subiu para `v2` (limpa o antigo no deploy).
- **Estante pública podia atualizar após sair da tela:** o carregamento por
  link agora aborta se você fechar ou trocar de `?share=` no meio (flag `vivo`
  no efeito), evitando erro de estado no React.
- **Botão "Confirmar?" de exclusão ficava preso ao navegar:** pedir a exclusão,
  trocar de aba e voltar deixava a obra marcada. Agora troca de aba/seção/pasta
  ou abrir estante de amigo cancela a confirmação pendente.
- **Chat de grupo duplicava a própria mensagem:** a mensagem enviada voltava
  pelo realtime com o id do banco e não batia com a versão otimista (id
  temporário), aparecendo duas vezes. Agora a lógica de reconciliação
  (`lib/chatMsgs.js`, com testes) troca a otimista pela oficial.

## Além do app atual

**Animações (biblioteca Motion).** Os modais entram e saem com transição
(no celular, sobem de baixo como bottom sheet e fecham ao arrastar), e os
cards deslizam para a nova posição quando você filtra ou reordena. Respeita
quem pediu menos animação no sistema. Todos os modais usam um componente
único (`components/Modal.jsx`), em vez de repetir a lógica de ESC/clique
fora/arraste em cada um.

O `app-react/` também tem uma funcionalidade que o `app-atual/` não tem:
**filtros combinados** — várias tags ao mesmo tempo (modo "todas" ⋂ ou
"qualquer uma" ⋃), cruzando com tipo de mídia, aba e nota mínima.
A lógica fica em `lib/filtros.js` como função pura, coberta por 12 testes.

### Como a paridade foi conferida

Quatro comparações automáticas entre os dois apps:
1. tabelas e RPCs do Supabase usados;
2. chaves de `localStorage`;
3. classes de CSS presentes na interface;
4. ações (`data-action`) e eventos globais.

**Diferença conhecida:** o app atual agrupa vários cliques no `+` antes de
salvar (espera ~0,45 s); o React salva a cada clique. Funciona igual, mas
faz mais requisições — vale otimizar se incomodar.

### Antes de trocar o deploy

1. Rode `npm run dev` e use o app por alguns dias com sua conta real.
2. Confira as regras de RLS no chat e na estante de amigos.
3. No Netlify, mude a *base directory* para `app-react`, com build
   `npm run build` e publish `dist`.

Enquanto isso, o `app-atual/` continua sendo o que está no ar.
