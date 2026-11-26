# 0014 — O catálogo entra pela porta que já existe

Data: 2026-09-12
Situação: aceita

## Contexto

A estante desenhava um retângulo vazio no lugar de toda capa, e o total de
episódios, minutos ou páginas vinha inteiro dos dedos de quem cadastra. O
catálogo resolve os dois — e cada fonte tem uma regra de acesso diferente.

A web já decidiu isso, e a decisão está no código: **o TMDB passa por uma
Edge Function** (`buscar-tmdb`), porque a chave dele não pode aparecer no
JavaScript do navegador. **A Open Library vai direto**, porque a API é
aberta, não pede chave e responde com CORS liberado — foi o argumento que a
escolheu contra o Google Books.

No app a regra é a mesma e a razão é mais forte: um bundle nativo é um
arquivo que qualquer pessoa baixa da loja e abre.

## Decisão

O porte mantém a arquitetura inteira, incluindo a separação que a torna
testável: **os arquivos que interpretam a resposta não fazem requisição**.
`src/nucleo/catalogo/` só lê; `src/recursos/catalogo/buscar.ts` só chama. A
leitura tem teste sem rede, e corrigir a interpretação de um campo não exige
republicar função nenhuma.

Os leitores são portados com vetores gerados dos arquivos da web (ADR 0007),
inclusive o `limpar` da sinopse e o mapa de temporadas.

**Fontes desta entrega:** série, dorama e filme pelo TMDB; livro pela Open
Library. **Mangá e anime ficam sem fonte** — MangaDex e AniList são o passo
seguinte. Hoje eles devolvem lista vazia, que é exatamente o mesmo que a
fonte não existir, e o botão "Buscar" nem aparece para eles.

## O que nunca é tratado como erro

`semChave` (fonte não configurada), `limite` (cota estourada), `vazio`
(busca sem resultado), função ausente, função fora do ar, 500, rede caída:
os seis viram **lista vazia**, e a tela diz "não achei nada — dá para
preencher à mão". Dizer "erro" convidaria a tentar de novo contra uma
configuração que pode não mudar tão cedo.

A exceção é o **429**, e ela é o motivo de o porteiro existir: um 429
virando lista vazia é indistinguível de "não achei nada". A pessoa apaga uma
letra, digita de novo, e cada tentativa empurra o limite mais para a frente
— o app pediria mais justamente quando devia pedir menos. O porteiro guarda
até quando não se deve bater na porta, com teto de 300 s para que um
cabeçalho errado de 86400 não tire a busca do ar por um dia.

## A busca é um toque, e não cada tecla

A web busca a cada pausa de digitação. Aqui não: gastar cota alheia e
bateria por uma resposta que a pessoa muitas vezes nem queria — ela já sabe
o nome que está digitando — é pior num celular do que num navegador. O botão
deixa a escolha com quem digita, e é o mesmo caminho quando a rede está
ruim: quem não quiser esperar, não toca.

Escolher uma sugestão preenche o título e a capa, e preenche o total **só se
o campo estiver vazio**: um número que a pessoa escreveu vale mais que o do
catálogo.

## Consequências

- Toda requisição tem prazo (`AbortController`, 8 s). Sem prazo, uma conexão
  ruim deixa a tela em "buscando…" para sempre.
- A capa é um componente só (`Capa`), usado na Estante, na Pilha, no detalhe
  e na lista de sugestões. URL ausente e URL que não carrega caem no mesmo
  lugar: o retângulo com a inicial.
- `obras.midia_id` **não** é preenchido. O vínculo com o catálogo canônico
  passa pela função `vincular_midia()`, que é a única porta de escrita de
  `midias` — e é trabalho de um passo próprio.
- Os gêneros da Open Library passam pela lista FECHADA de `generos.js`. Um
  assunto de catalogação de biblioteca ("Accessible book", "Protected
  DAISY") não é gênero e não vira tag de ninguém.
