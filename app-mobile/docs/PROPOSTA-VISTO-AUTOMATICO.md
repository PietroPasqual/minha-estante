# Proposta — mudanças na especificação do visto automático

Data: 2026-12-07
Situação: **aprovada com ajustes** em 2026-12-07, começando pelo PR 1
Base: a especificação "Evolução do Sistema de Preenchimento Automático
(Episódio e Filme)", em 4 fases, conferida contra o código da `main` em
`49263d2e` e contra o ADR 0076.

## Resumo

A especificação foi escrita em cima do código real: os arquivos, as funções
e as linhas citadas existem, e a maior parte dos problemas apontados é
verdadeira. Esta proposta mantém o plano em 4 fases e muda sete pontos:

| #   | Onde        | Mudança                                                     | Peso         |
| --- | ----------- | ----------------------------------------------------------- | ------------ |
| 1   | Fase 1.2    | A projeção no autoplay/fechamento ganha um teto curto       | **bloqueia** |
| 2   | Fase 4.1    | O Kotlin guarda leituras brutas; quem conta continua o núcleo | **bloqueia** |
| 3   | Fase 1.2    | Limite do filme por tempo restante, não por fração fixa     | **decidido** |
| 4   | Fase 1.3    | "Obra finalizada" deixa de ser bug e vira ajuste de tela    | rebaixa      |
| 5   | Fase 1.2    | O relógio (problema 4) sai da Fase 1                        | rebaixa      |
| 6   | Fase 2      | Fechar as decisões abertas do ADR antes da Fase 2           | **decidido** |
| 7   | Fase 3      | O casamento por título de episódio confere o idioma         | acrescenta   |

O resto da especificação fica como está (ver "O que fica igual", no fim).

## Decisões fechadas (2026-12-07)

A revisão aprovou a proposta e a ordem dos PRs, com três ajustes e as
escolhas que estavam em aberto. As seções abaixo já trazem o texto final.

| #   | Decisão                                                                                                                          |
| --- | -------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Teto de projeção de **5 s** na troca de episódio. **Sem projeção nenhuma** quando o streaming some das leituras.                  |
| 2   | Opção **a)**: o Kotlin só grava uma fila limitada de `SessaoBruta`; sem notificação em segundo plano na primeira versão.          |
| 3   | Filme conta quando `restante <= min(20% da duração, max(8 min, 8% da duração))`. Nunca antes de 80%, então curtas não quebram.    |
| 6   | Limite **fixo** nesta etapa. Gravar **sempre com 1 toque + Desfazer**. Retenção local: **48 h** (progresso) e **7 dias** (vistos). |
| 7   | Fase 3 guarda o nome do episódio em **pt-BR e en-US**, não no idioma original, buscados em paralelo pela própria `buscar-tmdb`.   |

---

## 1. A projeção do autoplay precisa de teto (Fase 1.2, problema 1)

**O que a especificação diz.** Quando o episódio troca, ou o streaming some
das leituras, projetar a última posição até agora:
`posicaoProjetada = min(duração, posição + (agora − instante) × velocidade)`
e contar se passou do limite.

**O problema.** A conta supõe que o player continuou tocando durante todo o
intervalo, e ele pode ter parado. O caso concreto:

1. o filme toca até 50%, com o Estanty lendo;
2. o processo do Estanty fica parado (o Android o suspendeu, ou a tela
   `/assistindo` foi fechada) por uma hora;
3. nesse meio, a pessoa **fechou** o filme;
4. o Estanty volta, o streaming não está mais nas leituras, e a projeção
   dá `50% + 1 h` → 100%. O filme conta como visto sem ter sido.

Isso fere a regra central do ADR 0076: o núcleo não inventa.

**A mudança.** Projetar só quando o intervalo é curto. Por exemplo,
`agora − instante <= 5 s`, o dobro do ritmo de leitura. Com o JS relendo a
cada segundo enquanto algo toca, a última leitura antes da troca de
episódio é de no máximo 1–2 s atrás, então o caso legítimo (o autoplay
pulou os créditos) continua coberto. Acima do teto, o intervalo não soma:
não dá para saber o que aconteceu nele.

**Decidido:** o teto de 5 s vale só para a troca de episódio no mesmo
streaming. Quando o streaming **some** das leituras (a pessoa fechou o
player), não há projeção nenhuma: conta só o que já foi lido. O caso de
autoplay com o Estanty em segundo plano por muito tempo fica para a Fase 4,
quando o Kotlin gravar as leituras no instante exato de cada evento.

