**Alvo e evidências**

Aura da moldura Vampiro: opção 1 simplificada escolhida pelo dono, agora
com movimento interno nos redemoinhos. Morcegos continuam estáticos;
a textura aprovada, a borda, as caveiras e as outras molduras são preservadas.

- Fonte: `/workspace/generated_images/exec-b664154f-cf19-4e35-855b-f5fe1a5e833a.png`,
  1254 × 1254 px, imagem conceitual estática.
- Comparação conjunta inspecionada:
  `docs/telas/moldura-vampiro-fumaca-referencia-comparacao.png`.
  Fonte normalizada a 560 × 560 px; componente real no Chromium,
  viewport 560 × 560 CSS px, DPR 1, tema escuro, instante de 3 segundos.
- Vídeo do componente: `docs/telas/moldura-vampiro-aura-organica.mp4`,
  560 × 560 px, 24 fps, 12 segundos.
- Capturas responsivas e de cores:
  `/workspace/scratch/estanty-moldura-redemoinhos-{celular,violeta,branco,preto,parada,reduzida}.png`.
  Viewports de 390 e 1080 CSS px, DPR 2, temas claro/escuro e
  avatares de 220/240, 84, 44 e 36 px.
- Relatórios de navegador:
  `/workspace/scratch/estanty-vampiro-redemoinhos-qa.json`,
  `/workspace/scratch/estanty-vampiro-redemoinhos-browser-qa.json` e
  `/workspace/scratch/estanty-vampiro-referencias-intactas.json`.

**Achados e decisões**

- [P2 corrigido] Antes a textura inteira apenas deslizava; suas dobras
  não giravam. O shader agora deforma três regiões por lateral, em sentidos
  alternados, com influência que se dissipa na borda. Duas fases alternam
  a deformação sem fazer a fumaça voltar para trás no reinício.
- [P2 corrigido] A renderização inicial em DPR 2 custava demais no
  Chromium por software: mediana de 83,3 ms e p95 de 183,3 ms entre quadros.
  A fumaça passou a usar uma amostra por CSS px, com largura máxima de
  512 px. O acabamento dos morcegos e ornamentos continua em SVG nítido.
  Medição final isolada: mediana de 16,7 ms, p95 de 66,7 ms e 13 intervalos
  acima de 50 ms em 180 amostras. A versão anterior, sem redemoinhos,
  mediu 16,7/49,9 ms e 3 intervalos acima de 50 ms. Há custo adicional;
  estes números são de software, não de um telefone físico.
- A comparação final conserva a fumaça escura e o brilho discreto da
  referência, com dobras mais enroladas durante o movimento pedido.
  Fundo, letra P e acabamento dos ornamentos diferem da imagem conceitual
  porque são os componentes existentes do site.
- Nenhum P0/P1/P2 visual pendente identificado nas capturas inspecionadas.

**Verificação**

- As amostras em 0, 1,5, 3, 4,5, 6, 9 e 12 segundos têm dois morcegos e
  quatro asas com geometria e posição idênticas. Os pixels da fumaça mudam;
  o estado inicial e final fecha. A leitura dos pixels do canvas confirma
  alfa zero sobre toda a área da foto em cada um dos 289 quadros avaliados.
- O brilho acompanha os acentos padrão, violeta, branco e preto; não há
  overflow horizontal ou erro JavaScript do componente.
- Sem WebGL ou após perda de contexto, o SVG de reserva fica visível.
  Movimento reduzido desde o carregamento não monta canvas nem animações
  SVG. Sua ativação durante o uso pausa a nova fumaça e mostra a reserva.
  Sair da viewport interrompe novos desenhos; retornar retoma a animação.
- Avatares pequenos ficam estáticos. As outras 12 molduras têm estrutura
  idêntica em 24 comparações, paradas e animadas, normalizando apenas IDs.
- 218 testes passaram: molduras, perfil, motor existente e 8 testes de
  carregamento, fallback, pausa, preferência de movimento e descarte.
  ESLint, Prettier, TypeScript, build e orçamento passaram. Entrada de
  250,7 kB gzip (teto 252 kB); motor novo adiado de aproximadamente 3,4 kB.
  Nenhuma biblioteca adicional ou alteração em serviços de dados.

Os avisos locais de credenciais ausentes e HMR bloqueado são prévios;
a captura isola o componente e não testa autenticação. Safari/WebKit não
foi validado: o ambiente não dispõe das bibliotecas necessárias para
executá-lo. A conferência em Safari e em telefone físico segue como limite
da validação, especialmente para canvas dentro de SVG foreignObject.

**Implementation Checklist**

- [x] Textura aprovada e brilho discreto na cor do perfil.
- [x] Redemoinhos locais, subida, dissipação e reinício contínuo.
- [x] Morcegos estáticos e centro da foto transparente.
- [x] Temas, cores, tamanhos e movimento reduzido verificados.
- [x] Fallback, pausa fora da tela e descarte de recursos conferidos.
- [x] Outras molduras preservadas; vídeo e comparação atualizados.

final result: passed
