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

**Conferido em 02/09/2026**, pelos logs de borda do projeto: 9 POST com
status 200, nenhum 401, nenhum 400 e nenhum 429. Ou seja, o `verify_jwt`
não barrou ninguém, a lista fechada de rotas aceitou os caminhos que o
app manda de verdade, e o limite não disparou.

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

**Conferido em 02/09/2026**, com o app real e com os logs de borda:

| função | POST | status | tempo médio |
|---|---|---|---|
| `buscar-mangadex` | 9 | 200 | 1132 ms |
| `buscar-mangaupdates` | 4 | 200 | 2356 ms |
| `buscar-tmdb` | 5 | 200 | 884 ms |

Nenhum 401, 400 ou 429 em nenhuma das três, e os `OPTIONS` do preflight
também respondem 200.

Uma observação que sai daí: a `buscar-mangaupdates` leva **2,4 s** em
média, quase o triplo da `buscar-tmdb`. É esperado — ela faz duas
chamadas em sequência à API de fora (busca e depois detalhe, porque só o
detalhe traz `latest_chapter`). Não é defeito, mas é a fonte mais lenta
da lista de sugestões, e o cache de 30 min que entrou com esta versão
existe justamente para isso.

## 3. O aviso de capítulo novo — NÃO EXISTE, em nenhuma ponta

Conferido no projeto em 02/09/2026, e o resultado desmonta o que estava
escrito aqui antes:

| | estado |
|---|---|
| `avisar-capitulos` publicada | **não** — só as três de busca existem |
| `pg_cron` instalado | **não** — a tabela `cron.job` não existe |
| Segredos no Vault | **zero** |
| `push_inscricoes` | **0 linhas** — ninguém inscrito |

Ou seja: não há função, não há agendamento, não há segredo e não há
ninguém para avisar. O recurso não está degradado; ele nunca foi ligado.

**Recomendação: não montar agora.** Instalar o `pg_cron`, guardar segredo
e publicar a função entregaria uma engrenagem girando no vácuo — e o
`pg_cron` é uma extensão a mais rodando no banco sem servir a ninguém. O
lugar disso é o dia em que o app oferecer a inscrição de verdade.

Quando esse dia chegar, a ordem é: `CRON_SECRET` (só por
`npx supabase secrets set` ou pelo painel — não há ferramenta de segredo
no MCP), depois a função, depois o agendamento pelo bloco do
`supabase/README-push.md`.

## 4. ~~Girar a service-role key~~ — o motivo que eu dei era falso

**Correção.** Eu escrevi aqui, no #208 e em várias mensagens que o
agendamento do cron colava a service-role key **em texto puro** na tabela
`cron.job`, e que por isso ela devia ser considerada exposta.

Isso não é verdade neste projeto: **não existe `cron.job`**, porque o
`pg_cron` não está instalado (ver item 3). Não há comando guardado com
chave nenhuma. Foi um achado da auditoria que eu repeti sem conferir — o
mesmo erro da `buscar-mangadex`.

O que **não** dá para descartar daqui: se o cron já existiu e foi
removido, a chave pode ter estado exposta em algum momento. Não há como
saber pelo estado atual.

Girar a chave continua sendo boa higiene, e é decisão sua — só deixou de
ser urgente, e agora está aqui pelo motivo certo. É pelo painel:
**Settings → API**; não há ferramenta para isso.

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

---

## 10. Números do projeto, para calibrar o resto

Medido em 02/09/2026: **28 perfis, 886 obras, 26 tabelas.**

Vale contra o que escrevi nos blocos de escala. Quando o comentário do
`socialService.js` diz "30 amigos de 200 obras dão 6.000 linhas", isso é
projeção — não medição daqui. Os defeitos de escala são reais na forma
(a consulta cresce com o tamanho das estantes dos outros, que ninguém
controla), e hoje são pequenos. Consertar antes de doer continua certo;
tratá-los como incêndio, não.
