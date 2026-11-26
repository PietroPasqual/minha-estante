# 0056 — O topo, a margem de baixo e a barra de abas

Data: 2026-10-06
Situação: aceita
Alterada por: ADR 0060 (07/10) — a pessoa do topo das abas abre o Perfil;
a Conta virou "Configurações", a outra aba dele
Contexto do passo: Passo 16a, o que o dono viu no primeiro APK de teste
(ADR 0055), com quatro capturas de tela de um Android de três botões

## O que o dono relatou

- **"Ta bem feinho e cágado."**
- **No Perfil, toda mudança voltava para a tela anterior.** Às vezes a
  anterior não era a Conta, e o "voltar" passava pelo Perfil de novo e
  por outras telas.
- **Não há um botão rápido para a tela inicial.**

## O que as capturas mostraram

1. **O fim da rolagem fica atrás da barra do sistema.** O app desenha de
   ponta a ponta (atrás da barra de status e da de navegação), e a `Tela`
   não reservava espaço embaixo. No Perfil, a linha "3. Arquivista" fica
   embaixo dos botões do Android. **As setas ↑ ↓ ✕ dela ficam exatamente
   onde está o "◁" do sistema.** Na Conta, o mesmo com "Aparência".
2. **A porta da Conta (a bolinha vermelha) estava em toda tela**, inclusive
   na própria Conta e no Perfil. Cada toque fazia `push("/conta")` e
   empilhava uma Conta nova sobre a outra.
3. **O topo das telas abertas por cima não tinha "voltar" nem "início".** O
   "≡" à esquerda é só a marca, e a bolinha vermelha não parece botão.
4. **A barra de abas reservava uma quinta vaga, vazia, para a Social**
   (fora desta fase). As quatro abas ficavam espremidas em 4/5 da largura:
   "DESCOBRIR" quebrava em "DESCOBRI / R". O "LER" era um retângulo
   vermelho vazio.
5. **A dica da busca da Descobrir quebrava em duas linhas**, e o "Trocar"
   das Recomendadas ficava abaixo da linha do título.
6. **No Entrar, o "Ver" da senha subia e sobrava do campo:** ele era
   centrado no bloco do rótulo mais o campo.

## O diagnóstico do "voltava"

O código do Perfil não navega: nenhum `router.back`, nenhum `replace`.
Juntando as capturas:

- **o toque numa insígnia do fim da lista caía no "◁" do sistema** (item
  1), e o Android voltava uma tela;
- **o histórico embaralhado vinha das Contas empilhadas** (item 2): o
  "voltar" desfilava cada Conta e cada Perfil abertos.

**Isso é diagnóstico pela geometria das capturas, não reprodução no
aparelho.** O roteiro (`docs/ROTEIRO-DE-VALIDACAO.md`) pede para conferir
no próximo APK.

## Decisões

### A margem de baixo

- **Numa tela aberta por cima**, a `Tela` soma a altura da barra do sistema
  à folga do fim da rolagem.
- **A folga que a tela pede continua valendo**, somada; o resto do estilo
  que ela passa também fica.
- **Nas quatro abas, não soma:** a barra de abas já reserva o espaço.

### O topo muda com o lugar da tela

- **Nas abas (`naAba`):** a marca ou o título, e a porta da Conta, agora
  com o ícone de uma pessoa sobre o vermelho (`sobreRed`, o par que o teste
  de contraste já confere).
- **Numa tela aberta por cima:** "Voltar", o título e "Início".
  - O "Voltar" volta **uma** tela.
  - **Sem para onde voltar** (a tela aberta por um link), o "Voltar" leva
    ao início, em vez de não fazer nada.
  - **O "Início" desempilha tudo e para na Pilha**, de qualquer
    profundidade e de qualquer aba (`router.dismissTo("/")`).
- **O título fica numa linha só:** o nome comprido de uma obra não empurra
  o "Início" para fora.
- **Os três botões do topo têm o alvo de 48.**

