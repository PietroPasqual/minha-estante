# Direção visual — reforma completa do Estanty

Documento de proposta para aprovação antes de qualquer alteração de código.
Base: o redesenho responsivo D1–D29 (`ENTREGA-REDESENHO.md`) e a identidade atual, que fica intacta.

---

## 1. Assunto e trabalho principal

- **O que é:** uma estante pessoal de mangás, manhwas, séries, animes, doramas, filmes e livros.
- **Para quem:** quem acompanha muitas obras ao mesmo tempo e quer ver o próprio acervo como coleção.
- **Trabalho principal:** abrir a estante e, em um olhar, saber o que está lendo, o que parou e o que falta.

**A coisa mais característica do assunto:** a lombada e a capa numa prateleira. Uma estante real é uma fileira de lombadas coloridas sobre uma tábua. Essa é a metáfora que a reforma torna visível, sem decoração de madeira ou de papel envelhecido.

---

## 2. Tokens

### Cor (base, em hex)

| Nome | Hex | Papel |
|---|---|---|
| Tinta | `#181410` | texto e tábua da estante (tema claro) |
| Papel | `#FBF7EF` | fundo do tema claro |
| Carvão | `#241F19` | superfície do tema escuro, a tábua à noite |
| Vermelho de capa | `#DB392D` | acento padrão e cor de status "lendo" |
| Ouro | `#F0A521` | sinal de atenção, com texto sempre escuro em cima (`--sobre-gold`) |

Os **oito marcos** (`--marco-1` a `--marco-8`, de `#C95100` a `#E00096`) continuam sendo a escada da sequência. Nesta proposta eles também viram **cor de lombada**: cada obra recebe uma cor de faixa, escolhida pela mídia, e não pela nota. A cor passa a dizer "o que é" antes do que está escrito.

### Tipografia

Duas famílias, claramente distintas, já presentes no app:

- **Anton** — display. Condensada e alta, faz o papel de letra de lombada. Usada em títulos de estante, nome da obra e cabeçalhos de seção. Não é usada em texto corrido.
- **Archivo** — texto, controles e dados. Pesos 400, 600, 700, 800.

Escala (tokens já existentes do D1, sem novos tamanhos):

| Token | Valor | Uso |
|---|---|---|
| `--txt-display` | `clamp(1.9rem, 1.1rem + 4vw, 3.4rem)` | nome da estante, título da obra |
| `--txt-secao` | `clamp(1.05rem, 0.95rem + 0.5vw, 1.35rem)` | cabeçalho de bloco |
| `--txt-corpo` | `clamp(0.875rem, 0.84rem + 0.18vw, 0.95rem)` | sinopse, notas |
| `--txt-meta` | `clamp(0.72rem, 0.7rem + 0.1vw, 0.8rem)` | contagem, datas |

Largura de linha: máximo de `68ch` para texto corrido (`--max-texto`).

### Forma e movimento

- Raio único de `6px` para controles; capas e lombadas com canto reto. Raio não é aplicado a tudo por igual.
- Sombra só em capa levantada (ao selecionar ou arrastar). Nada de sombra de cartão padrão.
- Durações: `140ms` (resposta ao toque) e `220ms` (mudança de estado). Já existem.

---

## 3. Layout

### Conceito

A estante é uma **tábua contínua**: uma faixa de tinta que atravessa a grade e separa a linha de capas da seguinte. É o único elemento estrutural forte da tela. Não há bordas de cartão nem divisores finos em volta de cada obra.

### Estante (tela principal), desktop

```
┌──────────────────────────────────────────────────────────┐
│ Estante · 32 obras          [busca]  [filtros]  [ + ]     │  cabeçalho fixo
├──────────────────────────────────────────────────────────┤
│ ▌▐ ▌▐▌ ▐ ▌▌▐ ▌ ▐▌▐ ▌▐ ▌▐▌ ▐ ▌▐   ← lombadas (linha 1)   │
│████████████████████████████████████████████████████████████│  tábua
│ ▌▐ ▌ ▐▌▐ ▌▐ ▌ ▐▌ ▌▐ ▌ ▐▌ ▐▌▐ ▌   ← lombadas (linha 2)   │
│████████████████████████████████████████████████████████████│  tábua
└──────────────────────────────────────────────────────────┘
```

Cada obra ocupa uma lombada (modo compacto) ou uma capa (modo capa). O modo capa, que é o padrão da D6, mantém a capa como protagonista, e a tábua separa as linhas.

