# 0032 — As novidades de capítulo

Data: 2026-10-01
Situação: aceita
Contexto do passo: Passo 9f do prompt mestre

## O que a produção disse (contagens agregadas, 01/10)

- **641 obras entram na conferida** (mangá e anime, fora do arquivo, lendo
  ou finalizadas com a publicação em andamento), em 22 contas: 614 animes e
  27 mangás. A mediana por conta é **uma** obra; **a maior conta tem 598**.
- `pub_status` está preenchido nas 1.029 obras: 761 em lançamento, 264
  finalizadas, 4 em hiato.
- O catálogo compartilhado tem 233 buscas guardadas.

## O recorte

Entrou a conferida que a web faz ao abrir (`conferirSeNecessario` e
`conferirNovidades`), a contagem nas fontes, `pub_status` no aparelho e o
selo "🆕 N novos" no card da Estante.

Ficou de fora:

- **O aviso do sistema** ("Capítulo novo de X"): o ADR 0025 o deixou com o
  Passo 13, que o prompt condiciona a decisão explícita do dono.
- **Série, dorama, filme e livro**: a web também não os confere (a
  cobertura do AniList fora de mangá e anime é fraca demais para valer a
  espera).
- **Um botão "conferir agora"**: a web o tirou quando a conferida virou
  automática.
- **Editar `pub_status` à mão**: é do "editar a obra por inteiro".

## Decisões

### As regras vêm da web, por vetor — e uma não

`gerar-novidades.mjs` (18 geradores agora) grava o que a web responde para
`aplicarConferida` (`lib/novidades.js`), `tituloConfiavel`,
`linhaDoCatalogoConfere`, `resultadoDeMidia` e `termoDeBusca`
(`lib/buscaCache.js`) e o leitor do MangaUpdates (`lib/mangaupdates.js`).
Os leitores do MangaDex e do AniList e o cruzamento das três fontes vivem,
na web, dentro do `capitulosService.js` junto com a rede; aqui foram
separados como funções puras, com teste próprio que cita cada regra.

**A diferença:** obra sem total cadastrado e nunca conferida. A web compara
com `Number(null)`, que é 0, e anuncia o total inteiro como novidade — quem
só não preencheu o total de One Piece veria "🆕 1100 novos". O app não
anuncia nada (não há com o que comparar), grava o total e passa a lembrar
dele. O caso está no vetor, e o teste diz que é a exceção.

### A contagem

Primeiro o **catálogo compartilhado** (`busca_em_cache`, só leitura, quatro
segundos de prazo), com o título conferido no aparelho — o cache é escrito
por qualquer conta, e conferir é o lado que um atacante não controla.
Depois a **rede**: no mangá, MangaDex (com o feed quando falta
`lastChapter`), AniList e MangaUpdates juntos, e ganha o MangaUpdates certo;
sem ele, só fonte cujo título confere; as duas conferem e discordam, nada
se grava. No anime, só o AniList, e só com título confiável. Acompanhar a
contagem não estreita a classificação do MangaDex: a obra já está na
estante. O porteiro do AniList (429) é o mesmo da busca.

### O que a conferida grava

Pela porta única, numa transação: `last_chapter` **só sobe** (o número da
fonte é um piso — o MangaDex é hospedagem de scan), com o limite do banco;
`pub_status` quando muda, só com um dos três valores do CHECK. Os dois vão
para a fila como qualquer edição. Uma tabela nova, `conferidas`, guarda por
obra o maior total já visto (os "conhecidos" da web), os capítulos novos
ainda não vistos e a data. Apagar, remapear, trocar de conta e a obra
apagada no servidor levam a linha junto.

### Duas diferenças de propósito

- **No máximo 100 obras por rodada, as conferidas há mais tempo primeiro.**
  A web confere todas de uma vez; para a conta de 598 obras, isso no
  celular seriam minutos de rede e bateria por dia, contra um AniList que
  aceita de 30 a 90 consultas por minuto. Com o rodízio, essa conta passa
  por todas em seis dias; a mediana, em um. O que foi conferido é gravado
  a cada dez, e a rodada para quando o app sai da frente (o JavaScript não
  roda em segundo plano). Interrompida, não marca o dia: a próxima abertura
  continua de onde parou.
- **O selo fica até ser visto.** Na web ele vive só na memória: recarregar
  a página o apaga, porque a conferida regrava o "conhecido" com o total
  novo. Aqui ele mora na tabela, soma enquanto ninguém lê, e o + o apaga
  (o `verNovidade` que a web chama no mesmo lugar). Voltar um capítulo não
  é ler, e não apaga.

### Quando roda

Uma vez por dia (o dia local, por conta): ao abrir o app, quatro segundos
depois, como na web; ao voltar para a frente; e quando a estante desce — a
primeira abertura de quem vem da web ainda não tem obra no aparelho, e
estante vazia não marca o dia. Só com rede. Uma rodada de cada vez.

### O selo

"🆕 3 novos" no card da lista, o texto da web. O rótulo acessível do card
ganha a frase por extenso ("3 capítulos novos", "1 episódio novo"), porque
ele substitui o texto de dentro para o leitor de tela.

## Custo

Bundle **+29,6 KiB por plataforma**, só JavaScript (iOS 4.658.294 bytes,
Android 5.925.618), medido numa cópia limpa. Folga de 226 KiB no teto que
o dono aceitou e subiu no início deste passo (`orcamento.json`).

## Mutações

Quarenta e nove. Na primeira rodada, duas das quarenta e sete escaparam: o
título confiável trocando "começa com" por "contém" (ganhou um caso no
vetor: "Leveling" em "Solo Leveling") e a ordem dos títulos do AniList
(ganhou teste). Pegas as duas.

## Riscos

- **Nada disto rodou num aparelho**, e aqui o risco é maior que nas telas:
  o comportamento real das fontes (latência, 429, o MangaUpdates fora do
  ar) só aparece com rede de verdade. A contagem foi testada com fontes de
  mentira montadas na forma das respostas reais da web.
- A conferida depende das Edge Functions `buscar-mangadex` e
  `buscar-mangaupdates` (ativas em 01/10) e do AniList direto.
- Com o rodízio, uma obra da conta grande pode levar até seis dias para
  ganhar o selo. É a troca pela bateria; a fila curta de quase todo mundo
  é conferida no mesmo dia.
- Os "conhecidos" são por aparelho, como na web por navegador: quem usa os
  dois vê os selos de cada lado com base no que aquele lado já conferiu.
