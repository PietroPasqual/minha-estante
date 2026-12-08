# 0083 — Uma fonte para cada papel

Data: 2026-12-08
Situação: aceita no código nas quatro abas, na página da obra e nos
componentes que elas usam; perfil, estatísticas e formulários ficam para
um segundo passo. Falta o olho do dono no aparelho (regra 11).
Contexto do passo: Passo E3 do roteiro "Estanty mobile: o essencial".

## A regra

- **Anton:** título de aba, nome da obra e número do capítulo. A marca
  "Estanty" continua nele, porque é o logotipo.
- **Space Grotesk:** títulos. Isso inclui os títulos de seção, o título
  das telas abertas por cima, das folhas, das confirmações e dos cartões
  do cronômetro.
- **Archivo:** todo o resto, inclusive os números grandes.
- **Texto de apoio com 13 ou mais.** Selos e abas podem ser menores.
- **Caixa alta só em selos e abas.** O Anton fica em caixa alta onde
  já estava (título de aba e nome da obra): é a cara do app, a mesma do
  site.

## O que mudou

- **A família `contador` passou a ser o Archivo ExtraBold.** Antes era o
  Space Grotesk. Como é um token, a mudança vale para o app inteiro: meta
  da semana, cronômetro, estatísticas, perfil, importação.
- **Página da obra:** o nome e o capítulo grande passaram para o Anton,
  como no cartão da Estante. O "−" passou para o Archivo.
- **Sessão do Ler:** o número do capítulo passou para o Anton. A unidade
  ("cap.") ficou em Archivo 13, como no cartão. O estado ("Lendo",
  "Sessão pausada") deixou a caixa alta e subiu para 13. O nome da obra
  passou para o Archivo.
- **Nomes de obra em listas** (Home, Ler, Populares da Descobrir) passaram
  para o Archivo negrito. O Anton em tamanho pequeno e em caixa alta
  ficaria apertado.
- **Para o Archivo saíram do Space Grotesk:** o `+1`, a inicial da capa e
  do avatar, o nome na lombada, a posição nas Populares, o capítulo sobre
  a capa na grade, o ✕ do aviso e o rótulo das ações de deslizar.
- **Caixa vazia:** o título saiu do Anton em caixa alta para o Space
  Grotesk de título de seção ("Ainda sem nada em alta").
- **Caixa alta e tamanho:** saíram da caixa alta e foram a 13 o "Meta da
  semana", o "cap."/"ep." do cartão, o estado da sessão na Home, o rótulo
  do banner de streaming e os grupos da folha de filtros. Foram a 13 o "N
  obras" da pasta, o progresso da grade, o "1 dia" da meta, o texto dos
  cartões das Populares, a data dos últimos progressos, o "↻ Trocar" e o
  contador dos campos de formulário.

## O que ficou como estava

- **Selos pequenos:** o status do cartão (11, caixa alta), os selos de
  tipo e gênero (12), "Arquivada", o "+N" do leque da pasta e o selo
  "Pasta".
- **Abas:** as abas de status da Estante (12,5, caixa alta) e os rótulos
  da barra de baixo (12).
- **O botão das Populares** continua com 12. Com mais, "Ver na estante"
  quebra em duas linhas no cartão estreito (ADR 0057).
