# 0034 — Editar a obra por inteiro

Data: 2026-10-01
Situação: aceita
Contexto do passo: Passo 9h do prompt mestre

## O que a produção disse (contagens agregadas, 01/10)

- **30 obras têm link**, em 14 contas. **11 não começam por `http`**: 2
  são domínios sem o esquema ("site.com/…") e **9 são texto livre** (o
  nome de onde a pessoa acompanha, escrito por extenso).
- 288 obras têm capa, **todas https**; 6 foram enviadas ao Storage.
- 44 têm mapa de volumes, **41 deles de temporada** (série, dorama, anime);
  10 têm `temporada`; 7 têm capítulo inicial diferente de 0 e 1.
- 769 das 1.029 obras não têm vínculo com o catálogo; 29 não têm total.
- Os CHECK de `obras` em produção: `link` e `cover_url` até 2.000
  caracteres, `temporada` inteira de 1 a 99, mapa até 500 faixas de `{v,
  de, ate}` numéricos, capítulo inicial de 0 a 999.999.

## O recorte

Entrou o "Editar obra" da web (`ObraForm.jsx`) como **tela própria**
(`app/obra/editar.tsx`), aberta por "✎ Editar a obra" no detalhe:

- tipo (com a limpeza de quem troca), nome, link, capítulo atual e
  inicial, total, situação da publicação, temporada, o mapa de volumes ou
  temporadas (com os avisos, o resumo e "Terminei o volume N"), capa por
  endereço, tags (com os gêneros do catálogo oferecidos) e pasta;
- "🔎 Buscar total e capa", "🔎 Buscar volumes no MangaDex" e "Vincular ao
  catálogo" para a obra que ainda não tem vínculo;
- o link no detalhe: "Ler ↗ site" quando é endereço, "Onde: …" quando não.

Nome, tags e pasta, que moravam num bloco do detalhe, foram para a tela
nova. Status, nota, favorito, anotação e resenha **continuam no detalhe**,
com as regras deles (ADR 0028 e 0029).

Ficou de fora:

- **Capa pela câmera ou pela galeria.** Pede `expo-image-picker`, uma
  dependência nativa nova com duas permissões (regra 10), e o envio ao
  bucket `capas`. Decisão do dono.
- **O rascunho do formulário** (a web guarda o que se digitou contra o
  fechamento acidental). Aqui a tela é uma rota, e sair é um gesto
  deliberado.
- **A Nova obra com todos os campos.** Ela continua enxuta: adicionar e,
  se quiser, editar depois.
- **Registrar a escolha no catálogo compartilhado** (`registrarEscolha`):
  segue com o ADR 0017, decisão do dono.

## Decisões

### As regras do mapa vêm da web, por vetor

`gerar-volumes.mjs` foi ampliado com o editor de `lib/volumes.js`:
`deTexto`, `paraTexto`, `faixaDe`, `totalDeVolumes`, `ultimoCapitulo`,
`problemas`, `familiaDoMapa` e `mapaDoAggregate` (o mapa pronto do
MangaDex, com as três armadilhas da resposta real). `gerar-generos.mjs`
ganhou o `aOferecer`. Continuam 19 geradores.

As regras do formulário da web que não moram numa biblioteca — trocar o
tipo, o que se grava das tags, o que o link abre — estão em
`src/nucleo/edicao.ts`, com teste que as cita uma a uma.

### Só sobe o que mudou

O formulário da web grava a obra inteira. Aqui `lerFormulario` compara
com o que está gravado e manda só o que a pessoa mexeu, pela porta única
(`mudarCampos`), numa transação com a fila. Uma edição feita em outro
aparelho num campo que esta tela nem tocou não é sobrescrita pelo valor
velho que ela abriu. Número ilegível é recusado no campo, e não vira zero.

### A porta única confere contra os CHECK

Link e capa até 2.000, temporada inteira de 1 a 99, mapa até 500 faixas,
capítulo inicial no teto do capítulo, tipo só um dos seis. Os números
estão em `limites.ts` e o teste os lê do SQL. O mapa é ordenado e limpo
antes de gravar, e o vazio sobe como `null` ("não tem volumes").

### Três diferenças de propósito

- **A capa colada tem de ser https** (com domínio). O banco só limita o
  tamanho; o iOS e o Android recusam imagem por http, e um endereço que não
  é imagem deixaria a capa quebrada para sempre. Todas as 288 capas de
  produção já são https.
- **O link só abre se for endereço.** A web põe o texto cru no `href`: os
  11 links sem `http` viram endereço RELATIVO ao site, e os 9 de texto
  livre abrem uma página que não existe. Aqui, `http(s)` abre como está, o
  domínio sem esquema abre com `https://`, e o resto é mostrado como texto
  ("Onde: a banca da esquina") — `Linking.openURL` com um esquema qualquer
  chamaria outro app.
- **Desvincular sobe.** Na web, trocar o tipo apaga o vínculo da tela, mas
  a gravação só manda `midia_id` quando há um — e o servidor mantém a obra
  presa à mídia do tipo antigo. Aqui o `null` vai.

E uma do app sobre a web, que se mantém: **a obra finalizada não mexe no
capítulo pela edição** (a saída é o Reler, ADR 0028); o campo fica parado,
com a frase que diz isso.

### As buscas

- **Total e capa**: em série, dorama e filme, o detalhe do TMDB (a mesma
  Edge Function da busca) traz total, capa, situação, o mapa de temporadas
  e os gêneros; só com título confiável, e o TMDB fora do ar derruba a
  busca, como na web. No resto, a contagem da conferida diária (ADR 0032)
  e a capa da primeira sugestão de título confiável. As regras da web: a
  situação vem sempre, o total não REBAIXA o escrito ("mantive o seu"),
  capa e mapa só preenchem campo vazio, e os gêneros são oferecidos — nunca
  despejados — como tag.
- **Volumes**: o mapa do MangaDex entre os cinco primeiros resultados, o
  primeiro de título confiável. "Não achei" e "não respondeu" têm frases
  diferentes (na web, os dois viram "não achei").
- **Vincular**: grava SÓ o vínculo, como o `vincularExistente` da web;
  trocar o tipo no meio descarta a resposta atrasada.

## Custo

Bundle **+43,2 KiB no iOS e +43,3 KiB no Android**, só JavaScript (iOS
4.760.909 bytes, Android 6.028.222), medido numa cópia limpa. Folga de
**126 KiB** no teto (`orcamento.json`).

## Mutações

Cinquenta e seis. Na primeira rodada, 51 pegas e 5 escaparam: quatro
viraram caso (a lista não vazia no lugar do mapa do MangaDex, no vetor; o
domínio com espaço no meio; o link atualizado pela descida seguinte; o
título conferido no detalhe do TMDB) e uma era código que não mudava
nada (o `hostname` vazio, que um endereço http(s) nunca tem), e saiu. As
quatro foram pegas na segunda rodada.

## Defeitos da web achados no porte

1. Link sem `http` vira endereço relativo ao site (11 de 30 em produção).
2. Trocar o tipo no formulário não desfaz o vínculo no servidor.

## Riscos

- **Nada disto rodou num aparelho**: o teclado decimal, o campo do mapa em
  várias linhas e a ida e volta entre o detalhe e a edição só se julgam
  no dedo.
- A capa colada é conferida na forma, e não no conteúdo: um https que não
  é imagem mostra a capa de reserva.
- O "Buscar total e capa" de mangá, anime e livro usa a contagem da
  conferida, que fica calada quando as fontes discordam (ADR 0032); a web
  mostra as duas opções. Aqui a frase é "não encontrei com certeza".
