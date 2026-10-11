**Alvo e evidências**

Aura da moldura Vampiro, opção 1 simplificada escolhida pelo dono. A alteração
se limita à fumaça e ao movimento lateral; os morcegos permanecem estáticos.

- Fonte: `/workspace/generated_images/exec-b664154f-cf19-4e35-855b-f5fe1a5e833a.png`
  (1254 × 1254 px, imagem conceitual estática).
- Comparação conjunta: `docs/telas/moldura-vampiro-fumaca-referencia-comparacao.png`.
  Fonte normalizada a 560 × 560 px; componente capturado em Chromium em
  viewport 560 × 560 CSS px, DPR 1, tema escuro, animação em 3 segundos.
  O avatar mede 340 CSS px; a moldura ocupa a mesma região central da fonte.
- Captura responsiva: `/workspace/scratch/estanty-moldura-fumaca-celular.png`,
  viewport 390 × 760 CSS px, DPR 2. Dois temas e avatares de 220/84/44/36 px.
- Capturas de cores e acessibilidade: `estanty-moldura-fumaca-{violeta,branco,
preto,parada,reduzida}.png`, na mesma pasta temporária.
- Vídeo: `docs/telas/moldura-vampiro-aura-organica.mp4`, 560 × 560 px, 24 fps,
  12 segundos. A fonte não especificava o movimento; a direção aprovada
  foi fumaça subindo devagar, dissipação suave e brilho discreto.

**Findings e histórico de comparação**

- [P2 corrigido] A primeira textura aparecia como um fio estreito em vez de
  fumaça volumosa. Evidência: `estanty-moldura-fumaca-inicial.png` e
  `estanty-vampiro-fumaca-revisao-fina.png`, na pasta temporária.
  Corrigida usando uma arte transparente baseada diretamente nas colunas
  da referência, com recorte que conserva a proporção das dobras.
- [P2 corrigido] Uma textura intermediária achatava os volumes em manchas
  verticais e perdia a aparência da referência. Evidência:
  `estanty-moldura-fumaca-densa.png`. A textura final conserva a forma das
  colunas da imagem escolhida, com menos efeitos adicionais.
- A comparação final conjunta mostra fumaça de carvão com dobras suaves,
  brilho contido e centro livre para a foto. Não há P0/P1/P2 visual pendente.
  Morcegos, caveiras, borda e broches usam a arte existente: diferenças de
  fundo, letra P e acabamento entre a imagem conceitual e o componente são
  preservações intencionais do site, fora do escopo da alteração.

**Superfícies de fidelidade**

- Tipografia e conteúdo: nenhuma mudança em textos, nomes ou tipografia
  do produto. A letra P é apenas o avatar sem foto da captura.
- Espaçamento: proporção e posição da moldura preservadas; a fumaça é
  recortada fora da foto. Não há rolagem horizontal a 390 ou 1080 CSS px.
- Cores: fumaça neutra; apenas o brilho recebe o acento escolhido. Padrão,
  violeta, branco e preto conferidos nos dois temas.
- Imagem: WebP transparente local, versionado pelo Vite, sem imagem de
  terceiros. Nenhum objeto da moldura ou fundo ficou dentro da textura.
  Há um único recurso compartilhado pelas laterais e pelos avatares.
- Movimento: duas camadas por lateral sobem e desaparecem em fases
  diferentes, sobre uma base constante, sem deformação de ruído por quadro.
  O ciclo de 12 segundos fecha; morcegos e asas conservam sua geometria.
  Movimento reduzido deixa só a arte estática. Avatares pequenos ficam
  estáticos nos cenários de uso capturados.

**Verificação e limites**

O componente real foi renderizado e capturado em Chromium. A comparação
conjunta inclui a moldura inteira; não foi necessário um recorte de detalhe
adicional porque a aura e seus contornos estão legíveis a 560 px. A seleção
de moldura e as interações do perfil são cobertas pelos testes existentes.
Nenhuma escrita no banco foi feita.

Console e erros de página conferidos: nenhum erro JavaScript do componente.
O servidor de desenvolvimento tem avisos prévios de HMR bloqueado pelo
ambiente e credenciais locais ausentes; as capturas isolam a moldura e
não verificam autenticação ou serviços de produção.

Na medição isolada de 180 quadros em Chromium headless, o intervalo mediano
ficou em 33,3 ms, com p95 de 66,7 ms; a versão anterior tinha mediana de
33,4 ms e p95 de 133,2 ms. É uma comparação local com renderização por
software, não uma medição de FPS em telefone físico. O filtro de cor é
estático e compartilhado; a animação usa transformações e opacidade nativas,
sem JavaScript por quadro ou biblioteca nova.

**Implementation Checklist**

- [x] Textura fiel à referência escolhida e brilho no acento do perfil.
- [x] Subida lenta, dissipação e continuidade do ciclo.
- [x] Morcegos estáticos e área central da foto livre.
- [x] Temas, cores, tamanhos pequenos e movimento reduzido conferidos.
- [x] Outras 12 molduras comparadas antes/depois, sem mudanças.
- [x] Capturas e vídeo gerados pelo componente real no navegador.

**Follow-up Polish**

Conferência em um aparelho físico e Safari pode complementar a simulação
móvel do Chromium. Não há correção visual necessária identificada.

final result: passed
