# O que está parado, e esperando o quê

Um lugar só para o que a auditoria produziu e **não** pode ser concluído
por mim: publicação de Edge Function, segredo, rotação de chave e as
decisões de produto. Cada item diz o que trava, o comando exato quando há
um, e o que acontece se ficar como está.

Atualizado em 2026-09-03.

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

## 5. ~~Duas decisões de produto~~ — TOMADAS em 03/09/2026

As duas da seção 4 do `supabase/EXCLUSAO-DE-CONTA.md`, decididas e
escritas lá:

- **A capa que um amigo copiou:** aceita-se a imagem quebrada, e a capa
  vira `null` na obra dele. A obra continua inteira — sai só a capa, e
  ela volta com um toque em "buscar capa". Fica registrado que isso
  significa **gravar na estante de outra pessoa** por um ato de um
  terceiro: é deliberado, não é efeito colateral.
- **A denúncia de quem apagou a conta:** ela fica, e o `denunciante_id`
  vira nulo (idem `alvo_dono_id` nas denúncias contra ela). O registro de
  moderação sobrevive, a ligação com a pessoa não.
  **Atenção:** `denunciante_id` é `not null` hoje — conferido no banco.
  Do jeito que está, o `update` estoura. O primeiro passo da
  implementação é um `alter ... drop not null`, que está escrito no
  documento e **não foi rodado**.

Com isso o plano de exclusão de conta deixa de depender de decisão e
passa a depender só de trabalho.

## 6. A Trilha — NÃO é decisão, e a medição explica

Eu tinha registrado aqui uma escolha: casar as obras da Trilha **por nome
normalizado** ou **por `midia_id`**. Fui medir antes de pedir a decisão, e
ela se dissolveu:

```
obras no total                886
com midia_id                   90   (10%)
sem vínculo com o catálogo    796
```

Casar por `midia_id` deixaria **90% do acervo fora da Trilha**. A opção
que eu apresentei como "exata, sem adivinhação" é hoje inutilizável — eu
ofereci uma escolha sem ter olhado se as duas pontas existiam.

Sobra o nome normalizado, que é exatamente o que o código já faz em JS.

**E levar isso para o banco também não se justifica agora.** São 28
perfis e 34 obras por pessoa em média: a consulta que "não escala" move
algumas centenas de linhas. O defeito é real na forma — cresce com o
tamanho das estantes dos outros, que ninguém controla — e pequeno hoje.

Isto muda sozinho: toda obra adicionada pela busca do catálogo já nasce
com `midia_id`. Quando a cobertura subir, a comparação por identidade
passa a valer, e aí sim vale mover para o banco.

## 7. Ligar a proteção contra senha vazada

Painel → Authentication. O Supabase confere a senha contra a base do
HaveIBeenPwned e recusa a que já apareceu em vazamento. Está desligada —
apontado pelo advisor de segurança do próprio painel.

É um botão, não muda dado nenhum, e só vale para senha NOVA: quem já tem
conta não é obrigado a trocar.

## 8. ~~Um defeito conhecido~~ — CORRIGIDO em 02/09/2026 (#219)

A comparação de notas com os amigos **nunca aparecia**. O `NotasCard` faz
`mediaEDesvio(obrasAmigos)`, que lê `o.rating` — e o `obrasDeVarios` não
pedia a coluna. Dava `media: null`, o `contraAmigos` devolvia `null` e a
linha nunca era desenhada.

Eu tinha escrito aqui que não corrigiria porque "pedir mais uma coluna
anda na direção contrária do item 6". Esse argumento caiu junto com o
item 6: as estantes descem de qualquer forma, e nesta escala uma coluna
`numeric` a mais não é o problema. Servir pelo `resumo_dos_amigos` seria
um segundo caminho para um dado que já está no navegador.

`rating` entrou na consulta, e não abre nada novo — ele já está em
`COLUNAS_VISIVEIS`, ou seja, a nota do amigo já aparecia ao abrir a
estante dele.

## 9. Duas coisas que os advisors mostraram e NÃO são defeito

- **As duas tabelas de backup com RLS ligada e zero políticas**
  (`leituras_invalidas_backup`, `obras_capitulo_invalido_backup`) estão
  exatamente como devem: RLS ligada sem política nenhuma significa que
  ninguém além do `service_role` lê. Era o objetivo ao guardá-las.
- **A extensão `unaccent` no schema `public`** é aviso de organização, não
  de segurança. Ela interessa por outro motivo: **existe**, o que abre a
  porta de casar nomes de obra no banco — que é justamente a decisão da
  Trilha, no item 6.


## 11. Os índices das chaves estrangeiras — de propósito NÃO criados

O advisor de desempenho aponta **8 chaves estrangeiras sem índice**:

| tabela | chave | linhas hoje |
|---|---|---|
| `atividades` | `colecao`, `midia_id`, `obra_id` | 87 |
| `comentarios` | `user_id` | 4 |
| `curtidas` | `user_id` | — |
| `grupo_mensagens` | `de` | 0 |
| `grupos` | `dono` | — |
| `obras` | `compartilhada_de` | 886 |

**Não foram criados, e a razão está medida.** Nessas contagens o
planejador prefere varredura sequencial; um índice novo seria custo de
escrita e disco sem uso. E há prova de que o projeto já indexa demais
para o próprio tamanho: o mesmo advisor lista **15 índices que nunca
foram usados**, incluindo o `obras_user_updated_idx`, na maior tabela.
Criar mais oito faria 23.

**Quando isso muda:** no dia em que a exclusão de conta existir. Apagar
o usuário do Auth cascateia por `curtidas_user_id_fkey`,
`comentarios_user_id_fkey`, `grupo_mensagens_de_fkey` e
`grupos_dono_fkey` — e cascata sem índice é varredura completa em cada
tabela. Aí eles deixam de ser otimização e viram requisito. Está
anotado aqui, e não numa migração, porque a hora é junto da função de
exclusão.

Os 15 índices sem uso também **não** foram removidos: apagar índice é
destrutivo, e "sem uso" é medido desde a última reinicialização das
estatísticas — pode estar dizendo menos do que parece.

---

## 10. Números do projeto, para calibrar o resto

Medido em 02/09/2026: **28 perfis, 886 obras, 26 tabelas.**

Vale contra o que escrevi nos blocos de escala. Quando o comentário do
`socialService.js` diz "30 amigos de 200 obras dão 6.000 linhas", isso é
projeção — não medição daqui. Os defeitos de escala são reais na forma
(a consulta cresce com o tamanho das estantes dos outros, que ninguém
controla), e hoje são pequenos. Consertar antes de doer continua certo;
tratá-los como incêndio, não.
