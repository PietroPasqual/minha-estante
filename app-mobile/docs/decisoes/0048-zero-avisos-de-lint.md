# 0048 — Zero avisos de lint, e a regra de volta a erro

Data: 2026-10-06
Situação: aceita
Contexto do passo: Passo 14 do prompt mestre ("acessibilidade, desempenho e
endurecimento"), na parte que não pede aparelho

## O que havia

O `react-hooks` 7, que veio com o `eslint-config-expo` do SDK 57, acusou
efeitos que gravavam estado **no próprio corpo** (`set-state-in-effect`). No
Passo 15 a regra virou aviso, como dívida reconhecida, com a catraca do
`--max-warnings` descendo: 5 no Passo 15, 4 desde o 9a (ADR 0026 e 0027).

Os quatro que sobravam:

| Onde                                      | O que fazia                                                                       |
| ----------------------------------------- | --------------------------------------------------------------------------------- |
| `src/dados/useSessao.ts`                  | sem configuração, gravava "sem sessão" no efeito                                  |
| `app/sincronizacao.tsx`                   | a carga do quadro gravava estado dentro de uma função `async` chamada pelo efeito |
| `app/(abas)/ler.tsx`                      | sem sessão, zerava a soma "nesta sessão" no efeito                                |
| `src/recursos/sessao/useSessaoLeitura.ts` | sem sessão, apagava a obra da sessão no efeito                                    |

Gravar no corpo do efeito desenha a tela **duas vezes seguidas**: uma com o
valor velho e outra com o novo.

## Decisões

### O estado inicial certo, e não o efeito corrigindo depois

No `useSessao`, "sem configuração" é conhecido antes do primeiro desenho
(`config` é estático). Então o estado nasce `pronto: !config.ok`, e o efeito
sai sem mexer em nada, sem nem procurar o cliente, que sem configuração não
existe.

### O guardado com a chave a que pertence

A aba Ler guarda duas coisas lidas do aparelho por causa de **uma** sessão:
a soma desde o começo dela e a obra dela.

- **O guardado agora leva a chave da sessão** (`DaChave<T>`). A chave é a
  conta, a obra e o começo para a soma, e o id da obra para a obra.
- **Ele vale só enquanto a chave for a mesma**
  (`nucleo/daSessao.valorDaChave`). Com uma sessão nova, ou nenhuma, cai no
  padrão sem ninguém precisar apagar nada.
- **De quebra,** a soma ganhou a guarda contra resposta atrasada (`viva`),
  que não tinha.
- **Uma diferença visível:** ao trocar de obra, a obra antiga deixa de valer
  na hora (fica "ainda lendo" até a nova chegar), em vez de aparecer um
  instante no lugar da nova.

### Estado só nos `.then`

Na Sincronização, a carga virou uma corrente de `.then`, e o estado muda só
dentro deles. A análise da regra não enxergava o `await` da versão `async`.

### A regra volta a ser erro, e a catraca vai a zero

- `eslint.config.js`: `"react-hooks/set-state-in-effect": "error"`.
- `package.json`: `--max-warnings 0`.
- `mobile.yml`: o comentário diz isso.

Um efeito novo desse tipo não passa mais nem como aviso.

## Testes

- **`da-sessao.test.ts`:** a chave (mesma, outra, nenhuma, nula) e a soma
  desde o começo, comparando instante com instante.
- **`use-sessao.test.ts`:** sem configuração, "pronto" desde o primeiro
  desenho e o cliente nem procurado; com configuração, "ainda não sei" até o
  cofre; o cofre vazio; a saída; e a escuta solta ao desmontar.
- **`sincronizacao-tela.test.tsx`:** a tela não tinha teste nenhum. Agora
  tem o quadro da conta aberta, a conta ausente, a falha com registro e o
  "Tentar agora", que dispara e relê.

## Mutações

**Dez mutantes, 6 pegos na primeira rodada.** Dos quatro que escaparam:

- **`chave !== null` era redundante:** uma chave de texto nunca é igual a
  `null`. A condição saiu do código.
- **Tirar a guarda de configuração do `useSessao` escapou:** o teste
  passou a exigir que o cliente nem seja procurado, e o mutante foi pego na
  reexecução.
- **Os dois na aba Ler e no `useSessaoLeitura` escaparam porque essas duas
  não têm teste de render.** É um vão antigo (Passo 10). A regra que elas
  usam está testada no `daSessao`, mas a cola entre a regra e a tela, não.

## Custo

Bundle **−0,4 KiB** (iOS 5.092.837 bytes, Android 6.359.695), numa cópia
limpa. **A folga é de 18 KiB nas duas.**

## Riscos

- **A aba Ler e o hook da sessão de leitura seguem sem teste de render.**
  Um teste deles precisa simular o controle da sessão, as notificações e a
  tela acesa: é tarefa própria, e a recomendação para o próximo passo.
- Nada disto rodou num aparelho.
