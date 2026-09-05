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
   o mecanismo.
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
