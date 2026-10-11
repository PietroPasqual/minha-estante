# Fumaça do Vampiro

`vampiro-fumaca.webp` é uma textura transparente criada com Image Gen para
reproduzir a versão simplificada da aura escolhida pelo dono do Estanty.
A mesma imagem é compartilhada pelas duas laterais e por todos os avatares;
o filtro da moldura mantém a fumaça neutra e colore somente o brilho com
o acento escolhido. O Vite versiona o arquivo para o cache do app.

A arte contém apenas a fumaça, com o centro transparente. O componente
recorta uma coluna nas coordenadas originais de 1254 × 1254 px e espelha
o outro lado. O arquivo é exportado a 768 × 768 px para conservar a
textura nos avatares sem carregar o original maior. Movimento e dissipação são feitos
pelo SVG; com menos movimento ativado, fica apenas a camada estática.
