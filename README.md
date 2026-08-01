# Minha Estante 📚

Sua estante pessoal para acompanhar mangás, manhwas, séries, animes, doramas,
filmes e livros — com capítulos, notas, tags, favoritos, amigos, grupos e chat
em tempo real.

Site no ar: https://minhaestantepessoal.netlify.app

---

## O que tem neste repositório

```
app-react/     o app  ← é isto que está no ar
supabase/      SQL de configuração do banco e do storage
legacy/        a primeira versão, congelada (não é usada)
```

## Rodar na sua máquina

```bash
cd app-react
npm install
cp .env.example .env     # e preencha com as chaves do seu projeto Supabase
npm run dev              # abre em localhost:3000
```

Sem o `.env` o app sobe, mas nenhuma requisição chega ao banco — o console
diz o que falta. As chaves ficam em `app-react/.env`, que **não vai para o
git**; o `.env.example`, versionado, mostra os nomes sem os valores.

## Testes

```bash
cd app-react
npm test           # roda uma vez
npm run test:ui    # com interface
```

São 370+ testes em Vitest, cobrindo a lógica pura (`lib/`), a camada de dados
(`services/`), o estado global (`store/`) e as telas críticas.

## Publicar

O Netlify constrói a partir do repositório:

| Campo | Valor |
|---|---|
| Base directory | `app-react` |
| Build command | `npm run build` |
| Publish directory | `app-react/dist` |
| Variáveis de ambiente | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` |

As duas variáveis precisam existir no painel do Netlify (*Site settings ›
Environment variables*). O Vite as embute no JavaScript **no momento do
build**, então mudar uma delas exige um novo deploy — não basta salvar no
painel.

> A `anon key` é pública por natureza: ela viaja no JavaScript para o
> navegador de todo visitante, em qualquer configuração. Quem protege os
> dados é a RLS do banco, não o sigilo da chave. Tirá-la do código serve
> para poder apontar para um projeto de testes sem editar arquivo.

## Tecnologias

- **App:** React 18, Vite, Zustand, Motion
- **Backend:** Supabase (PostgreSQL, Auth, Storage, Realtime)
- **Testes:** Vitest + Testing Library
- **Hospedagem:** Netlify

## Banco de dados

O `supabase/` guarda o SQL de configuração que dá para rodar no editor do
painel:

- `perfil-avatar-setup.sql` — coluna de foto/bio e o balde `avatars`
- `push-setup.sql` — tabela de inscrições e a função de aviso
- `limpar-storage.sql` — faxina de fotos órfãs e a política de exclusão de capas

> **Aviso:** as políticas RLS das tabelas principais (`obras`, `perfis`,
> `amizades`, `mensagens`, `grupos`, `curtidas`, `leituras`, `visitas`) existem
> só no painel do Supabase, não neste repositório. Isso significa que ninguém
> consegue revisar nem recriar as regras de acesso a partir do código. Vale
> exportar (`select * from pg_policies where schemaname = 'public'`) e
> versionar aqui.

## Extensão do Chrome

A extensão **não faz parte deste repositório** e não foi atualizada junto com a
migração. O que ela precisa saber:

| O que ela pode usar | Mudou com o React? |
|---|---|
| Endereço do site | **Não** — mesmo domínio no Netlify |
| Projeto e chaves do Supabase | **Não** — mesmo projeto, mesma anon key |
| Chave da sessão no `localStorage` (`sb-<ref>-auth-token`) | **Não** — mesmo cliente `supabase-js` |
| Chaves de preferência (`estante:tab`, `estante:view`, `meta:alvo`…) | **Não** — os mesmos nomes |
| Link de estante pública (`?share=<id>`) | **Não** — continua igual |
| **HTML da página** (classes, ids, ordem dos elementos) | **Sim, completamente** |

Ou seja: se a extensão fala com o Supabase ou lê o `localStorage`, ela continua
funcionando. Se ela **lê ou injeta coisas na página** (`querySelector`,
*content script* mexendo no DOM), aí quebra — o HTML agora é gerado pelo React e
não tem relação com o do `legacy/app-atual/index.html`.

Duas chaves novas que o app antigo não tinha, caso sejam úteis para ela:
`sync:fila` (escritas guardadas offline) e `cache:obras:<user_id>` (cópia local
da estante).
