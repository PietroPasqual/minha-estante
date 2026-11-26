# Lições do gerador de CSS (cada item foi um bug real)

1. **`scale` gira em torno do canto.** Com `transform-origin: 0 0` (o padrão deste tipo de gerador), um elemento centrado que escala sai do lugar. Defina `transform-origin` como o ponto de ancoragem (o centro) em cada elemento. Sintoma: o objeto "anda" para baixo e para a direita só quando cresce.
2. **Classe interna igual ao id do elemento.** Se o contêiner de fora e o de dentro têm a mesma classe (`l5`), a regra `#cell .l5 { animation }` pega os dois e a animação é aplicada duas vezes (translateY 80 + 80). Use ids de elemento que não existam como classe em lugar nenhum.
3. **Porcentagem de keyframe com poucas casas.** Dois instantes a 0,05 ms de distância viram a mesma porcentagem após arredondar; o segundo sobrescreve o primeiro e o "corte seco" vira uma rampa de opacidade. Emita 6 casas decimais (loop de 4 s: 0,05 ms = 0,00125%).
4. **Propriedade com um único ponto.** Se só o último keyframe da trilha define `opacity: 0`, a interpolação devolve 0 para o tempo todo (um único ponto vale para tudo). Preencha o valor padrão em todos os pontos antes de acrescentar o ponto final.
5. **Trilha que termina cedo.** Uma palavra cuja trilha acaba 133 ms depois de entrar some. Estenda a trilha até o fim da cena e deixe o contêiner controlar a saída.
6. **Sobra de trilha além do corte.** Pontos posteriores ao corte seco vazam a cena anterior para a seguinte. Corte as listas no instante do corte.
7. **Entrada e saída de existência.** Elemento fora do intervalo da trilha deve ter `opacity: 0` com keyframes de borda (um pouco antes e um pouco depois), senão aparece em rampa nas bordas da janela.
8. **Janelas deslocadas.** Se várias regiões mostram a mesma história com deslocamento fixo, escreva a história uma vez e recorte por região no gerador. Escrever cada região à mão duplica o trabalho e as divergências.
9. **Linha de texto centrada com palavras que entram.** Reserve o espaço das palavras futuras (opacidade 0) para que a linha não se recentre a cada palavra; e anime a largura (e uma margem negativa) de itens que crescem no meio da linha, para o resto se afastar sozinho.
10. **Bola que cai com rebote.** Um `cubic-bezier` só não descreve overshoot e retorno; use mola (no CSS puro, rotoscope; no `motion/react`, `type: "spring"`).
