# 0078 — O cartão que só informa

Data: 2026-12-08
Situação: aceita no código, na Home e nas telas do segundo complemento; falta o olho do dono no aparelho (regra 11)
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
- **O Perfil** tem desenho próprio (ADR 0062), com cartões de borda na cor
  de destaque, e uma barra de progresso com a borda de 2 na tinta. Fica
  para um passo à parte.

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

## Rollback

Reverter o commit. Nada no banco, nada de dependência nova.
