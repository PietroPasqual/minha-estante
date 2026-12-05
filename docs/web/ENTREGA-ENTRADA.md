# A porta de entrada — E1 a E11

As três telas por onde todo mundo passa antes de existir dentro do app:
apresentação, login e cadastro, em `app-react/src/features/auth/`.

Onze itens, onze commits, `npm test` verde a cada um. Nenhuma regra de
autenticação mudou de comportamento — este trabalho é forma.

---

## O que mudou, por item

|         | o defeito                                                                                                                                                                                                                                                                                                                              | o que se fez                                                                                                                                                                                                                                                                      |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **E1**  | `.auth-msg.err` e `.auth-msg.ok` estavam no CSS e **nunca eram aplicadas**: o JSX escrevia `className="auth-msg"` e mais nada. "Email ou senha inválidos", "Entrando…" e "Conta criada!" saíam iguais. E a `div` não tinha `role` nem `aria-live` — quem usa leitor de tela apertava "Entrar", o pedido falhava, e nada era anunciado. | A mensagem virou dado `{tipo, texto}`. Duas regiões vivas fixas: `alert`/assertive para o erro que interrompe, `status`/polite para progresso e sucesso. Marcadores `!` `✓` `···` — forma além de cor, porque vermelho e verde são a mesma coisa para quem não distingue os dois. |
| **E2**  | O subtítulo estava escrito duas vezes (no `lib/apresentacao.js` e à mão no `AuthScreen`), e o "Esqueci minha senha" tinha `style` inline — invisível para a suíte inteira.                                                                                                                                                             | Uma fonte para o texto, uma classe (`.link-btn.suave`) para o estilo.                                                                                                                                                                                                             |
| **E3**  | Entre 560 e 999px a entrada era um cartão de 420px no meio do papel vazio — 380px vazios a 768, 456 a 844. É a frase que motivou a vitrine do PC, e a faixa do meio tinha ficado de fora.                                                                                                                                              | A `TAGLINE` empilhada acima do cartão. Baixar o piso da vitrine foi medido e descartado: o `Card` dela tem 476px de conteúdo mínimo, e a 768 ela viraria uma torre de 393px ao lado do formulário.                                                                                |
| **E4**  | A regra da senha vivia no `placeholder` — sumia ao primeiro caractere, que é quando passa a ser necessária. Nada dizia o que era opcional. Os cinco estados do @nick tinham um só tratamento: cinza de 12px.                                                                                                                           | A regra foi para a etiqueta e ganhou aviso ao vivo; os campos opcionais são marcados como opcionais (e não o contrário); os cinco estados do @nick usam a mesma gramática de marcadores da mensagem.                                                                              |
| **E5**  | Ao trocar de modo, o foco ficava no botão de troca — que agora diz outra coisa. A tela inteira virava outra e ninguém era avisado. Dois campos apareciam do nada e o botão saltava.                                                                                                                                                    | O foco vai para o primeiro campo do modo novo (e **não** na primeira montagem: roubar o foco de quem acabou de abrir a página é o defeito oposto). Um `.sr-only` anuncia a troca. Os campos entram por `transform`/`opacity`, e o clique não espera a animação.                   |
| **E6**  | O controle era um link cinza no rodapé, e clicá-lo mandava o email na hora, sem dizer que ia mandar nem para onde. Com o campo vazio, a resposta era "Digite seu email primeiro" — a pessoa descobria a ordem certa depois de errar.                                                                                                   | O rótulo diz o destino antes do clique; a confirmação repete o endereço. `authService.recuperarSenha` e o `RecoveryModal` continuam intocados.                                                                                                                                    |
| **E7**  | Hero, dois caminhos, dois cards e seis destaques competiam quase igualmente pelo olho.                                                                                                                                                                                                                                                 | Hierarquia por **subtração**: os seis destaques perderam o cartão, "Criar conta" cresceu e "Já tenho conta" ficou apagada. Quem chega ali é justamente quem não tem conta.                                                                                                        |
| **E8**  | Os quatro momentos da tela saíam iguais, e dois nem existiam como estado. O "Esqueci minha senha" não tinha guarda contra o clique duplo. O erro dizia o que houve e não onde olhar.                                                                                                                                                   | Ver abaixo.                                                                                                                                                                                                                                                                       |
| **E9**  | A apresentação — a primeira coisa que alguém vê do Estanty — aparecia inteira num quadro só, sem ordem nenhuma.                                                                                                                                                                                                                        | Uma escada de cinco degraus do mesmo passo, 420ms de ponta a ponta. Nada em campo de formulário.                                                                                                                                                                                  |
| **E10** | 17 controles de teclado dentro de `aria-hidden`, em todas as sete larguras; e a apresentação pulava de `h1` para `h3`.                                                                                                                                                                                                                 | Ver abaixo.                                                                                                                                                                                                                                                                       |
| **E11** | As três telas nunca tinham sido varridas, e o formulário de login nunca tinha sido fotografado.                                                                                                                                                                                                                                        | Ver abaixo.                                                                                                                                                                                                                                                                       |

