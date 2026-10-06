# 0049 — A aba Ler e o hook da sessão ganham teste de render

Data: 2026-10-06
Situação: aceita
Contexto do passo: Passo 14 do prompt mestre ("acessibilidade, desempenho e
endurecimento"), na parte que não pede aparelho; o vão que as mutações do
Passo 14a mostraram (ADR 0048)

## O que havia

A sessão de leitura (Passo 10, ADR 0024) tem três camadas:

| Camada         | Arquivo                                                         | Teste antes deste passo |
| -------------- | --------------------------------------------------------------- | ----------------------- |
| a regra        | `nucleo/sessaoLeitura.ts`                                       | vetores da web e casos  |
| a orquestração | `recursos/sessao/controle.ts`                                   | SQLite em memória       |
| a casca React  | `useSessaoLeitura.ts` (174 linhas) e `app/(abas)/ler.tsx` (413) | **nenhum**              |

As mutações do 14a acharam o vão: os dois mutantes que escaparam estavam
na casca. Um deixava a soma "nesta sessão" de uma obra valer para a
seguinte. O outro deixava a obra valer sem conta aberta.

## O que entrou

Dois arquivos de teste, com a sessão gravada no **SQLite de verdade em
memória** (`testes/banco-de-teste`) e o resto simulado: a estante, as
notificações, a tela acesa e a vibração.

### `use-sessao-leitura.test.tsx` (21 casos)

- **A abertura:**
  - sem conta, não abre nada;
  - volta à sessão que ficou no aparelho (o app morreu), com a obra dela,
    e reaplica os avisos;
  - as preferências vêm do aparelho;
  - a falha ao abrir vai ao registro.
- **A obra da sessão:**
  - a obra que saiu da estante é `null`, e não "ainda lendo";
  - ao trocar de obra, a antiga deixa de valer na hora;
  - sem conta, a obra não vale;
  - recarregar relê;
  - a falha vai ao registro.
- **A conta:** trocar de conta é outra sessão, e a da anterior continua no
  aparelho.
- **As ações:**
  - começar grava no aparelho;
  - o primeiro cronômetro pede a permissão, e a negada aparece;
  - a ação que não grava vai ao registro.
- **O fim do cronômetro com a tela aberta:** avisa e vibra; com a vibração
  desligada, só avisa. É o tique de 1 s que vê o fim.
- **A tela acesa:**
  - só com a preferência ligada e a sessão lendo;
  - pausar apaga;
  - sair da tela solta.
- **As preferências:** gravam no aparelho, e só o som reagenda o aviso já
  marcado.

### `ler-tela.test.tsx` (23 casos)

- **Sem sessão:**
  - "Começar a ler" e a mesa (até 12 obras em "Lendo");
  - a mesa vazia;
  - tocar uma obra começa a sessão com ela;
  - "Começar a ler" é só o cronômetro;
  - a falha da mesa vai ao registro.
- **Nesta sessão:**
  - soma só o que foi lido depois do começo;
  - o +1 grava, relê a obra e a soma;
  - o −1;
  - a soma de uma obra não vale para a seguinte;
  - a falha da soma vai ao registro.
- **O aviso do capítulo:**
  - o fim da obra, com desfazer;
  - a falha do + é dita;
  - a falha do desfazer é dita, e o desfazer continua lá.
- **Encerrar:** pergunta, diz o que foi lido e só encerra no botão.
- **A sessão em curso:**
  - pausar e retomar;
  - a obra que saiu da estante;
  - as notificações negadas e as permitidas.
- **A sessão de mais de 24 horas:** retomar e descartar.
- **As preferências** ficam no aparelho.

## Um defeito achado

O alerta de encerrar dizia **"Nesta sessão: +2 cap.. O progresso já está
salvo."**, com ponto duplo. A frase punha um ponto depois da unidade, e
"cap.", "ep." e "pág." já terminam em ponto: **5 dos 6 tipos** (só filme,
em "min", saía certo).

Agora o ponto só entra quando a unidade não o traz. O teste cobre as duas
formas.

## Uma observação, sem mudança

A máquina da sessão não é guardada por conta: ao trocar de conta, a
anterior some quando a nova termina de carregar, e não no mesmo desenho.

Na prática, isso não aparece. Sair da conta tira a aba da pilha
(`Stack.Protected` no `_layout`), e a conta nova monta o hook do zero. A
obra, que é o que mostra dado, já tem a guarda da conta (ADR 0048), e o
teste a fixa.

## Prova sob carga

Os dois arquivos, 8 execuções em paralelo: **8 de 8 passaram**. Os casos
que esperam o fim do cronômetro usam o tique real de 1 s, com folga de 4 s.

## Mutações

**Trinta e oito mutantes, 37 pegos na primeira rodada.** Eles cobriram,
no hook:

- a guarda da conta na obra e na abertura;
- o aviso, a vibração e a preferência dela;
- o registro das três falhas;
- o controle recriado na troca de conta;
- as três condições da tela acesa, e soltá-la ao sair;
- o reagendamento só com o som, e as preferências relidas;
- a permissão exposta;
- a chave da obra lida;
- o tique de 1 s.

Na tela:

- a soma presa à sessão (o mutante que escapou no 14a);
- as 12 da mesa e a aba "Lendo";
- a soma desde o começo, e a soma relida quando o capítulo muda;
- a obra relida depois do +;
- o +1 e o −1;
- o desfazer que some, e o que continua depois da falha;
- o ponto da frase;
- o botão de encerrar;
- trocar de obra dentro da sessão;
- a sessão antiga;
- o registro das quatro falhas;
- a preferência certa no interruptor;
- o toque na mesa e o "Retomar".

**O que escapou:** trocar `permissao === false` por `!== true`. Isso
mostraria o aviso das notificações antes de qualquer cronômetro, quando a
permissão nem foi pedida. Faltava o caso "antes do primeiro cronômetro, a
tela não diz nada". Ele entrou, e o mutante foi pego na reexecução.

**38 de 38.**

## Custo

Bundle **+36 bytes** no iOS (5.092.873) e **+33** no Android (6.359.728),
numa cópia limpa: é a correção do ponto. **A folga continua em 18 KiB.**

## Riscos

- **Nada disto rodou num aparelho.** A tela acesa, a vibração e a
  notificação estão simuladas; se elas funcionam, só se vê no aparelho.
- O teste da tela usa o `useFocusEffect` como um efeito comum. **Sair e
  voltar à aba** (o foco) não está coberto: é coisa do `expo-router`.

## O que fica

Duas telas ainda não têm teste de render: **Entrar** (396 linhas) e **a
Estante** (703). Hoje elas têm só conferências no texto-fonte. São o
próximo passo recomendado.
