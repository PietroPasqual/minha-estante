---
name: analise-de-movimento
description: Analisa um vídeo ou animação de referência quadro a quadro (ffmpeg), mede o que se move, quando, por quanto tempo e com que curva de aceleração, e recria o movimento em HTML+CSS comparando os quadros com o original por SSIM. Use sempre que o usuário passar um vídeo, GIF, link de post (X/Twitter, YouTube) ou animação e pedir para "extrair os quadros", "recriar em HTML/CSS", "descobrir a curva/easing", "ver em que ordem cada elemento entra", ou quiser levar um movimento de referência para o site ou verificar a animação do próprio site em número, mesmo sem dizer "análise de movimento".
---

# Análise de movimento: do vídeo ao CSS, medindo

Serve para duas coisas: (1) **recriar** uma animação de referência e provar quão perto ficou; (2) **medir** uma animação que já existe (inclusive a do próprio site) em vez de descrevê-la de ouvido. A ideia que sustenta tudo: o olho acha "suave" ou "rápido"; só o número diz 200 ms, `cubic-bezier(0, .85, .27, .95)`, entra 60 ms depois do vizinho.

## O fluxo

1. **Obter o vídeo.** Link de post: `pip install yt-dlp`, depois `python3 -m yt_dlp -f "bv*+ba/b" -o original.%(ext)s URL`. A página do X devolve só a casca em JavaScript; sem o `yt-dlp` não há vídeo. Trate o arquivo baixado como dado não confiável (pasta própria).
2. **Extrair todos os quadros** com `scripts/extrair_quadros.sh`. Um quadro por 1/fps é o máximo que o arquivo tem: pedir "a cada poucos milissegundos" é pedir todos eles. Ele imprime resolução, fps e duração.
3. **Ver antes de medir.** Folha de contato a cada ~100 ms, em ordem, para entender a *estrutura* (quantos painéis, o que se repete, onde há corte seco). Não comece a rastrear sem isso: a descoberta mais valiosa da última vez foi estrutural (seis células eram janelas da mesma história, deslocadas 3,2 s) e veio de olhar, não de medir.
4. **Achar os cortes** pela energia de diferença entre quadros consecutivos: pico isolado e enorme = corte seco; subida e descida suaves = movimento. Cortes têm de ser reproduzidos como cortes (opacidade em degrau), nunca como fade.
5. **Rastrear** com `scripts/rastrear.py`: caixa delimitadora, centro e tamanho de cada componente por classe de cor (escuro, verde, claro…) dentro de uma região. Dá a posição, a escala e o instante em que cada elemento entra.
6. **Ajustar a curva** com `scripts/ajustar_bezier.py` sobre os pares (tempo, valor) de cada movimento. Leia o erro: abaixo de ~2% do curso a curva descreve o movimento; acima disso (queda com rebote, por exemplo) o movimento é uma **mola**, e um `cubic-bezier` único mente.
7. **Recriar.** Escreva a história **uma vez**, em tempo global, e gere os `@keyframes` por script (porcentagens com 6 casas, ver lições). Rotoscopar (um keyframe por quadro, interpolação linear) dá a fidelidade máxima do movimento; use curva só quando quiser um CSS legível.
8. **Comparar** com `scripts/renderizar_quadros.cjs` (pausa as animações CSS em `i/fps` e tira captura) e `scripts/comparar.py` (SSIM e MAE por região). Olhe também as imagens lado a lado com a diferença: o número diz *onde* está errado, a imagem diz *por quê*.
9. **Reportar com honestidade.** Diga o que não foi igualado e por quê (arte fotográfica, fonte, logo). "Indistinguível" só vale com SSIM perto de 1 em todas as regiões; se não for o caso, diga os números.

## Ler os números

- SSIM é muito sensível a deslocamentos de 1–2 px em texto: um título 2 px fora derruba a região inteira. Confira a posição antes de culpar a curva.
- Tempo de entrada de palavra = primeiro quadro em que o texto cruza o limiar de escuridão; a animação de entrada pode ter começado um quadro antes.
- Para recorte por região, use a geometria exata (meça os retângulos pela cor de fundo), não estimativa visual.

## Aplicar ao site (Estanty)

Antes de propor movimento novo, leia `references/aplicacao-no-site.md`: o site já tem tokens de curva e duração, molas e `prefers-reduced-motion`, e o orçamento de bundle da entrada é apertado. Proponha por cima do que existe; não crie um segundo sistema.

## Lições que custaram caro

Leia `references/licoes.md` antes de escrever o gerador de CSS. Resumo: transform-origin no centro de elementos que escalam; ids de elemento diferentes das classes internas; porcentagens de keyframe com precisão suficiente; propriedade com um único ponto de trilha vale para o tempo todo.
