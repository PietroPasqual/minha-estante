# 0010 — Os números da Pilha são derivados, e não contados

Data: 2026-09-11
Situação: aceita

## Contexto

A Pilha mostra três números: quantos capítulos nesta semana, quantos dias de
sequência, e quanto falta para a semana virar. A web calcula o primeiro com
um contador: `meta:progresso` no `localStorage`, somado a cada `+1`.

O dono relatou o defeito desse desenho: *"coloca e tira, e o contador semanal
contabiliza"*. O `+` somava e o `−` não devolvia. A web consertou com um
registro por obra (`meta:credito`), que guarda quanto cada obra contribuiu na
semana para poder devolver no máximo isso — três estruturas que precisam
concordar, e o próprio comentário do `meta.js` registra que a primeira
tentativa de conserto falhava do jeito que a pessoa realmente usa.

A web faz assim porque não tem as leituras no navegador. O app tem: o `+1`
já grava uma linha em `leituras` para subir, e essa linha pode ficar.

## Decisão

O aparelho guarda uma tabela `leituras` local, e os três números saem dela:

- **a semana** é a soma dos `delta > 0` cujo carimbo cai na semana corrente;
- **a sequência** é `calcularStreak` sobre as mesmas linhas;
- **os dias que faltam** vêm de `diasParaVirar`, que é só relógio.

Não há contador para sair de sincronia. Devolver um capítulo é uma linha a
menos na soma, sem registro de crédito nenhum.

### Correção de 2026-09-11

A frase acima dizia que o caso "coloca e tira" era "zero por construção".
Não era, e a primeira versão deste ADR foi entregue com dois defeitos que se
escondiam um atrás do outro:

- `resumirSemana` filtrava `delta > 0` antes de somar, então uma linha
  negativa não descontava nada;
- o `−` não gravava linha nenhuma, porque `avancar` só tratava o caso de
  subir.

Juntos, reproduziam exatamente o defeito que este ADR diz evitar. Pior: o
teste chamado *"devolução de capítulo não infla a barra"* afirmava
`.toBe(3)` — eu tinha travado o comportamento errado com um nome que
prometia o contrário.

O que vale agora:

- **a barra soma tudo da semana, com piso em zero; a sequência conta só o
  que subiu.** São perguntas diferentes. "Quanto li nesta semana" tem de
  responder ao `−`. "Em quantos dias seguidos eu li" não pode: corrigir um
  engano às 23h não inventa nem apaga um dia de leitura.
- **o `−` grava uma linha negativa que nunca sobe.**
  `leituras_delta_check` exige `delta > 0` (supabase/integridade.sql), então
  uma linha negativa voltaria 23514 — permanente — e morreria na quarentena
  de toda pessoa que já corrigiu um capítulo. A web também não grava uma. O
  id dessa linha leva o prefixo `local_`, que é o que diz o que não sobe.
- **a devolução é limitada ao que ESTA obra pôs NESTA semana.** É a mesma
  regra do `ajustarLeitura` da web, com a diferença de que o saldo sai das
  próprias linhas em vez de um registro de crédito separado. Sem o teto,
  apertar `−` numa obra lida na semana passada tiraria da barra de agora
  capítulos que ela nunca pôs lá.
- **o `−` travado no zero não grava nada.** A web registra que contar esse
  clique como movimento fazia a leitura seguinte sumir da sequência.

O id da linha local é o mesmo `opId` que a fila manda como chave primária no
servidor. É isso que faz a leitura contar **na hora**, ainda offline, e não
ser contada de novo quando a cópia do servidor voltar na recarga: o `insert
or ignore` esbarra na própria chave.

Uma leitura pertence à semana que `semanaAtual` dá para o **carimbo dela** —
não a um recorte por data. É o mesmo cálculo que a web faz na hora de gravar,
com a virada à 1h de segunda: a leitura das 00:30 de segunda conta na semana
que está acabando, e a das 01:30 na que começa.

## O que a recarga faz, e o que ela não faz

A tela desenha o que o aparelho sabe, e só então pede ao servidor as leituras
dos últimos 182 dias. Se a resposta vier, ela é absorvida e a tela recalcula.
Se não vier, a tela continua com o número local e o erro vai para o log.

Uma recarga que falhasse e devolvesse lista vazia apagaria a sequência e
diria "você não leu nada" — a mentira mais cara desta tela. Por isso
`baixarLeituras` estoura em vez de devolver `[]`, e quem chama decide.

O alvo da semana vem de `metas.alvo` pelo mesmo caminho. Desenhar "/ 30"
fixo acerta quem nunca mexeu (30 é o padrão do banco) e mente exatamente
para quem mudou — que é quem olha a barra.

## Consequências

- **Antes da primeira recarga bem-sucedida, os números são os deste
  aparelho.** Quem usa a web há meses e abre o app sem rede vê a sequência
  começar do zero. É um estado real e temporário, não um defeito de conta —
  mas é o limite mais visível desta entrega.
- A janela é de 182 dias, que cobre a sequência e os seis meses do gráfico.
  Sequência mais antiga que isso não é reconstruída.
- Apagar uma obra apaga as leituras dela no aparelho, seguindo o `on delete
  cascade` que a FK de `leituras` já impõe no servidor.
- `meta:credito` e `meta:progresso` não têm equivalente aqui, e não devem
  ganhar um.