---

## E8 — os quatro momentos

**Trabalhando.** O envio já desabilitava. O "Esqueci minha senha" **não
tinha guarda nenhuma**: dois cliques mandavam dois emails, e o segundo
costuma esbarrar no limite de tentativas do servidor — quem clicou com
pressa recebia "Muitas tentativas seguidas" por ter clicado com pressa.
Agora ele obedece ao mesmo `ocupado`, e o formulário se declara
`aria-busy`. O rótulo do botão continua o mesmo de propósito: trocá-lo por
"Entrando…" redimensionaria o alvo debaixo do dedo de quem acabou de
acertá-lo.

**Deu certo.** "Conta criada! Confira seu email se for pedido." saía com os
mesmos 13px de "Entrando…", e as duas não são o mesmo tipo de coisa — uma é
progresso, a outra é o fim do fluxo e a única vez em que a pessoa precisa
**sair do app** para continuar. Virou bloco: borda verde, fundo e corpo
maior, com o mesmo `✓` e a mesma cor. Medido: 66px de altura a 390 e 47px a
1440, contra os 15px da linha de erro.

São dois sucessos nesta tela e os dois mandam para a caixa de entrada, então
não há um `ok` leve e um pesado — um sinalizador que vale `true` nas duas
únicas chamadas é uma escolha que ninguém faz.

**Deu errado.** A frase saía embaixo do botão e os quatro campos acima
continuavam idênticos. O `campoDoErro.js` lê a frase traduzida — e não o
erro cru, que seria copiar para cá as onze expressões regulares do
`lib/erroAuth.js` — e acende `aria-invalid` no campo, que é o mesmo gancho
para os olhos e para o leitor de tela. Credencial inválida marca os **dois**:
o servidor não diz qual, e escolher um inventaria uma certeza que a resposta
não tem.

O preço é um acoplamento com a redação do `erroAuth.js`, e ele é pago em
barulho: o `campo-do-erro.test.js` alimenta doze erros de verdade à porta
única de tradução e confere o campo que sai. Mudou a frase lá, o teste cai
aqui e diz qual linha da tabela ficou para trás.

**Sem rede.** O envio já falava ("Sem conexão com o servidor"), e agora um
teste guarda isso. A conferência do @nick continua se calando — mas ela se
calava dizendo **"Conferindo…" para sempre**, porque `setVeredito(null)`
apagava a pergunta junto com a resposta e o estado voltava a "olhando". Uma
tela que promete um trabalho que parou. Agora o veredito volta com
`livre: null` — "perguntei sobre este @nick e não sei" —, que precisa ser
lido **antes** do par livre/ocupado: `null` é falsy e viraria "ocupado", que
é exatamente a acusação que o `catch` existe para evitar.

---

## E10 — o achado maior, e ele não estava no enunciado

Os dois `Card` de exemplo — os da apresentação e os da vitrine do PC — são
decoração. Havia duas defesas, e as duas erravam o mesmo alvo:

- `pointer-events: none` cobre o ponteiro;
- `aria-hidden` cobre o leitor de tela;
- **nenhum dos dois cobre o teclado.**

Medido antes, pela varredura das três telas: **17 focáveis dentro de
`aria-hidden` em todas as sete larguras** — não era defeito de PC. Quem
entra por teclado digitava a senha e atravessava "Excluir Berserk", "Editar
Arcane", "Diminuir capítulo" e mais treze botões que não fazem nada, dentro
de uma região marcada como escondida. É o pior dos dois mundos: o foco vai
para um lugar que o leitor de tela se recusa a descrever.

Dezessete no DOM, dezesseis alcançáveis: o décimo sétimo é um `<select>`
que a varredura conta sem perguntar se está visível. O número que importa é
o do Tab, e é dezesseis.

