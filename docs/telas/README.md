# Telas — antes e depois

As capturas foram feitas no Chromium, com o app REAL rodando: sessão
semeada no `localStorage`, chamadas ao Supabase interceptadas com dados de
mentira, e a navegação feita pelos botões da própria interface (é assim
que a foto prova que o caminho existe naquela largura). O harness é o
`capturar.mjs` ao lado, e o cabeçalho dele explica como rodar.

**"Antes" é o commit `fab0b7a`**, a base do redesenho, construído e
fotografado com os mesmos dados. Não é uma reconstrução de memória.

Os arquivos são JPEG de 720px de largura porque este repositório guarda um
teto de peso para o bundle, e 16 PNG de tela cheia somam 3 MB. Os
originais em PNG não entram aqui.

## O que mudou, na foto

| | antes | depois |
|---|---|---|
| celular, tema claro | `antes-light-360x800.jpg` | `depois-light-360x800.jpg` |
| celular, tema escuro | `antes-dark-360x800.jpg` | `depois-dark-360x800.jpg` |
| tablet, tema claro | `antes-light-768x1024.jpg` | `depois-light-768x1024.jpg` |
| tablet, tema escuro | `antes-dark-768x1024.jpg` | `depois-dark-768x1024.jpg` |
| PC, tema claro | `antes-light-1440x900.jpg` | `depois-light-1440x900.jpg` |
| PC, tema escuro | `antes-dark-1440x900.jpg` | `depois-dark-1440x900.jpg` |

E quatro telas que só existem depois:

- `depois-light-perfil-360x800.jpg` e `depois-light-perfil-1440x900.jpg` —
  as três famílias de peso do Perfil;
- `depois-light-vazia-360x800.jpg` — a estante nunca usada, com o convite;
- `depois-light-grade-320x568.jpg` — a grade de duas colunas no telefone
  mais estreito.

## As telas que faltavam

Elas estavam declaradas como pendência na entrega: o harness cobria as
quatro sem mudança estrutural, mas ninguém tinha rodado. Rodaram, e cada
uma foi olhada:

- `depois-dark-entrada-360x800.jpg` — a tela de entrada com a
  apresentação abaixo do formulário. Os cards ali são `Card` de verdade,
  e são inertes de propósito (`pointer-events: none` e `aria-hidden`);
  conferido no navegador, não só no comentário.
- `depois-dark-social-1440x900.jpg` — o Social no PC. Foi esta foto que
  mostrou o aviso vermelho sumindo dentro da aba vermelha.
- `depois-dark-chat-360x800.jpg` — a conversa no telefone, com o campo de
  escrever acima da barra de baixo (o item D9).
- `depois-dark-sessao-360x800.jpg` — o Modo Foco, com as duas saídas no
  rodapé em vez de escondidas.
- `depois-dark-paisagem-844x390.jpg` — o telefone deitado: o cabeçalho
  numa linha só, medido em 58px.
- `depois-dark-contexto-1920x1000.jpg` — a coluna "Continuar", que só
  existe a partir de 1600px e nunca tinha sido fotografada.
- `depois-dark-pasta-1920x1000.jpg` — a mesma largura, dentro de uma
  pasta: é o caso que quebrava antes do invólucro da estante.

## A varredura (`varredura.mjs`)

As fotos acharam três defeitos que 4.400 testes não viam. Dois deles
tinham causa procurável, e este harness procura — em oito larguras, em
cada tela e camada que ele consegue abrir. As larguras incluem as
BORDAS de propósito (320, 1920 e o telefone deitado): foi só ao
acrescentá-las que a varredura passou a achar coisa, e os dois defeitos
que ela achou moravam exatamente lá.

1. **Algum `position: fixed` está preso?** `fixed` não é sempre relativo
   à janela: qualquer ancestral com `transform`, `filter`, `perspective`,
   `contain: paint` ou `will-change` vira o bloco de contenção dele. Foi
   o que aconteceu com a folha de busca, escrita dentro de um cabeçalho
   que tem `will-change: transform`.
