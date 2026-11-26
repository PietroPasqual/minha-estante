# 0054 — O movimento reduzido e o texto ampliado

Data: 2026-10-06
Situação: aceita
Contexto do passo: Passo 14 do prompt mestre ("acessibilidade, desempenho e
endurecimento"), na parte que não pede aparelho

## O que o diagnóstico mediu

- **O texto do sistema:** nenhum `allowFontScaling={false}`. Tudo cresce
  com o tamanho de texto escolhido no aparelho. Há um
  `adjustsFontSizeToFit`, no número grande das Estatísticas, que encolhe
  para caber em duas linhas; ele fica.
- **As caixas de tamanho fixo:** 17 alturas fixas no código. As que prendem
  texto prendem **símbolos**:
  - o ✓ das três caixas de marcar (Importar, anotações, seleção), em 22 a
    24;
  - o −1 e o +1 do detalhe da obra, em 48;
  - as setas que reordenam as insígnias do Perfil, em 44.

  Com o texto no máximo (o iOS amplia até cerca de 3×), o símbolo vaza da
  caixa ou é cortado.

- **O movimento:** nenhuma `Animated` e nenhum `reanimated`. Só as três
  folhas que sobem de baixo (`Modal` com `slide`) se mexem, e elas não
  olhavam o "reduzir movimento" do sistema.

## Decisões

### As folhas respeitam o "reduzir movimento"

`src/design/acessibilidade.ts` traz o hook `useMovimentoReduzido`:

- ele lê o ajuste do sistema (`AccessibilityInfo`);
- começa desligado, que é o padrão do sistema;
- acompanha a mudança com o app aberto;
- solta a escuta ao sair;
- se o sistema não responde, fica desligado, e a falha vai ao registro.

Com ele ligado, as três folhas (os filtros da Estante, a ficha da
Descobrir e a escolha do título no Perfil) **só aparecem** (`fade`), em
vez de deslizar.

A navegação entre telas usa a transição nativa da pilha, que é do sistema,
e ficou como está.

### Os símbolos em caixa fixa param em 1,5×

`ESCALA_MAXIMA_DO_SIMBOLO = 1.5`, aplicado com `maxFontSizeMultiplier`
**só** nos seis símbolos. O sentido deles também chega pelo rótulo
acessível e pelo estado (marcado, desligado), e **o texto de verdade
continua crescendo sem teto**.

Um teto em todo o texto foi descartado: tiraria de quem precisa o tamanho
que o sistema dá.

### O código-fonte garante

O teste (`movimento-e-escala.test.tsx`) confere no código-fonte:

- que nenhum `allowFontScaling={false}` aparece em `app/` nem em
  `src/componentes/`;
- que **toda** `Modal` usa `entradaDaFolha(movimentoReduzido)`. Uma folha
  nova que deslize sempre falha o teste;
- que os seis símbolos têm o teto.

Ele também desenha a folha dos filtros nos dois estados e o ✓ da caixa de
marcar.

## De passagem: o portão pegou um caso lento

A primeira rodada do portão falhou um caso por tempo (5 s). Era o primeiro
desenho da folha dos filtros, com a cobertura ligada e o cache frio. Ele
ganhou o aquecimento num `beforeAll` de 30 s, como os outros testes de
tela, e passou em 8 de 8 execuções paralelas com o cache frio.

## Mutações

**Doze mutantes, 12 pegos.** Eles cobriram:

- a leitura do sistema, a escuta, a escuta solta e o registro da falha;
- a troca de `fade` e `slide`, e o valor do teto;
- as três folhas, uma a uma;
- o teto no −1, no ✓ da seleção e no ✓ das anotações.

## Custo

Bundle **+1.770 bytes** no iOS (5.095.481) e **+1.699** no Android
(6.362.281), numa cópia limpa. **A folga caiu para 15 KiB.**

## Riscos

- **Nada disto rodou num aparelho.** Ver a folha esmaecer com o "reduzir
  movimento" ligado, e o texto no máximo sem nada cortado, é coisa de
  aparelho.
- **O 1,5× é uma escolha de desenho.** Se um símbolo ainda vazar no
  aparelho, a caixa cresce, ou o teto baixa.