`inert` faz as três coisas de uma vez e não custa dependência. As três
telas foram percorridas **só com o teclado**, nos dois temas e em duas
larguras, contra os dois servidores — o de `0aa3914` e o de HEAD:

|                                     | antes                   | depois |
| ----------------------------------- | ----------------------- | ------ |
| paradas na apresentação, 390 e 1440 | 18, sendo **16 mortas** | 2      |
| paradas no login a 390              | 6, nenhuma morta        | 6      |
| paradas no login a 1440             | 22, sendo **16 mortas** | 6      |
| paradas no cadastro a 1440          | 22, sendo **16 mortas** | 6      |
| achados na varredura de teclado     | **128**                 | **0**  |

O cadastro começa a tabulação no @nick, e não no "Nome de usuário", porque
o E5 já deixou o foco nele ao trocar de modo — nas duas colunas.

`inert=""` e **não** `inert={true}`: o React 18 recusa o booleano num
atributo que não conhece como booleano e não escreve nada — o atributo
sumiria em silêncio e o defeito voltaria inteiro. O teste guarda essa forma
especificamente, e foi conferido por mutação.

Com isso os dois `pointer-events: none` viraram a segunda cópia de uma
decisão e saíram. Medido antes de apagá-los: com `pointer-events` forçado
de volta a `auto`, o `elementFromPoint` sobre um botão do card já devolve o
`.apresenta-wrap` e `.focus()` nele não foca.

**A árvore de títulos.** A apresentação ia de `h1: Estanty` direto para
`h3: Berserk` — o título dos cards decorativos. Não havia `h2` nenhum, e os
seis destaques, que parecem título (maiúsculas, peso 800), eram `<span>`. É
o mesmo defeito do "Convites recebidos" no D24. A tagline virou o `h2` (ela
É a seção: a promessa da página) e os seis destaques viraram `h3`.
Conferido pelo instantâneo de acessibilidade do Chromium, e não por
dedução: `h1 → h2 → h3×6`, e os "Berserk"/"Arcane" saíram da árvore junto
com o resto da região inerte.

**O resto do percurso.** `Enter` envia de qualquer campo. O olho da senha é
alcançável, anunciado e `type="button"` — `Enter` nele revela a senha em vez
de mandar o login. A troca de modo leva o foco ao primeiro campo do modo
novo e anuncia. Toda parada tem marca de foco visível nos dois temas.

Os cinco campos de texto apareceram como "sem foco visível" na primeira
medição, e era **a régua que estava errada**, não a tela: `.field
input:focus` troca o anel global por um tratamento da casa (`box-shadow: 4px
4px 0` em cor de tinta, mais borda e fundo). A pergunta certa é comparativa
— este elemento, focado, parece diferente de si mesmo parado? — e com ela a
varredura fecha sem achado nenhum.

---

## E11 — a varredura, e o harness que não existia

As três telas de entrada ficavam fora do alcance da `varredura.mjs`, que
varre o app **de dentro** (precisa de sessão). Ganharam harness próprio:
`docs/web/telas/capturar-entrada.mjs` — sete larguras, dois temas, as duas
perguntas da varredura mais duas que este trabalho acrescentou (nível de
título pulado, focável dentro de `aria-hidden` sem `inert`).

|                  | 0aa3914 (antes do E8) | HEAD   |
| ---------------- | --------------------- | ------ |
| casos com achado | 26 de 42              | **0**  |
| transbordo       | nenhum                | nenhum |
| `fixed` preso    | nenhum                | nenhum |
| título pulado    | 14 casos (`h1 → h3`)  | nenhum |
| focáveis mortos  | 26 casos, 17 cada     | nenhum |

### O erro de chave, que escondia duas telas

O `capturar-extras.mjs` semeava `estanty:ja-entrou`; a chave real sempre foi
`estante:ja-entrou` (`lib/apresentacao.js`). Ela nunca casava, a
`PortaDeEntrada` mandava todo mundo para a apresentação, e **o formulário de
login nunca tinha sido fotografado** — a foto gravada como
`depois-dark-entrada-360x800.jpg` é da apresentação, e a legenda do README
dizia outra coisa. Corrigido nos dois harnesses, e a legenda também.

### O deitado com o teclado virtual

O comentário do `.auth-wrap` afirma que o `clamp` do espaço de cima **não
centraliza de verdade**, de propósito, porque centralizar cortaria o cartão
no celular deitado com o teclado aberto. Continua verdade, medido a 844×190
(que é o que sobra num telefone deitado com o teclado na tela):

