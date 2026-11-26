# 0017 — O cache de busca fica por fora, e o filtro por fora dele

Data: 2026-09-15
Situação: aceita

## Contexto

Toda vez que alguém toca em "Buscar", o app sai para o MangaDex, o AniList,
o TMDB ou a Open Library. Digitar um nome, apagar, digitar de novo e trocar
o tipo são quatro requisições para saber quase a mesma coisa — e o catálogo
externo não muda de minuto em minuto.

O ADR 0015 deixou um aviso escrito: **quando houver cache, o filtro do
adulto tem de envolvê-lo**. Este ADR paga essa dívida antes de ela existir.

## Decisão

As regras vêm do `lib/buscaCache.js` da web, por vetores gerados: validade
de 24 h, mínimo de 3 letras, teto de 60 entradas, chave
`termo normalizado | tipo | limite`, e o descarte do mais velho primeiro.

**O cache fica por fora da rede.** Acha, devolve; não acha, deixa a busca de
sempre acontecer com todos os portões e toda a espera de 429 que ela já tem.
Um cache que mexesse nesses dois estaria trocando um problema resolvido por
dois.

**E o filtro do adulto fica por fora do cache.** O que se guarda é a lista
**como a rede a devolveu**, não a já filtrada, e o filtro é aplicado na
saída. A razão é o tempo: uma versão futura que apertasse a regra
encontraria no banco listas montadas pela regra velha, e um cache que
guardasse o resultado já filtrado as devolveria sem ir à rede até a entrada
vencer.

Medido por mutação: mover o filtro para dentro do cache derruba 2 testes.

## O que mora no banco local, e por que não é por conta

A tabela `busca_cache` fica no mesmo SQLite do resto, e **não** é separada
por conta — ao contrário de tudo o mais no app.

O que está guardado é resposta de catálogo público sobre uma obra: não é
dado de ninguém. Separar por conta faria quem troca de conta pagar a mesma
busca de novo, sem proteger nada. O que nunca entra é o termo cru — a chave
guarda o termo **normalizado**, e o logger já trata o resto.

Um cache de memória seria mais simples e estaria errado: ele some ao trocar
de aba e voltar, que é justamente quando a pessoa refaz a mesma busca.

## Três coisas que não se guardam

**Lista vazia.** Guardá-la faria o "buscar de novo" devolver a mesma lista
vazia por 24 horas sem tocar na rede — e lista vazia é justamente o que uma
fonte fora do ar devolve. Medido por mutação: tirar essa guarda derruba 1
teste.

**Termo curto.** Menos de 3 letras devolve "o catálogo inteiro", que ninguém
usa.

**Termo sem chave.** `normalizar` joga fora tudo que não é a-z0-9, então um
título só em coreano ou chinês vira string vazia. Esses termos **não têm
cache nenhum**: toda busca deles vai à rede. É a mesma limitação que o
`melhorTitulo` já registra, e vem da mesma função. Não é bonito e é honesto
— uma chave vazia casaria todas as buscas nesse caso entre si.

## Falha do cache nunca impede uma busca

Ler que estoura vira "não achei"; gravar que estoura vira aviso no log;
entrada com JSON torto é apagada e a busca acontece. O pior caso é sempre a
busca de sempre.

## O que NÃO foi portado, e por quê

**`ATRASO` (600 ms).** A web busca a cada pausa de digitação e precisa do
atraso para não afogar a API. Aqui a busca é um toque (ADR 0014), então não
existe a rajada que o atraso existe para conter. Portar a constante seria
guardar um número sem usuário.

**O cache COMPARTILHADO do banco** (`busca_em_cache` / `registrar_busca`,
que já estão em produção). Ele resolveria muito mais que o cache local: uma
busca que outra pessoa já fez sairia de graça, sem tocar em API externa. Mas
na web ele serve o `buscarCapitulos` — a busca de contagem de UMA obra —, e
não a lista de sugestões. Usá-lo aqui seria desenho novo, não porte.

E há uma assimetria que precisa ser dita: `registrar_busca` recebe ids de
`midias`, e pôr coisa em `midias` exige a função `vincular_midia()`, que o
app ainda não chama. O app leria do cache compartilhado sem nunca
contribuir. Isso funciona — a web popula —, mas é o tipo de decisão que é do
dono, e o lugar dela é junto do vínculo.
