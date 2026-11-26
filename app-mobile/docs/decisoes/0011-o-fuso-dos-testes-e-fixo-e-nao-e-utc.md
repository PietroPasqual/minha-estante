# 0011 — O fuso dos testes é fixo, e não é UTC

Data: 2026-09-11
Situação: aceita

## Contexto

Dia, semana e sequência respondem no relógio local de quem está lendo. O
`lib/datas.js` da web registra três defeitos que vieram de calcular em UTC:

- ler às 20h de um dia e às 22h do seguinte virava um buraco na sequência,
  porque em UTC os dois viram dias não consecutivos;
- o capítulo lido à noite pintava o quadradinho errado no mapa de calor;
- pior: `semanaAtual()` achava a segunda-feira em horário local e formatava
  em UTC. Entre 21h e a meia-noite a chave mudava, a meta zerava na tela, e o
  que fosse lido nesse intervalo era gravado numa chave que sumia de manhã.

Em UTC, nenhum desses três aparece. Um porte com o mesmo erro passaria nos
vetores gerados da web, porque o vetor e a implementação errariam juntos.

## Decisão

O `globalSetup` do Jest fixa `TZ=America/Sao_Paulo` antes de os trabalhadores
nascerem. O vetor `tempo.json` guarda o fuso em que foi gerado, e o teste
exige os dois iguais — mais uma asserção separada de que o fuso não é UTC,
para o caso de alguém "consertar" o `globalSetup` apontando para lá.

Medido: sem o `globalSetup`, dez testes do `tempo.test.ts` caem.

## Consequências

- O gerador de vetores tem de rodar no mesmo fuso, e o comando no cabeçalho
  do `gerar-tempo.mjs` já traz o `TZ=`.
- Um fuso é melhor que nenhum e não é o mesmo que todos: o horário de verão
  brasileiro está suspenso, então a virada de DST não é exercitada aqui. O
  `somarDias` continua ancorado ao meio-dia por causa disso, e essa âncora é
  a defesa que não depende do fuso do teste.
- O fuso do aparelho continua sendo o do usuário. Nada no app fixa fuso.
