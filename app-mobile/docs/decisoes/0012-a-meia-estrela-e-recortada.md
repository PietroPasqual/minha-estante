# 0012 — A meia estrela é recortada, e não um caractere

Data: 2026-09-11
Situação: aceita

## Contexto

A nota da web vai de 0,5 em 0,5, e a tela de detalhe precisa desenhar meia
estrela. Existe glifo para isso em Unicode (U+2BE8 e vizinhos), e ele não
está em toda fonte de sistema: onde falta, sai o retângulo vazio — a pessoa
vê a própria nota virar um defeito de renderização.

A primeira versão deste componente usava esse glifo. O app embarca Anton e
Archivo, nenhuma das duas com cobertura para ele, então o caractere cairia
no fallback do sistema — que é justamente o que varia entre iOS, Android e
versão de Android.

## Decisão

Duas camadas do **mesmo** `★`: uma apagada por baixo, outra cheia dentro de
uma caixa de metade da largura com `overflow: hidden`. A metade é desenhada
com o desenho que já está na tela, então ela existe onde quer que a estrela
inteira exista.

Cada estrela tem duas metades tocáveis — a esquerda dá o meio ponto, a
direita o ponto inteiro. Num toque de polegar não dá para pedir que a pessoa
acerte metade de um alvo, então o alvo vem da **altura**: 44 pt, com 15 pt
de largura por metade. É a troca consciente que o `ALVO_MINIMO` permite
quando a fileira é o controle e não cada metade dela.

Tocar de novo no valor atual limpa a nota. É como se desfaz sem um botão
"limpar" ocupando a linha, e o `accessibilityLabel` de cada metade diz o
valor que ela dá.

## Alternativas descartadas

**Uma biblioteca de ícones.** A regra 10 pede justificativa de peso,
manutenção, licença e permissões para cada dependência nova. Uma fonte de
ícones inteira para desenhar meia estrela não passa nesse teste.

**SVG.** `react-native-svg` já está na lista de `transformIgnorePatterns`,
mas não é dependência declarada do app, e o recorte resolve com zero bytes.

**Só estrelas inteiras.** Mudaria a nota que já está no banco de quem usa a
web: 3,5 viraria 3 ou 4 na primeira vez que a pessoa encostasse no controle.

## Consequências

- `preenchimentoDe` e `rotuloDaNota` são funções puras e testadas; o que o
  teste cobre é a regra, não o desenho.
- "Sem nota" é dito por extenso, e não desenhado como zero: `null` e `0` são
  coisas diferentes, e o leitor de tela diz qual é qual.
