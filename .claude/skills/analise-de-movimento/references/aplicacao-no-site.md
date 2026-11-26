# O que o estudo de movimento ensina ao Estanty

Escrito depois de medir uma animação de produto (6 painéis, 4 s, loop) e de olhar o que o site já faz. **Nada aqui foi implementado no app**; é a leitura do que vale a pena e do que custa.

## O que o site já tem (conferido no código)

- Curva única `--ease: cubic-bezier(.16,1,.3,1)` em `styles/index.css`: saída exponencial. É a mesma família que medi no vídeo (o "pop" do mascote deu `(0, .85, .27, .95)`; a pílula, `(.47, .79, 0, .88)`). Ou seja: a escolha do site está certa, não precisa trocar.
- Só duas durações: `--dur-curta: 140ms` e `--dur-media: 220ms` (decisão D12 do redesenho: teto de 120–280 ms).
- Molas no `motion/react` em `Modal`, `Camada`, `Segmentado`, `BottomNav` (rigidez 420–520, amortecimento 36–42, quase criticamente amortecidas: pouco ou nenhum rebote).
- `prefers-reduced-motion` respeitado no CSS e em `lib/media.js` (`prefereMenosMovimento`).
- **Nenhum escalonamento** (`stagger`) em lugar nenhum, e nenhum teste que meça movimento.

## Diferença de domínio (importante)

O vídeo é coreografia de **marketing**: movimentos de 200 ms a 1,6 s, personagens, cortes. O site é **ferramenta de uso repetido**: 120–280 ms. Não copie as durações do vídeo; copie o *método* e três ideias de forma.

## Ideias de forma que valem (em ordem de custo/benefício)

1. **Medir o movimento do site (custo de bundle zero).** O harness do skill (`renderizar_quadros.cjs` + `comparar.py`) pausa as animações em `i/fps` e mede. Dá para testar de verdade o que D12 promete ("teto verificável"): amostrar quadros de uma transição e checar que ela termina em ≤ 280 ms e que, com `prefers-reduced-motion`, o estado final aparece sem o caminho. Limite: só enxerga animações da Web Animations API/CSS; o que o `motion/react` faz por JavaScript em cada quadro precisa ser medido pelo DOM.
2. **Escalonamento curto onde há uma grade que "chega" de uma vez.** No vídeo as palavras entram com 60–130 ms de intervalo e cada uma sobe 4 px em ~130 ms. Em UI, a versão proporcional é 30–50 ms entre itens, no máximo ~6 itens, só na primeira chegada: a grade de populares do onboarding (8 capas) e os resultados de "For you". **Não** na estante principal (listas grandes, uso diário: escalonar é atraso). `motion/react` já está carregado, então o custo é pequeno; desligar com `prefereMenosMovimento`.
3. **Mola com rebote só para o positivo e raro.** A bola do vídeo cai 36 px e passa 8 px (overshoot ~22%, um rebote). No site, as molas são quase sem rebote de propósito (ferramenta, não festa). Reserve um amortecimento menor (~0,45) para momentos de recompensa: conquista desbloqueada, "Chegou ao fim", o sorteio. Nunca em navegação.
4. **Elemento que atravessa a cena (elemento compartilhado).** O mascote do vídeo é o mesmo objeto de cena em cena, e é isso que dá continuidade. O equivalente no site é a **capa**: do card para a ficha da obra e do feed para a ficha. `Segmentado` já usa `layoutId` do Motion; estender à capa evitaria o corte seco entre lista e ficha. É a ideia de maior efeito percebido e a de maior custo (JS em duas telas).
5. **Corte seco quando a cena muda de assunto.** No vídeo, cada troca de assunto é um corte, não um fade; a continuidade vem do elemento compartilhado. Vale para trocar de seção (estante → feed): cortar rápido e sem fade longo, em vez de cruzar duas telas.

## Restrição que decide a ordem

A entrada do bundle (`orcamento.json`, teto 264.000 bytes) ficou **12 bytes abaixo do teto** depois da mudança "uma faixa de cada vez" (commit d6a5c2a). Qualquer CSS ou JS novo na entrada estoura o orçamento, e subir o teto é decisão explícita, escrita no `orcamento.json`. Por isso:

- Comece pelo item 1 (teste, zero bytes de produção).
- Itens 2–4 devem viver em pedaços adiados (onboarding, For you e ficha já são `lazy`) e ter o custo medido com `npm run orcamento` antes do commit.
- Se algo precisar entrar na entrada, proponha a subida do teto com o motivo, no mesmo commit.

## Como usar o skill nisto

Para medir uma transição do site: renderize a página com Playwright, dispare a transição, pause com `document.getAnimations()`, extraia a trilha com `rastrear.py` e a curva com `ajustar_bezier.py`; compare com a curva declarada em `--ease`. Se o erro for alto, a transição não está usando o token.