|                 | 844×390    | 844×190 (teclado)        |
| --------------- | ---------- | ------------------------ |
| margem de cima  | 35,1px     | 32px (o piso do `clamp`) |
| topo do cartão  | +116px     | +113px — alcançável      |
| botão de enviar | ao alcance | ao alcance               |
| transbordo      | 0          | 0                        |

Se ele centralizasse, o topo iria para um valor negativo e nenhuma rolagem
o traria de volta.

---

## Testes

`npm test`: **368 arquivos, 4.594 testes**, 2 pulados, todos verdes — 4.547
em 365 arquivos no fim do E7, então 47 casos novos em 3 arquivos novos.

Três arquivos novos e quatro alterados:

| arquivo                                               | por quê                                                                                                                                                                                                                                                    |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `css-da-entrada.test.js` (E1, ampliado no E8)         | O `classes-usadas.js` existia para pegar regra morta e era chamado só pelos testes de estante, social e modais — foi por isso que `.auth-msg.err` e `.auth-msg.ok` ficaram anos sem dono. Ganhou também o bloco do sucesso e a marcação do campo com erro. |
| `campo-do-erro.test.js` (E8)                          | O preço do acoplamento com o `erroAuth.js`, pago em barulho: doze erros de verdade pela porta única de tradução, conferindo o campo que sai.                                                                                                               |
| `estados-da-entrada.test.jsx` (E8)                    | Os quatro momentos, incluindo o clique duplo nos dois caminhos e o "Conferindo…" que não pode ficar preso.                                                                                                                                                 |
| `teclado-na-entrada.test.jsx` (E10)                   | "Toda região `aria-hidden` com focável dentro é inerte?" — geral de propósito: uma terceira região decorativa criada amanhã cai aqui sozinha. Mais a árvore de títulos.                                                                                    |
| `movimento-com-limite.test.js` (E9, ampliado)         | Duração por token, degraus como um passo multiplicado, e o zero de opacidade fora da regra base.                                                                                                                                                           |
| `vitrine-entrada.test.jsx` (E10, **alterado**)        | Cobrava `.auth-vitrine .card { pointer-events: none }`. A regra existia, funcionava e guardava **um terço** do problema. Trocou de alvo para `inert`, que é o mecanismo que faz mais: a asserção antiga passaria hoje com o teclado ainda quebrado.        |
| `nick-no-cadastro.test.jsx`, `senha-na-tela.test.jsx` | Intocados e verdes.                                                                                                                                                                                                                                        |

Nove asserções novas foram conferidas por **mutação** — introduzido o
defeito que cada uma descreve, cada uma cai. Inclui a do `inert={true}`, que
é justamente a que passaria despercebida.

O `movimento-com-limite.test.js` **não** passou a varrer todo `animation:`, e
o teste diz por quê: nove declarações já escrevem a duração à mão, e várias
passam dos 280ms com razão (`chama-pulsa` é comemoração, `brilho` e
`pulsaFila` são carregamento em laço). O teto do D12 vale para resposta, e
essas não respondem a nada. Reclassificá-las é trabalho próprio; afrouxar o
teto para fingir que já foi feito seria pior.

---

## Orçamento

|                       | gzip -9      | teto     | folga   |
| --------------------- | ------------ | -------- | ------- |
| `0aa3914` (fim do E7) | 302,4 kB     | 317,4 kB | 15,0 kB |
| HEAD                  | **302,9 kB** | 317,4 kB | 14,4 kB |

O E8–E10 custou **0,5 kB**: um módulo novo de 54 linhas, quatro atributos e
~90 linhas de CSS.

---

## O que continua intocado

Conferido por `git diff 0aa3914..HEAD`, e não de memória:

```
services/authService.js    hooks/useAuth.js      store/authSlice.js
lib/senha.js               lib/erroAuth.js       lib/helpers.js (limparNick)
supabase/                  legacy/               package.json / package-lock.json
```

Nenhuma dependência nova. Todo o diff do app mora em
`src/features/auth/` e `src/styles/index.css`.

---

## O que ficou de fora, e por quê

**O toast "Nova versão disponível" cobre o botão de enviar** em 390, 768 e
844×390. Apareceu em quase toda foto desta série e **não** foi consertado
aqui: é o `.toast` global, não é da porta de entrada, e mexer nele daqui
mudaria o app inteiro a partir de um item de forma sobre três telas. Os
harnesses o escondem com `display: none` para fotografar o que estava em
questão — o que significa que ele continua lá, esperando dono.
