# 0083 — Uma fonte para cada papel

Data: 2026-12-08
Situação: aceita no código no app inteiro, em duas partes (as abas e a
página da obra; depois perfil, estatísticas e formulários). Falta o olho
do dono no aparelho (regra 11).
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

## Segunda parte: perfil, estatísticas e formulários

- **Números grandes saíram do Space Grotesk para o Archivo ExtraBold:**
  os dias seguidos do perfil, os números das estatísticas, as caixas de
  número do perfil e as contagens da sincronização.
- **Outros textos que não são título passaram para o Archivo:** o nome da
  obra na lista do perfil, o texto do botão de entrar e o símbolo dos
  botões de subir e descer do perfil.
- **Saíram da caixa alta e foram a 13:** os rótulos dos cartões do perfil
  ("Diário", "Favoritos", "Estatísticas"), os rótulos das caixas de
  número, "Últimos 6 meses", os rótulos das estatísticas, os rótulos dos
  campos do entrar e o rótulo do cartão do assistindo. O título da folha
  "TÍTULO DA CONTA" virou "Título da conta".
- **Foram a 13:** os textos de apoio do perfil (recorde, diário, meses,
  dias, nomes sob as capas, legenda das estatísticas), as dicas e os
  rótulos da nova obra, a sinopse da busca na nova obra e no editar, o
  assistindo, a dica do personalizar, o progresso das conquistas e o "Ver"
  da senha. A coluna dos dias no diário passou de 44 para 52 de largura,
  para o dia caber com a letra maior.

### O que ficou como estava

- **Os rótulos dos gráficos das estatísticas** (valores, semanas, notas,
  "menos" e "mais") continuam com 11. Com 13, os rótulos das colunas
  estreitas se encavalariam em 320. Cada coluna já é lida por inteiro no
  leitor de tela.
- **Selos:** "Leitor", o título ao lado do nome no perfil e as tags na
  prévia da nova obra e do editar.
- **A escolha "Busca / Manual" do editar**, que funciona como abas.
- **Títulos em Space Grotesk:** o nome da pessoa no perfil e no
  personalizar, "Acervo", os títulos de seção do assistindo e do entrar e
  o título do aviso de configuração.
