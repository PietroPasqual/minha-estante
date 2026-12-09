# 0086 — A entrada e os primeiros 60 segundos

Data: 2026-12-09
Situação: aceita no código; falta o olho do dono no aparelho (regra 11)
Contexto do passo: "Melhorias na Entrada e Onboarding de Novos Usuários
(`app-mobile`)", Etapas 1 a 3. A Etapa 4 (entrar com o Google) foi
descartada pelo dono em 09/12.
Muda: ADR 0084 (a Estante vazia ganha um segundo botão)

## O pedido

Quem baixava o app via uma tela seca de e-mail e senha, com "Criar uma
conta" num link de 13px embaixo do cartão. O `@nick` só era conferido
depois de tocar em "Criar conta", o cadastro voltava ao login com uma
frase genérica e sem reenvio, e a Home de quem entrava com a estante
vazia era um cartão de texto que levava a um formulário.

## O que mudou

### A entrada (`app/entrar.tsx`)

- **`[ Entrar | Criar conta ]`** no alto do cartão, no desenho do
  segmentado da Estante (aba acesa em tinta). Embaixo da marca, três
  frases curtas do que o app é, no lugar de "A sua estante, no bolso.".
- **`KeyboardAvoidingView`** em volta da rolagem, e o "próximo" do
  teclado encadeando os campos: nome → `@nick` → e-mail → senha. O
  "pronto" do último campo envia.
- **O `@nick` conferido enquanto se digita**
  (`recursos/auth/conferenciaDoNick.ts`): sugerido a partir do nome até a
  pessoa mexer nele (apagado, a sugestão volta); a regra local responde
  na hora; a disponibilidade (`nick_disponivel`), 400ms depois da última
  letra, com a resposta antiga descartada. Em uso, o cadastro nem vai à
  rede. O aviso não é `alert`: muda a cada letra, e é região viva educada.
- **A confirmação do e-mail:** o `signUp` que volta sem sessão é a conta
  esperando o link. Aparece um cartão com o e-mail em destaque e
  "Reenviar e-mail" (`auth.resend`), com espera de 60s entre pedidos. O
  login recusado por "Email not confirmed" mostra o mesmo cartão.

### A Home do primeiro uso

- **"Comece sem digitar":** a estante vazia ganha a grade das 8
  `populares_de_sempre`, como o `OnboardingInicial` da web. Um toque põe
  a obra na **Fila**, com capa e vínculo (a mesma porta da Descobrir); o ✓
  vem da própria estante. A grade fica aberta até o "Pronto", que só
  aparece quando a estante tem alguma obra. Sem rede, o cartão é o de
  antes.
- **A meta escolhida:** quatro botões (5, 10, 20, 30) gravam
  `metas.alvo`, e a barra muda na hora; recusado, volta e avisa.
  `recursos/leituras/meta.ts` muda só o alvo de quem já tem linha e cria a
  linha zerada para quem não tem — o `upsert` da web, com a semana de
  hoje, levaria o `lidos` da semana passada para a nova.
- **A meta escolhida sem rede espera no aparelho**
  (`metas:pendente:<conta>` no `local`): a barra já mostra o número, e a
  Home tenta subir de novo a cada leitura da estante. Enquanto não sobe, o
  alvo antigo do servidor não passa por cima. Só se nem o aparelho guardar
  é que a escolha volta e a pessoa é avisada. A marca sai junto com a
  conta.
- **O convite do Visto Automático:** cartão compacto na Home, só com o
  módulo nativo, sem o acesso dado e com série, anime, dorama ou filme na
  estante. "Agora não" grava `assistindo:convite:<conta>` no `local`, que
  sai junto com as outras marcas ao apagar a conta.
- **Os primeiros passos, com o quanto falta:** o cartão do primeiro uso
  abre com "Primeiros passos · 1 de 3" e uma barra: trazer a primeira
  obra, escolher a meta e, só no Android, marcar episódios
  automaticamente. Cada passo se marca sozinho quando acontece, por
  qualquer porta (a meta conta como escolhida quando já existe linha em
  `metas`, escolhida aqui ou no site). O passo do Visto Automático é um
  botão para o Assistindo, e o convite à parte não aparece enquanto o
  cartão do primeiro uso está na tela — seriam dois convites para a mesma
  coisa.

### A Estante vazia

"Adicione a primeira obra ou escolha entre as mais populares.", com
"Adicionar obra" (o principal) e "Explorar populares" (leva à Descobrir).

## O que não entrou

- **Entrar com o Google:** descartado pelo dono. A entrada continua só com
  e-mail e senha, e o gerenciador de senhas do aparelho preenche os dois.
