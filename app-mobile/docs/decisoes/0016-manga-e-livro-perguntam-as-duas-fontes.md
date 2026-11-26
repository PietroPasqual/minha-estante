# 0016 — Mangá e livro perguntam às duas fontes e juntam

Data: 2026-09-12
Situação: aceita

## Contexto

Era cascata na web: `if (doMangaDex.length) return doMangaDex`. Se o MangaDex
respondesse qualquer coisa, o AniList nunca era consultado — e a lista ficava
com os defeitos do MangaDex mesmo quando o AniList sabia responder melhor.

Medido lá, nas duas telas do mesmo termo: "Solo leveling" como **mangá** dava
capa de aviso, "sem contagem" em 3 de 4 e nota nenhuma; o mesmo termo como
**livro** dava capa de verdade, 201 capítulos e nota 8,4. A diferença não era
o acervo — era que a busca de livro consultava o AniList e a de mangá não
chegava lá.

## Decisão

Mangá pergunta ao MangaDex **e** ao AniList; livro pergunta à Open Library
**e** ao AniList. As duas em **paralelo**, não em sequência: são serviços
diferentes, uma não depende da resposta da outra, e em série a espera seria a
soma.

A ordem na mescla é a ordem de preferência, e a preferida entra primeiro:

- **mangá:** MangaDex primeiro — o título dele é o que a pessoa reconhece em
  manhwa e manhua;
- **livro:** Open Library primeiro — em livro é o título dela que a pessoa
  reconhece.

O que a outra fonte tem de melhor entra **campo a campo**: quem tem dado
ganha de quem não tem, o `total` é o **maior** dos dois (o MangaDex costuma
trazer 0, e quando os dois trazem o maior é o mais atualizado), a nota só
existe no AniList, e os ids **se somam** — é isso que faz a obra ser
reconhecida na próxima busca.

## Três detalhes que não são detalhe

**A capa do MangaDex não serve fora do MangaDex.** O `uploads.mangadex.org`
responde com um cartão escrito "You can read the at MANGADEX" quando a
imagem é pedida de outro domínio: a requisição dá certo, a imagem carrega, e
o que aparece na lista é um aviso no lugar de toda capa. Não dá para
descobrir isso pelo status HTTP — só olhando o pixel —, então a regra é pela
**origem**.

**Livro conta página; o AniList conta capítulo.** A mescla resolve `total`
pela maior das duas, o que aqui compararia página com capítulo e deixaria
vencer o número maior, não o certo. O AniList entra com capa, ano, nota e
sinopse, e **cala** sobre o total. O card só mostra a unidade quando há
número, então ele deixa de falar de tamanho em vez de falar errado.

**Open Library e AniList não têm id em comum.** Entre essas duas listas o
título não é "o desempate possível" — é o **único** parentesco que existe.
Por isso a junção por título é um parâmetro, e não o padrão: ligá-la para
todo mundo mudaria a junção de mangá, onde o id existe e é confiável, em
troca de nada.

## O que isto fecha do passo anterior

O Passo 13 deixou série, dorama e filme dependendo da chave do TMDB estar
cadastrada. Agora o AniList é a reserva dos três: lista vazia do TMDB — fonte
não configurada, cota estourada ou nada achado — cai para ele.

Anime **não** usa TMDB de propósito: o AniList conhece temporada, formato e o
mangá de origem, e o TMDB mistura anime com série ocidental de um jeito que
atrapalharia a contagem.

## E o formato, que separa mangá de livro

O `type` do AniList não separa os dois: `MANGA`, para ele, é tudo que se lê,
incluindo `NOVEL`. O corte é pelo `format`, e a assimetria é deliberada —
mangá é escrito como **exclusão** (`formatosFora: ["NOVEL"]`) e livro como
**inclusão** (`formatos: ["NOVEL"]`).

"Não sei o formato" pode ficar na prateleira larga: mangá é tudo que se lê
menos novel, e um item a mais ali não desmente nada. Não pode ser
**promovido** para a estreita: livro é novel, e admitir o desconhecido
devolveria mangá para a lista de livro, que é o defeito que este corte existe
para tirar.
