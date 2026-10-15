# Fumaça do Vampiro

`vampiro-fumaca.webp` é uma textura transparente criada com Image Gen para
reproduzir a versão simplificada da aura escolhida pelo dono do Estanty.
A mesma imagem é compartilhada pelas duas laterais e por todos os avatares;
o filtro da moldura mantém a fumaça neutra e colore somente o brilho com
o acento escolhido. O Vite versiona o arquivo para o cache do app.

A arte contém apenas a fumaça, com o centro transparente. O componente
recorta uma coluna nas coordenadas originais de 1254 × 1254 px e espelha
o outro lado. O arquivo é exportado a 768 × 768 px para conservar a
textura nos avatares sem carregar o original maior.

Nos avatares grandes animados, `FumacaVampiroViva` carrega sob demanda um
canvas WebGL para as duas laterais. O shader de `lib/fumacaVampiro.js`
deforma as dobras em redemoinhos locais, com subida e dissipação contínuas.
Morcegos e ornamentos continuam vetoriais. A fumaça usa até uma amostra
por CSS px, largura máxima de 512 px e 30 quadros/s; pausa fora da tela.
O SVG estático permanece disponível quando há preferência por menos
movimento, falha no WebGL ou perda de contexto. Avatares pequenos usam
somente essa versão estática.