**Teste a acrescentar.** Filme em 50%, leituras vazias 60 min depois → não
conta. O teste da especificação ("leituras vazias após 100 min de um filme
de 110 min") precisa mudar: do jeito que está, ele exige justamente o
comportamento perigoso.

**Por que isso bloqueia.** Um falso positivo aparece para a pessoa como
"Você terminou X", com botão de marcar. É pior do que não detectar.

## 2. O Kotlin não conta; o núcleo conta (Fase 4.1)

**O que a especificação diz.** "Portar a lógica mínima de detecção de fim
para Kotlin", gravar `EpisodioVistoBruto` e notificar.

**O problema.** Isso contradiz a regra 2 da própria especificação ("toda
regra de interpretação, contagem e casamento mora em `nucleo/*.ts`"). Com
duas implementações da contagem, uma em TS e testada, outra em Kotlin e
sem os testes do Jest, as duas divergem na primeira mudança de limite. Já
seriam três regras para manter iguais: 80%, 25% e a velocidade.

**A mudança.** Em segundo plano, o `MonitorDeSessoes.kt` só **guarda as
leituras brutas** (o mesmo `SessaoBruta` que o `ler()` já devolve), uma por
evento do `MediaController.Callback`, numa fila limitada em
`SharedPreferences`. Quando o JS acorda, `drenarLeiturasBrutas()` devolve a
fila e o `acompanhar()` de sempre a processa em ordem. Assim a contagem
continua num lugar só.

A notificação "Você terminou X" é o que fica difícil sem o JS. Há duas
saídas, a escolher:

- **a)** não notificar em segundo plano. O banner da Estante (Fase 2) mostra
  o pendente quando a pessoa abrir o app. É simples, e nada de regra vai
  para o Kotlin;
- **b)** o Kotlin notifica só um aviso neutro ("O Estanty tem algo para
  conferir"), sem dizer o que contou, e quem decide é o JS ao abrir.

**Decidido: a)** na primeira versão. Sem notificação em segundo plano,
o que também reduz o atrito na revisão da Play Store.

**Por que isso bloqueia.** Mudar depois sai caro: a notificação acionável
da especificação depende da regra estar no Kotlin.

**Risco que continua.** Usar o acesso a notificações para rodar em segundo
plano é o ponto mais sensível na revisão da Play Store (o ADR 0076 já
anota). A justificativa escrita precisa estar pronta antes do build de
loja, e não só o texto da tela.

## 3. Limite do filme por tempo restante (Fase 1.2, problema 3)

**O que a especificação diz.** Filme (ou ≥ 75 min) conta em 88%; episódio
em 80%.

**O problema.** Uma fração fixa erra nas duas pontas. Num filme de 3 h, 88%
ainda deixa 21 min. Num filme de 80 min, 12% são 10 min, e os créditos
raramente passam de 8. O que se quer dizer é "chegou aos créditos", e
créditos têm duração parecida em qualquer filme.

**A primeira versão desta proposta** era `restante <= max(8 min, 8% da
duração)`. A revisão achou o furo: num curta de 15 min ela contaria aos
7 min (46%).

**Decidido.** O filme conta quando

```ts
const restanteLimite = Math.min(duracaoMs * 0.2, Math.max(8 * MIN, duracaoMs * 0.08));
// conta quando: duracaoMs - posicaoMs <= restanteLimite
```

mantida a regra dos 25% assistidos. Nunca conta antes de 80%. Conferido:

| duração | conta em         |
| ------- | ---------------- |
| 15 min  | 12 min (80%)     |
| 40 min  | 32 min (80%)     |
| 90 min  | 82 min (91,1%)   |
| 180 min | 165,6 min (92%)  |

O episódio fica em 80%, porque créditos e prévias de série são
proporcionalmente maiores. A tela continua dizendo em texto qual é a regra.

**Atenção na implementação.** A regra de filme depende de `a.tipo ===
"filme"`, e o filme do Crunchyroll chega com `tipo: null` (ADR 0076). Lá ele
segue a regra de episódio (80%), que nunca conta antes. Isso é aceitável, mas
precisa de um teste que deixe o comportamento explícito.

## 4. "Obra finalizada" não falha em silêncio (Fase 1.3)

**O que a especificação diz.** O botão "Marcar o ep. N" numa obra
finalizada "falha silenciosamente em `repo.avancar()`".

