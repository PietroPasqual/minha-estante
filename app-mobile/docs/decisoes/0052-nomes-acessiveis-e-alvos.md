# 0052 — Todo elemento tocável tem nome, conferido em todo caso desenhado

Data: 2026-10-06
Situação: aceita
Contexto do passo: Passo 14 do prompt mestre ("acessibilidade, desempenho e
endurecimento"), na parte que não pede aparelho; o defeito do botão sem
nome (ADR 0050) e as 20 telas com teste de render (ADR 0051)

## O que havia

Os rótulos acessíveis foram cuidados tela a tela, mas **nada conferia que
todo elemento tocável tinha nome**. O 14c achou um botão que, ocupado,
ficava sem nome para o leitor de tela (ADR 0050), e só porque o teste
daquela tela tropeçou nele.

## A decisão: uma varredura depois de todo caso

`src/testes/acessivel.ts` percorre a árvore desenhada e devolve o que ficou
sem nome. Ele confere:

- **os papéis que se tocam:** botão, link, caixa de marcar, rádio,
  interruptor, aba, item de menu e ajustável;
- **os campos de texto**, que precisam de rótulo; a dica (`placeholder`)
  não conta.

**O nome** é o rótulo (`accessibilityLabel`) ou, sem ele, o texto de
dentro, como o leitor de tela juntaria. Duas regras saíram das mutações:

- **um rótulo presente toma o lugar do texto, mesmo em branco.** Um rótulo
  de espaços faz o leitor de tela não dizer nada, e é acusado;
- **escondido só num dos sistemas não basta.** O
  `accessibilityElementsHidden` é do iOS, e o `importantForAccessibility`,
  do Android; o que se esconde só num deles ainda é anunciado no outro. O
  `aria-hidden` vale nos dois.

**Onde roda:** no `preparar.ts`, depois de **todo** caso de teste que
desenhou alguma coisa (telas e componentes). Um caso que deixa um elemento
sem nome falha com "Sem nome para o leitor de tela: …".

**Por que funciona:** o Jest roda os `afterEach` na ordem em que foram
registrados. O `preparar.ts` importa o `pure` do RNTL, que não registra a
limpeza automática. A limpeza só se registra quando o arquivo de teste
importa o RNTL, depois da varredura, e por isso a tela ainda está lá.

Desligar a limpeza (`RNTL_SKIP_AUTO_CLEANUP`) foi tentado e descartado.
Desligada, ela também deixa de ligar o ambiente do `act`, e os testes
quebram.

## O que ela achou

**Nada no app de hoje.** O inventário passou por 429 casos com tela, e
nenhum elemento ficou sem nome. A conferência é a catraca: impede que volte
a sujar.

**Ela pega a regressão de verdade.** Quatro mutantes tiraram um nome real,
e a suíte inteira caiu em todos:

| Mutante                                                      | Casos que falharam |
| ------------------------------------------------------------ | ------------------ |
| o campo de busca da Estante sem rótulo                       | 28                 |
| o interruptor das preferências (Ler) sem rótulo              | 23                 |
| o fundo do painel de filtros sem rótulo                      | 8                  |
| o botão ocupado de Entrar sem rótulo (o defeito do ADR 0050) | 2                  |

**O próprio ajudante tem teste de controle** (`acessivel.test.tsx`, 12
casos):

- **o que ele acusa:** o botão só com ícone; o botão só com a roda; o
  rótulo em branco; o texto só de espaços; o campo sem rótulo; o
  interruptor sem rótulo; a caixa de marcar e o rádio sem nome; o que se
  esconde só num sistema;
- **o que ele deixa passar:** o nome pelo rótulo ou pelo texto; o
  escondido nos dois sistemas; o que não se toca; a tela vazia.

## De passagem: os alvos de toque

A mesma árvore deu um inventário dos tamanhos declarados. **O estilo não
mede o que cresce pelo conteúdo** (um cartão com capa), então a leitura foi
completada no código: todo `Pressable` sem `minHeight`, sem altura e sem
enchimento de pelo menos 12.

- **Os pequenos compensados por `hitSlop` passam:** o "Conta" (28 + 10 + 10) e os links de leitura (32 + 8 + 8) chegam a 48.
- **Os cartões, as sugestões e as fichas** têm a capa, de 56 ou mais.
- **Três alvos pequenos de fato, todos na Sincronização:** "Tentar agora" e
  "Copiar detalhes", com uns 40 de altura, e "Voltar", só o texto, com uns 20. **Agora: 48, 48 e 44.** Um caso no teste da tela confere.

Os links dentro de uma frase ("Termos de uso", na tela de entrar) têm a
altura da linha. A recomendação de acessibilidade (WCAG 2.5.8) isenta os
links em meio a texto, e eles ficaram como estão.

## Mutações

**Dezesseis mutantes no ajudante e nos três botões, 13 pegos na primeira
rodada.** Os três que escaparam mudaram as regras:

- **o rótulo em branco com texto dentro:** o mutante acusava, e estava
  mais certo que o original. A regra virou a do mutante;
- **o texto só de espaços:** faltava o caso;
- **o escondido só no iOS:** o original o tratava como escondido. A regra
  passou a exigir os dois sistemas.

**Depois das mudanças: 16 de 16.** Com os quatro da conferência global,
**20 de 20**.

## Custo

Bundle **+11 bytes** nas duas (iOS 5.093.709, Android 6.360.582), numa
cópia limpa: só os três alvos. **A folga continua em 17 KiB.** A suíte
não ficou mais lenta.

## Riscos

- **A varredura confere o nome, não o que o leitor de tela diz de fato.**
  A ordem de leitura, o foco e o anúncio das mudanças só se ouvem no
  aparelho, com o VoiceOver e o TalkBack.
- **Ela vê o estado final de cada caso.** Um estado intermediário que
  nenhum caso deixa na tela não é conferido.
- **O tamanho dos alvos que crescem pelo conteúdo foi lido no código**, e
  não medido. Medir é coisa de aparelho.

## O que fica

**O contraste das cores** se calcula sem aparelho: as duas paletas, clara e
escura, estão em `tokens.ts`, e a razão de contraste de cada par texto e
fundo é uma conta. É o próximo passo recomendado.