2. **A página ficou mais larga que a janela?** Um item de grade sem piso
   explícito vale o min-content do conteúdo — e o min-content de uma capa
   é a largura **intrínseca** da imagem. Por isso as capas do harness são
   1200×1800 e não miniaturas: com miniaturas, a primeira varredura
   passou verde por cima do defeito.

```
cd app-react
VITE_SUPABASE_URL=https://estanty-demo.supabase.co \
  VITE_SUPABASE_ANON_KEY=demo npx vite build
npx vite preview --port 4173 --host 127.0.0.1 &
node ../docs/telas/varredura.mjs
```

Ele imprime uma linha por caso no `stderr` (para dizer onde parou, se
parar) e o relatório no `stdout`. Casos marcados `(pulado)` são portas
que aquela largura não tem — a lupa do celular no PC, o `⋯ Mais` acima de
1200px —, e não defeitos.

### Ela roda sozinha, num fluxo próprio

`.github/workflows/varredura.yml` — **uma vez por semana** (segunda de
manhã, UTC) e **sob demanda** pelo `workflow_dispatch`, que é quando ela
paga: depois de mexer em layout.

Ela não entra no `ci.yml`, e são três motivos: o Playwright são ~200 MB e
não é dependência do app (o `npm ci` de quem só quer rodar o Estanty não
pode pagar por uma ferramenta de documentação); ela precisa de navegador
e de servidor de pré-visualização de pé; e leva ~12 minutos, que em todo
PR é caro. O fluxo instala o navegador só dentro do job dele, com
`npm i --no-save` — o `package.json` não muda.

O job fica **vermelho** se a varredura relatar qualquer caso, e publica a
saída no resumo do job e como artefato: a lista de casos pulados diz o
que ela NÃO olhou, e essa informação só existia no terminal de quem
rodava à mão.

Duas variáveis de ambiente, com o valor de hoje como padrão:
`VARREDURA_URL` (o endereço da pré-visualização) e `PLAYWRIGHT_MODULE`
(o caminho do pacote, para quando ele não estiver ao lado do harness —
a resolução de ESM parte do arquivo que importa, não de onde se roda).

## Medido a 360×800, no par de fotos

| | antes | depois |
|---|---|---|
| altura do cabeçalho | 148px | 56px |
| campos de busca na tela | 2 | 1 (a lupa abre a camada) |
| primeira obra começa em | y ≈ 545 | y ≈ 370 |
| rótulo nos destinos de baixo | não | sim |

## Os três defeitos que só a foto pegou

Nenhum dos 4.400 testes viu, porque nenhum deles mede pixel:

1. **O botão de recolher o rail nascia atrás da faixa escura.** O
   cabeçalho do PC cresceu 36px ao ganhar a linha de contexto, e o vão
   de cima do rail era `200px` escrito à mão com "187px medidos" no
   comentário ao lado. O teste exigia `> 150` e continuou verde o tempo
   todo. Hoje o vão é `calc(var(--mast-altura) + 14px)`, e o teste guarda
   o mecanismo. (Depois disso o dono mandou tirar as duas peças desta
   frase: a linha de contexto do cabeçalho e o próprio botão de recolher.
   O defeito é histórico; a lição sobre medida escrita à mão, não.)
2. **Dois campos de busca no celular.** A busca virou destino (a lupa do
   cabeçalho abre uma camada) e o campo antigo da barra ficou para trás,
   gastando 60px antes da primeira obra.
3. **As alças do Perfil apareciam decapitadas.** Um `overflow: hidden`
   posto para a régua vermelha respeitar o canto arredondado cortava o
   selo rotacionado que cada cartão pendura para fora da borda de cima.
   O raio no pseudo-elemento resolve sem cortar nada.

E um quarto, de produto: numa estante VAZIA, a barra da meta semanal
dizia "0 / 30 — faltam 30 capítulos" e a dica rotativa falava de pastas,
as duas em cima do convite para adicionar a primeira obra.
