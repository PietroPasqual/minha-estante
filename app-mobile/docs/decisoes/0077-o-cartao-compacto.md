# 0077 — O cartão compacto da Estante

Data: 2026-12-08
Situação: aceita no código; falta o olho do dono no aparelho (regra 11)
Contexto do passo: Passo 1 do roteiro "Estanty mobile: o essencial". Na
prévia em 412×915, a lista da Estante mostrava cerca de 1,3 obra por
tela: o cartão empilhava selo de status, capa com nome, linha divisória,
capítulo e barra, e passava de 240 pontos de altura.

## O que mudou

Só a disposição do `CartaoDaObra`. O desenho de cada peça é o do ADR 0073.

- **Duas colunas.** A faixa do status continua na borda esquerda. Depois
  dela, a capa à esquerda e, à direita, de cima para baixo: o nome (Anton,
  caixa alta, até 2 linhas), os selos, o capítulo com o `+1` ou o Reler,
  e a barra.
- **A capa cresceu para 80×118** e abre a obra no toque, com o mesmo
  toque longo de seleção. Ela fica fora do leitor de tela: o único
  "Abrir …" acessível continua sendo o do nome, com o mesmo rótulo e a
  ação de mover (ADR 0072).
- **O selo do status entrou na fileira dos selos**, à frente dos outros.
  Com ele, vão até dois selos; com `ocultarStatus` (numa aba de status),
  até três, como antes. A fileira quebra a linha se precisar.
- **A estrela fica no canto**, por cima, e o nome reserva o espaço dela.
  Continua um alvo irmão de 44, fora do botão de abrir.
- **A linha divisória saiu.** O capítulo e a barra já separam o bloco.
- **O número do capítulo desceu de 28 para 24**, para a coluna caber perto
  da altura da capa. Segue em Anton, com o sublinhado de 3.
- **Abaixo de 360 de largura:** capa de 60×88, respiro de 8 em vez de 12,
  e a fileira do capítulo quebra a linha em vez de cortar.
- **O esqueleto da Estante** passou de 132 para 146, a altura do cartão novo.

## Medido na prévia

- 412×915, aba Todos: cerca de 2,7 obras por tela; numa aba de status,
  cerca de 3. Antes, 1,3.
- 320: nada é cortado. O Reler, mais largo que o `+1`, ainda desce uma
  linha ao lado de "CAP. 95", alinhado à direita.

## O que este ADR revê

- **ADR 0073:** a ordem das peças (selo de status e estrela no alto, capa
  com o nome, linha, capítulo) deu lugar às duas colunas. O desenho de cada
  peça não mudou.

## Testes

- `desenho-do-site.test.tsx`: a capa abre a obra e fica fora do leitor de
  tela, com um só "Abrir"; a capa é 80×118 e 60×88 abaixo de 360; com o
  status, até dois selos, e sem ele, até três.
- `aba-estante`, `estante-tela`, `selecao-tela`, `fim-tela` e
  `novidades-tela` passaram sem mudança.

## Rollback

Reverter o commit. Nada no banco, nada de dependência nova.