**O que o código faz.** `avancar` devolve `{ mudou: false, travada: true }`,
e `marcar()` em `app/assistindo.tsx` mostra o aviso ("Nada mudou na
estante"). Não é silencioso.

**A mudança.** Manter a correção (não oferecer o botão numa obra
finalizada é melhor), mas como ajuste de tela, e com o motivo certo no
teste: "não oferece o que vai dar em nada", e não "evita uma falha".

## 5. O relógio sai da Fase 1 (Fase 1.2, problema 4)

**O que a especificação diz.** `app/assistindo.tsx:159` "mistura"
`Date.now()` com `s.agora`.

**O que o código faz.** O `acompanhar()` compara `Date.now()` com
`Date.now()`, e a posição é calculada no relógio desde o boot. Os dois
nunca são subtraídos um do outro. O único efeito possível é o relógio do
celular ser ajustado no meio do episódio.

**A mudança.** Sai da Fase 1. Entra naturalmente na Fase 4, quando as
leituras vierem com o `agora` do nativo, e aí o relógio usado passa a ser
esse.

## 6. Fechar as decisões abertas antes da Fase 2

O ADR 0076 deixa para depois "acompanhar sem depender da tela" e diz que
isso "depende das decisões abertas no documento de validação do visto
automático". Esse documento não está no repositório.

**Decidido** (vai para o ADR novo, depois do PR 1):

- o limite fica **fixo** nesta etapa. Vira ajuste só se aparecer demanda
  real;
- gravar é **sempre 1 toque + Desfazer**. Marcar sozinho fica fora de
  escopo;
- retenção local: **48 h** para o progresso em aberto e **7 dias** para os
  vistos pendentes ou já marcados.

A Fase 2 (provedor global, banner na Estante, progresso guardado por 48 h)
é justamente acompanhar sem a tela. Antes dela, registrar num ADR novo (ou
numa emenda ao 0076):

- se o limite fica fixo ou vira ajuste da pessoa;
- se marcar sozinho, sem o toque, algum dia entra (a especificação mantém
  o toque, o que está de acordo);
- o prazo dos pendentes: 48 h para o progresso e 7 dias para os vistos são
  números da especificação, não decisões tomadas.

## 7. O título do episódio pode vir em outro idioma (Fase 3)

**O que a especificação diz.** Casar o episódio da Netflix, do HBO Max e do
Crunchyroll pelo nome, comparando `normalizar(tituloDoEpisodio)` com a lista
de episódios do TMDB em pt-BR.

**O problema.** O streaming publica o título no idioma do app da pessoa, e
o TMDB nem sempre tem o nome em pt-BR. A especificação lembra que ele cai
para o idioma original, e é aí que o nome deixa de bater. Animes são o
caso típico.

**A mudança.**

- guardar no `catalogo_episodios` o nome em pt-BR **e** no idioma original
  (uma chamada a mais por temporada, no mesmo cache);
- quando só um dos dois bater, a certeza é a mesma; quando nenhum bater,
  vale o desempate por duração que a especificação já prevê, mas só entre
  as obras em "lendo";
- nos testes, pelo menos um caso de anime com o título em inglês no TMDB.

**Decidido: pt-BR e en-US, não o idioma original.** Em anime o idioma
original é japonês, e `normalizar()` (`nucleo/tipos.ts`) reduz kanji e kana
a `""`: conferido, `normalizar("呪術廻戦") === ""`. Quando o título não vem
em pt-BR, o que os streamings publicam é inglês. A `buscar-tmdb` busca as
duas línguas em paralelo (`Promise.all`) na mesma requisição da temporada:
uma chamada do app e o mesmo cache. O `catalogo_episodios` guarda
`nome_pt`, `nome_en` e as duas formas normalizadas.

**Duas guardas obrigatórias no `casarPorCatalogo.ts`:**

- **nome vazio nunca casa.** Um nome que vira `""` depois de `normalizar()`
  é ignorado, dos dois lados. Sem isso, `"" === ""` casaria qualquer
  episódio sem nome latino com qualquer outro. O `procurar()` atual já faz
  essa guarda (`if (!alvo) return []`), e o módulo novo precisa repetir;
- **nome genérico não casa.** O TMDB preenche o episódio sem tradução com
  "Episódio 3" / "Episode 3", e o HBO Max publica igual (ADR 0076). Esses
  nomes não identificam nada: casar por eles faria toda série em "lendo"
  bater no episódio 3. Reconhecê-los com o mesmo `RE_SO_EPISODIO` do
  `assistindo.ts` e tirá-los do casamento por nome. Quem os resolve é o
  número.

---

## O que fica igual

- **Fase 1.1:** os códigos 4 e 5 deixam de ser "tocando"; `velocidade` e
  `arteUri` passam a ser expostos.
- **Fase 1.2:** o tempo assistido multiplicado pela velocidade, limitada
  entre 0,5 e 2.
- **Fase 1.3:** o filme do Crunchyroll (`obra.tipo === "filme"`), os sufixos
  "(dublado)", "(versão estendida)" etc., o rótulo "(+N)" e o
  `promoverParaLendo`.
- **Fase 1.4:** promover para "Lendo" com desfazer, e a chave estável na
  lista.
- **Fase 2.1 e 2.3:** as três tabelas locais e os três becos sem saída
  ("várias", "fora da estante", "sem nome").
- **Fase 3:** o modo temporada no `buscar-tmdb`, os títulos alternativos
  vindos de `midias.titulo_alt` e o `casarPorCatalogo.ts` puro.
- **Fase 4.3:** um streaming novo só entra depois de medido no aparelho,
  com 2 casos reais (um episódio e um filme).
- O portão de qualidade (`npm run conferir && npm run orcamento`) ao fim de
  cada fase.

## Ordem proposta

1. **PR 1 — Fase 1**, com as mudanças 1, 3, 4 e 5.
2. **ADR das decisões abertas** (mudança 6, já decidida: só falta escrever).
3. **PR 2 — Fase 2.**
4. **PR 3 — Fase 3**, com a mudança 7. É a de maior valor: é a que faz a
   Netflix e o Crunchyroll casarem.
5. **PR 4 — Fase 4**, redesenhada pela mudança 2 (opção a).

## Fora deste plano

"Procurar as fontes oficiais para consumir a mídia" (onde assistir ou ler
cada obra legalmente) é um sistema diferente, e esta especificação não
cobre. Se for o próximo passo, ele ganha uma proposta própria. O TMDB, já
usado pela Fase 3, também diz em que plataformas cada título está no
Brasil.