**A porta da Conta só existe nas abas**, então a Conta não se empilha
mais: das telas de dentro, só se sai para trás ou para o início.

`naAba` é explícito, e não adivinhado pelo roteador. Os testes das telas
trocam o roteador por um dublê; um topo que perguntasse ao roteador onde
está quebraria todos. As quatro abas passam `naAba`, e um teste lê o
código delas para garantir que nenhuma esqueça.

### A barra de abas

- **Um destino fora desta fase não ocupa lugar.** As quatro abas dividem a
  largura inteira.
- **O "Ler" tem o ícone do livro aberto** no retângulo vermelho.
- **Os rótulos cabem numa linha.** Eles crescem com o texto do sistema
  até 1,5×, o teto dos símbolos (ADR 0054). O rótulo da aba é moldura, como
  na barra de abas do iOS. O tamanho base subiu de 10 para 11.

### O resto

- **A dica da busca da Descobrir** virou "Buscar mangá, anime, filme…",
  numa linha.
- **O "Trocar" das Recomendadas** fica centrado na altura do título.
- **O "Ver" da senha** se alinha pela base do campo, e tem a mesma altura.
- **A Sincronização perdeu o "Voltar" do fim da tela.** O do topo faz o
  mesmo, e dois botões com o mesmo nome confundem quem usa leitor de tela.
- **No backup sem nada novo**, o botão que fecha a prévia passou de
  "Voltar" para "Fechar", pelo mesmo motivo.

### O que não mudou: o e-mail com maiúscula

A captura do Entrar mostra "Pietroyt12356@…". O campo já tem
`autoCapitalize="none"`; a maiúscula veio do preenchimento do teclado. O
serviço de entrada já passa o e-mail para minúsculas antes de mandar
(`limparEmail`). Nada a mudar.

## Os testes

- **`topo-no-roteador.test.tsx` usa o Expo Router de verdade.** O
  `renderRouter` monta rotas de mentira com o roteador real e confere o
  caminho em que se chega:
  - a Conta abre das abas e não tem outra porta da Conta;
  - o "Voltar" volta uma tela por vez;
  - o "Início" desempilha tudo até a Pilha, a partir de outra aba, sem
    sobrar histórico;
  - sem histórico, o "Voltar" leva ao início;
  - a barra leva às quatro abas.

  É o primeiro teste do app com o roteador real. Para ele rodar, o
  `standard-navigation` (ESM, dependência do Expo Router) entrou na lista
  do que o Jest transforma. A lista padrão do `jest-expo` 57 já o traz; a
  do `package.json` era mais antiga.
- **`topo-e-abas.test.tsx`:**
  - a margem de baixo, com e sem folga pedida, dentro e fora das abas;
  - o topo de cada lugar e os botões dele;
  - os alvos;
  - a barra: quatro abas, sem a vaga; rótulos de uma linha com teto; o
    ícone do Ler; a aba ativa.
- **`descobrir-tela.test.tsx`:** a dica numa linha.
- **`entrar-tela.test.tsx`:** o "Ver" pela base, da altura do campo.

## Medido

- **Mutações: 27 de 27 pegas.** 22 no topo, na margem, na barra e na
  dica; 3 no `naAba` do código das telas (tirar de uma aba, tirar da
  Estante, pôr na Conta); 2 no "Ver" do Entrar (centrado, e mais baixo).
- **Testes:** 3.432 (126 arquivos), 23 a mais. O portão (`npm run
  conferir`) passa.
- **Tamanho: +2,2 KiB** nos dois sistemas (iOS 5.097.728 bytes, Android
  6.364.521, na cópia limpa). **A folga caiu de 15 para 13 KiB.**

## Riscos

- **Nada disto foi visto num aparelho.** O próximo APK é a validação.
- **O iPhone não foi visto em nada.** A margem de baixo vale para o
  indicador do iPhone pelo mesmo caminho.
- **Uma tela nova de aba que esqueça o `naAba`** ganha "Voltar" e
  "Início". O teste que lê o código das abas pega isso.
