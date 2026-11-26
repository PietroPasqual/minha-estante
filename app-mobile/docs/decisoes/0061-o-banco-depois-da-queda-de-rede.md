# 0061 — O banco do aparelho depois de uma queda de rede

Data: 2026-10-08
Situação: aceita
Contexto do passo: Passo 16f, o que o dono viu no terceiro APK de teste

## O que o dono relatou

Nove capturas, entre 20h10 e 20h13. Depois de uma queda de rede:

- **a Estante** mostrou "Não foi possível ler a estante deste aparelho"
  (com as obras de antes ainda na tela);
- **o Perfil** mostrou "Não foi possível ler a sua estante neste aparelho";
- **a Pilha** abriu, e o detalhe das obras também.

"Mesmo após a rede voltar continuava assim". Às 20h13 o Perfil abriu
normal.

## O que o código mostrou

As duas frases são de leitura do **SQLite do aparelho**, e não da rede. O
app só manda o erro para o console, então o texto exato do SQLite não
chegou até nós. Duas coisas foram achadas:

1. **Uma corrida real na transação** (`dados/banco.ts`). O contador que
   impede um `BEGIN` dentro de outro subia DEPOIS de um `await`. Quando a
   rede volta, a descida, a fila, a história e a conferida gravam ao mesmo
   tempo: duas transações passavam juntas pela pergunta "já há uma?", as
   duas mandavam `BEGIN`, a segunda falhava, e o `ROLLBACK` dela desfazia
   a **primeira**, que seguia gravando fora de transação e falhava no
   `COMMIT`.
2. **As telas não tentavam de novo.** A Estante só relia quando a descida
   avisava; o Perfil, só ao sair e voltar. Uma leitura que esbarrou numa
   gravação deixava o erro na tela por minutos.

## A decisão

- **O contador sobe antes de qualquer espera.** A segunda transação do
  mesmo instante entra na primeira, como o desenho sempre quis.
- **Uma transação órfã é confirmada, e não desfeita.** Com o contador em
  zero, nenhuma transação do app está aberta; se o SQLite diz que há uma,
  ela sobrou de uma colisão. O que foi gravado nela já foi dado como
  feito, então ela é confirmada antes do `BEGIN` novo.
- **A leitura que esbarra numa gravação tenta de novo**, três vezes (80,
  250 e 600 ms), só nos erros de "ocupado agora" (trava, transação,
  interrupção). Um erro de SQL de verdade sobe na primeira. Leitura não
  muda nada, então repetir é seguro; a gravação não repete.
- **A Estante e o Perfil (e as Estatísticas) tentam de novo sozinhos**
  duas vezes (1,5 s e 4 s) antes de dar o erro. O Perfil também relê
  quando a descida avisa que a estante mudou, e o erro dele ganhou o botão
  **"Tentar de novo"**.

## O que NÃO foi provado

**A causa exata das capturas não está provada**: sem o texto do erro, a
corrida é a explicação que o código sustenta, e não uma certeza. O
próximo APK é a prova. Se o erro voltar, o passo seguinte é mostrar o
código do erro do SQLite na própria tela (ele não traz dado pessoal: os
valores vão como parâmetro, fora do texto do SQL).

## Os testes

- **`banco-sqlite.test.ts`** (novo), com uma conexão de mentira que se
  comporta como o SQLite no `BEGIN`/`COMMIT`/`ROLLBACK`:
  - duas transações do mesmo tique: um `BEGIN` só, nenhum `ROLLBACK`;
  - a que falha desfaz só o que é dela;
  - a órfã é confirmada antes da nova;
  - a leitura tenta de novo nos erros passageiros, desiste depois de três,
    e não repete erro de SQL de verdade.
- **`perfil-tela.test.tsx`:** duas tentativas antes do erro; o "Tentar de
  novo"; o aparelho que volta no meio; a releitura quando a estante muda;
  as tentativas que zeram depois de uma leitura boa.
- **`aba-estante.test.tsx`:** a Estante tenta de novo e tira o aviso; para
  em duas tentativas.
- **`estatisticas-tela.test.tsx`:** o erro vem depois das tentativas.

## Medido

- **Mutações: 14 de 14 pegas** (o contador depois do `await`, a órfã
  ignorada ou desfeita, a leitura sem nova tentativa ou repetindo erro de
  SQL, as esperas, as tentativas das telas, a releitura quando a estante
  muda, o "Tentar de novo" e as tentativas que zeram).
- **Testes:** 3.588 (131 arquivos), 13 a mais. O portão passa numa cópia
  limpa; os 27 vetores, sem deriva.
- **Tamanho: +4,8 KiB** (iOS 5.161.809 bytes, Android 6.428.445). Folga de
  205 KiB.

## Riscos

- **Juntar transações tem um custo conhecido:** se a primeira falhar, o
  que a segunda gravou dentro dela é desfeito junto. Era o desenho de
  antes (o contador), agora sem a corrida. Serializar de verdade pede
  saber quem chama de dentro de quem, o que o JavaScript do app não sabe
  sem mudar a assinatura de todas as gravações.
- **Nada disto foi visto num aparelho.**
