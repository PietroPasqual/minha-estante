# O que está parado, e esperando o quê

Um lugar só para o que a auditoria produziu e **não** pode ser concluído
por mim: publicação de Edge Function, segredo, rotação de chave e as
decisões de produto. Cada item diz o que trava, o comando exato quando há
um, e o que acontece se ficar como está.

Atualizado em 2026-09-02.

---

## 1. ~~Publicar a `buscar-mangadex`~~ — FEITO em 02/09/2026

Publicada pelo MCP do Supabase: versão 5, `verify_jwt: true`, com a lista
fechada de rotas, limite de 60/min e cache de 10 min.

**E aqui cabe uma correção.** Eu escrevi, aqui e no #208, que publicá-la
era pré-requisito do merge — que sem isso a busca de mangá pararia.
**Estava errado.** Ela já estava publicada desde antes (versão 4), e o
merge não quebraria nada. Repeti a afirmação várias vezes sem ter olhado.

O que o deploy resolveu de verdade é pior do que o que eu descrevia. A
versão que estava no ar:

- `verify_jwt: false` — qualquer um chamava, sem login;
- `Access-Control-Allow-Origin: *` — qualquer site da internet podia usá-la
  como proxy de MangaDex, gastando a cota de Edge Function do projeto;
- `path` livre, só exigindo começar com `/` — repassava qualquer rota da
  API, não as três que o app usa;
- sem limite de chamadas e sem cache;
- devolvia `detalhe: String(e)`, o erro cru.

O #208 continua aberto para revisão, mas **não está mais travado por isto**.

**Falta conferir na mão:** esta sessão não consegue chamar o domínio do
projeto (o proxy bloqueia), então a função não foi exercitada de ponta a
ponta. Abrir o app e buscar um mangá confirma. Se algo der errado, o app
em produção ainda tem os proxies públicos como reserva — eles só saem
quando o #208 for mergeado, e é por isso que esta era a ordem certa.

## 2. ~~Republicar as duas outras buscas, agora com JWT~~ — FEITO em 02/09/2026

`buscar-mangaupdates` (versão 6) e `buscar-tmdb` (versão 4), as duas com
`verify_jwt: true`, limite por chamador, cache, tamanho de corpo limitado
e erro sem entranhas.

As três funções de catálogo estão agora assim:

| função | versão | verify_jwt |
|---|---|---|
| `buscar-mangadex` | 5 | ✅ true |
| `buscar-mangaupdates` | 6 | ✅ true |
| `buscar-tmdb` | 4 | ✅ true |

Antes de publicar, conferi que as duas devolvem **exatamente as mesmas
chaves** que as versões que estavam no ar (`title`, `latest_chapter`,
`completed`, `status`, `image`, `year`, `type` na MangaUpdates; e a lista
inteira de campos do TMDB, `resultados` incluso), e que a `buscar-tmdb`
continua lendo o mesmo segredo `TMDB_KEY` — se o nome tivesse mudado, a
busca de série e filme pararia calada.

**Falta conferir na mão**, pelo mesmo motivo do item 1: esta sessão não
alcança o domínio do projeto. Abrir o formulário de nova obra e buscar
uma série e um mangá confirma as duas.

Se algo tiver quebrado, o rollback é republicar a versão anterior:
`git revert` do commit correspondente no #208 e `functions deploy`.

## 3. O aviso de capítulo novo

```bash
npx supabase secrets set CRON_SECRET=$(openssl rand -base64 32)
npx supabase functions deploy avisar-capitulos
```

Depois, reagendar o cron pelo bloco novo do `supabase/README-push.md`
(Vault + chave `anon`).

**O que isso conserta.** Hoje qualquer pessoa logada dispara a varredura
completa; ela roda por APARELHO e não por conta (quem usa celular e PC faz
o trabalho duas vezes e recebe o aviso uma só); e o `last_chapter` é
gravado **antes** de o push sair, então um envio que falhe perde o aviso
para sempre.

## 4. Girar a service-role key

Painel → Settings → API.

O agendamento atual do cron cola a service-role key **em texto puro** na
tabela `cron.job`. Ela é a chave que ignora RLS e abre o banco inteiro:
vale tratá-la como exposta. Fazer isto **depois** do item 3, senão o cron
atual para antes de haver o novo.

---

## 5. Duas decisões de produto — `supabase/EXCLUSAO-DE-CONTA.md`

O plano de excluir conta está escrito e medido, e para em duas perguntas
que não são minhas (seção 4 daquele arquivo):

1. **A capa que um amigo copiou** aponta para o arquivo de quem está
   saindo. Apagar quebra a capa na estante do amigo; manter deixa arquivo
   de uma conta que não existe mais.
2. **A denúncia feita por quem apagou a conta** — sumir com ela apaga o
   histórico de moderação; manter guarda o vínculo com alguém que pediu
   para sair.

## 6. Uma decisão de arquitetura — a Trilha

A estante inteira de cada amigo continua descendo a cada início de sessão
(`obrasDeVarios`). Não dá para carregar sob demanda porque a aba "Trilha"
mostra a contagem de obras em comum, e essa contagem só existe depois de
baixar as estantes — carregar depois faria a aba voltar a mostrar "0",
que é um defeito já corrigido antes (está escrito no `TabsSocial.jsx`).

A saída é comparar no banco, e aí a pergunta é **como casar as obras**:

- **por nome normalizado** — cobre tudo, mas replicar em SQL o
  `normalizar` do JS pode fazer o número da aba divergir da lista de
  dentro;
- **por `midia_id`** — é igualdade de verdade, sem adivinhação, mas obra
  sem vínculo com o catálogo fica de fora da Trilha.

---

## 7. Ligar a proteção contra senha vazada

Painel → Authentication. O Supabase confere a senha contra a base do
HaveIBeenPwned e recusa a que já apareceu em vazamento. Está desligada —
apontado pelo advisor de segurança do próprio painel.

É um botão, não muda dado nenhum, e só vale para senha NOVA: quem já tem
conta não é obrigado a trocar.

## 8. Um defeito conhecido, sem correção ainda

A comparação de notas com os amigos **nunca aparece**. O `NotasCard` faz
`mediaEDesvio(obrasAmigos)`, que lê `o.rating` — e o `obrasDeVarios` não
pede a coluna `rating`. Dá `media: null`, o `contraAmigos` devolve `null`
e a linha some. Não é número errado: é uma comparação que nunca é
desenhada.

Não foi corrigido porque a correção óbvia (pedir mais uma coluna) anda na
direção contrária do item 6. Serví-la pelo `resumo_dos_amigos` resolve as
duas, e é SQL novo.

---

## 9. Duas coisas que os advisors mostraram e NÃO são defeito

- **As duas tabelas de backup com RLS ligada e zero políticas**
  (`leituras_invalidas_backup`, `obras_capitulo_invalido_backup`) estão
  exatamente como devem: RLS ligada sem política nenhuma significa que
  ninguém além do `service_role` lê. Era o objetivo ao guardá-las.
- **A extensão `unaccent` no schema `public`** é aviso de organização, não
  de segurança. Ela interessa por outro motivo: **existe**, o que abre a
  porta de casar nomes de obra no banco — que é justamente a decisão da
  Trilha, no item 6.
