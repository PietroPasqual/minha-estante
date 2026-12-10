# 0078 — O cartão que só informa

Data: 2026-12-08
Situação: aceita no código, na Home, nas telas do segundo complemento e no Perfil; falta o olho do dono no aparelho (regra 11)
Contexto do passo: Passo E1 do roteiro "Estanty mobile: o essencial". Os
cartões, os campos, as abas e os botões usavam a mesma borda de 2 na
tinta, e tudo pedia atenção ao mesmo tempo. A regra do roteiro: borda de 2
na tinta para o que se toca, e borda de 1 no `contorno` para o que só
informa.

## O que mudou

- **`borda.fina` (1)** entrou nos tokens, ao lado de `padrao` (2) e
  `enfase` (3).
- **O `Cartao` ganhou a variante `discreto`:** borda de 1 no `contorno`,
  fundo `surface`. Sem ela, o cartão é o mesmo de antes, e os outros usos
  não mudaram. A `cor` de destaque, quando passada, continua valendo.
- **Na Home, só a Meta da semana usa o discreto.** A sessão em andamento
  e as obras da mesa continuam com a borda de 2 na tinta: as duas são
  tocáveis inteiras. Dentro da meta, o atalho das Estatísticas segue sendo
  uma linha tocável, com o ícone e a seta.

O `contorno` já passa de 3:1 sobre `paper` e `surface` nos dois temas
(`contraste.test`, WCAG 1.4.11), então a borda fina ainda desenha o
limite do bloco.

## O que este ADR revê

- **ADR 0066:** "toda borda de caixa sai da `linha` e da `contorno` para a
  tinta" deixa de valer para o cartão que só informa. A borda de 2 na tinta
  continua sendo a regra para cartões tocáveis, campos, chips, abas e botões.
- **ADR 0070:** nada é desfeito. Os controles que se veem continuam com a
  borda na tinta. Este ADR só separa deles o que não é controle.

## O que fica para depois

- **Dentro da meta, a barra e o selo da sequência ("1 dia")** ainda usavam
  a borda de 2 na tinta. Tratado no complemento abaixo.
- **As outras telas:** o cartão do topo da aba Ler, os blocos das
  Estatísticas e outros cartões informativos. Tratado no segundo
  complemento abaixo.
- **O Perfil** tem desenho próprio (ADR 0062). Tratado no terceiro
  complemento abaixo.

## Complemento: o miolo da meta

O dono pediu para tratar as bordas grossas dentro da meta.

- **A barra da semana** perde o contorno de 2 na tinta e fica com 10 de
  altura (era 12): só a trilha `surface2` e o preenchimento, como a barra
  das obras em "Em cima da mesa". O nome acessível não muda.
- **O selo da sequência** passa à borda de 1 no `contorno`, a mesma do
  cartão. O fundo e a chama seguem dizendo se hoje já foi lido.
- **A divisória** acima de "Estatísticas" passa de 2 para 1.

Nada dentro da meta fica mais grosso que a borda do cartão.

## Complemento: as outras telas

O dono aprovou o resultado na Home e pediu para seguir. Passam ao discreto
os cartões que só informam:

- **Ler:** o cartão do topo ("Comece o cronômetro agora…"). Como a meta,
  ele não é tocável inteiro; o "Começar a ler" dentro dele segue com a
  borda dele.
- **Estatísticas:** os quadros de número.
- **Conquistas:** o cartão de cada uma. A barra de progresso perde o
  contorno de 2 na tinta, como a da meta: nada dentro do cartão fica mais
  grosso que a borda dele.
- **Sincronização:** o quadro das contagens.
- **Privacidade:** o quadro de quem vê o quê.
- **Dados:** o aviso das anotações privadas e a prévia da importação.

Ficam com a borda de 2 na tinta os cartões tocáveis inteiros (obra, mesa,
pasta, populares do Descobrir), as listas de ajustes, as superfícies com
controles (a sessão em andamento e a sessão antiga na Ler, o cronômetro, o
contador da obra, as seções de editar e de nova obra, os ajustes do
Assistindo, os formulários) e o banner do Assistindo, que leva a cor de
destaque.

## Complemento: o Perfil

O dono pediu para seguir com o Perfil.

- **Os cartões de seção** (Lendo agora, as duas Estatísticas, Diário e
  Obras favoritas) passam à borda de 1 no `contorno`. Não são tocáveis
  inteiros: o botão de recolher e os itens de dentro têm os deles.
- **Os cartões de identidade** (Leitor, Sequência, Título e Insígnias)
  continuam com a borda de 2 no tom do destaque. É ela que separa quem você
  é das seções (ADR 0062).
- **As barras** do nível, do Lendo agora e da distribuição dos status
  perdem o contorno de 2 na tinta, como a da meta. A trilha do Lendo agora
  passa de `surface` para `surface2`, senão sumiria no cartão.
- **A linha tracejada da releitura e a caixa do bloco vazio** seguem
  tracejadas, com o traço de 1 no `contorno`.

Ficam com a borda de 2 na tinta o que se toca: as abas Perfil e
Configurações, o Personalizar, o seletor de título, as linhas das
insígnias, o "Ver os outros meses", os botões de recolher e o "Ver
estatísticas detalhadas". O selo do título segue com a borda vermelha.

Este complemento revê o ADR 0062 só na borda dos cartões de seção e no
contorno das barras.

## Testes

- `desenho-do-site.test.tsx`: o discreto tem a borda de 1 no `contorno` e
  a `surface`, e o padrão segue com 2 na tinta.
- `pilha-estatisticas.test.tsx`: na Home, o cartão da meta é o discreto, e
  os outros cartões, não. No complemento: dentro da meta, nada passa da
  borda de 1; a barra não tem contorno e tem 10; o selo tem a borda fina; a
  divisória tem 1.
- No segundo complemento, `ler-tela`, `estatisticas-tela`,
  `sincronizacao-tela`, `privacidade-tela` e `dados-tela`: cada cartão que
  só informa é o discreto, e a barra das conquistas não tem contorno.
- No complemento do Perfil, `perfil-do-site` e `perfil-tela`: o cartão de
  seção tem a borda de 1 no `contorno`, o de identidade segue com 2 no tom
  do destaque, as barras não têm contorno, e as linhas tracejadas têm 1.

## Rollback

Reverter o commit. Nada no banco, nada de dependência nova.

## Complemento: a saúde da fila na Sincronização (Fase 4, passo 3, 10/12)

- **O cartão abre com uma frase sobre a fila**, numa faixa `surface2` com
  uma tarja de 4 à esquerda na cor da gravidade: vermelho quando há
  alterações paradas ("Há alterações paradas, que não sobem sozinhas"),
  dourado quando há alterações esperando e verde quando tudo subiu. A
  frase só aparece depois de uma leitura que deu certo; com erro, fica só
  o aviso.
- **Os números ganham a cor do que querem dizer**: esperando em
  `badgeRatingInk` (o dourado não vira texto), paradas em vermelho, o
  resto na tinta. Zero fica apagado, em qualquer métrica.
- **As métricas se separam por uma linha de 1** em `linha`, sem a bolinha
  de 6 que a proposta sugeria: a cor já está no número.
- **O erro usa o `AvisoDoFormulario`**, como nos formulários da Fase 3.
- **Os botões respondem ao toque numa `View` de dentro**; o `Pressable`
  guarda o 48, a borda e o canto.

### Testes

`sincronizacao-tela.test.tsx`: a tarja e a frase para os três estados,
nenhuma tarja com erro, as cores dos números e as divisórias, o zero
apagado e o fundo de toque na peça de dentro.