### Estante, celular

Duas colunas de capas. A tábua vira um filete de 4px entre linhas. O cabeçalho continua no topo com 56px (D3).

### Alinhamento

- **Esquerda** em todo texto e controle.
- **Centralizado** só em estado vazio, e somente o título e o botão.
- **Justificado** nunca.

---

## 4. Princípios

1. **A lombada é a informação.** A cor de faixa diz a mídia. O texto diz o nome. Ninguém precisa abrir a obra para saber o tipo dela.
2. **Uma tábua, não uma grade de cartões.** O espaço entre as linhas é a estrutura. Não se desenha uma borda por obra.
3. **Um momento de movimento.** Ao abrir a estante, as capas deslizam para a tábua uma vez, em ordem de leitura. Depois disso, o app não anima nada sem que a pessoa tenha agido. Ações (abrir, marcar, mover) têm resposta curta de 140ms.
4. **Os marcos são cores de catálogo, não de decoração.** Nunca em gradiente, nunca como fundo de tela inteira.
5. **Texto escuro em cima do ouro e do vermelho de status**, como já está travado por teste no `--sobre-gold` e no `--sobre-acento`.

---

## 5. Revisão contra os padrões genéricos

O skill `frontend-design` pede que o plano seja comparado com o que um prompt genérico produziria. Os resultados:

| Padrão genérico | Presente nesta proposta? | Decisão |
|---|---|---|
| Fundo creme com serifa de destaque e acento terracota | Papel creme **sim** | Mantido por identidade, não por default. O acento é vermelho de capa, não terracota. Nenhuma serifa. |
| Fundo quase preto com um acento neon | Não | — |
| Layout de jornal, filetes em tudo | Não. A tábua é o único filete. | Removidos os filetes entre cartões |
| Grade de cartões arredondados com a mesma sombra | Não | Capa sem sombra de cartão; raio único e pequeno |
| Gradiente decorativo | Não | Gradiente só no degradê de legibilidade sobre capa (`--overlay-img`) |
| Eyebrow em caixa alta sobre cada título | Não | Removido de todas as seções |
| Metadados unidos por "·" | A barra de contagem usa "·" | **Trocar** por espaçamento e tipografia (tamanho e peso), não por separador |
| Rótulos "PALAVRA — trecho" | Não | — |
| Numeração 01 / 02 / 03 | Não | Sem numeração, a menos que a sequência seja real (ex.: capítulos) |
| Seta "→" em todo botão | Não | Só em link externo |
| Fade e slide em cada seção | Não | Um momento só: a entrada das capas |

**Mudanças feitas no plano depois da revisão:** a barra "Estante · 32 obras" deixa de usar "·" e passa a diferenciar o nome do número por peso. E o momento de movimento deixa de ser uma animação por seção e vira uma única entrada, na estante.

---

## 6. O que muda em relação ao D1–D29

- **Mantido:** toda a estrutura responsiva, tokens, primitivas, navegação e cabeçalho.
- **Novo:** a tábua como elemento estrutural; a cor de lombada por mídia; a entrada única das capas; a remoção de filetes e sombras de cartão.
- **Não muda:** nome, marca, paleta, fontes, textos de interface que já estão aprovados.

---

## 6.1 Revisão após validação: a faixa de lombada foi removida

A faixa colorida à esquerda da capa (grade, lista e seletor de tipo) foi
considerada estranha e feia na validação, e saiu. A tábua e a entrada das
capas ficaram. Hoje a cor da mídia só aparece no ícone do tipo no modo
compacto. Falta decidir como a mídia se identifica nos outros modos (ver
a pergunta em aberto no fim deste documento).

## 7. Próximos passos (parada para aprovação)

Antes de codificar, é preciso aprovação desta direção. Se aprovada:

1. Capturar a linha de base (todas as telas, 360 / 768 / 1440, claro e escuro) com o harness de `docs/telas/`.
2. Aplicar a tábua, a lombada e a entrada das capas na **estante** e fotografar.
3. Só depois, espalhar pelas demais trilhas, conforme `plano-reforma-estanty.md`.

Perguntas em aberto:

- A cor de lombada por mídia é aceita, ou prefere-se a cor só pela nota?
- A tábua deve ser tinta sólida (como aqui) ou pode ter uma textura discreta?

- Como identificar a mídia sem a faixa: só o ícone do tipo, um selo pequeno no canto da capa, ou nada além do rótulo?
