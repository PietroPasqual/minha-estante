# 0015 — Os dois portões do adulto

Data: 2026-09-12
Situação: aceita

## Contexto

A lista de sugestões é **o primeiro lugar do app onde aparece obra que a
pessoa não escolheu**. Quem digita três letras na caixa de nome não pediu
nada além de um nome — e os dois catálogos de mangá/anime têm acervo adulto.

O MangaDex classifica cada obra em `safe`, `suggestive`, `erotica` ou
`pornographic`. O AniList marca `isAdult`. O TMDB e a Open Library têm cada
um a sua noção, que o normalizador traduz para o mesmo campo `adulto`.

A web separa **descobrir** de **acompanhar**, e a separação não é cosmética:

- **descobrir** — a lista de sugestões. Mostra obra que ninguém pediu, então
  vai só até `suggestive`.
- **acompanhar** — a contagem de capítulos de uma obra que **já está na
  estante**, buscada pelo nome que a própria pessoa escolheu. Estreitar aqui
  não protege ninguém: só quebra a contagem de quem já acompanha uma obra
  adulta, que é dado dela e não convite a nada.

Este passo implementa só o descobrir.

## A dívida que este ADR paga

O Passo 13 entregou a busca de TMDB e Open Library **sem o filtro de volta**.
`lerLista` já lia o `adult` do TMDB para dentro do campo `adulto`, e nada
olhava para ele. Uma obra adulta do TMDB aparecia na lista de quem digitasse
um nome parecido. O defeito viveu um passo.

## Decisão

Dois portões, e os dois existem porque nenhum dos dois basta.

**Primeiro — a consulta.** `CLASSIFICACAO_DESCOBERTA` no MangaDex e
`isAdult: false` como argumento do `media` no AniList. É argumento, e não
filtro depois: o que não vem não gasta requisição nem chega perto da tela.

**Segundo — a volta.** `buscarSugestoes` descarta tudo com `adulto === true`,
depois da mescla. Ele pega o que passou mesmo assim:

- a mescla junta MangaDex e AniList **por id**, e um item pode entrar pela
  lista de um catálogo carregando o `adulto` do outro;
- TMDB e Open Library não têm portão na consulta — a noção de adulto deles
  só existe no campo da resposta.

Medido por mutação: tirar o segundo portão derruba 2 testes; trocar a
classificação da descoberta pela completa derruba 1; tirar o `isAdult: false`
derruba 1.

## Os proxies de terceiros não voltam

A API do MangaDex não libera acesso direto (CORS), e a reserva da web eram
três proxies públicos: `api.codetabs.com`, `api.allorigins.win` e
`corsproxy.org`. Todo termo digitado passava por um deles — serviços que não
são nossos, sem contrato e sem política de retenção conhecida.

O app usa só a Edge Function `buscar-mangadex`. O preço é que sem ela
publicada a busca de mangá não funciona, em vez de funcionar por fora. É a
troca certa: melhor uma busca que avisa que está fora do ar do que uma que
manda o que a pessoa digitou para um servidor qualquer. O `expo export`
confere que os três domínios não estão no bundle.
