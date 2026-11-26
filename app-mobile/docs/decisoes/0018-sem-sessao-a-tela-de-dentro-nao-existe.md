# 0018 — Sem sessão, a tela de dentro não existe

Data: 2026-09-15
Situação: aceita

## Contexto

Até aqui o app não tinha entrada. `useUserId` lia a sessão do cofre e nada a
criava: nove passos de estante, fila, Pilha, catálogo e detalhe que só
funcionavam para uma sessão injetada à mão. Este passo é o que decide se o
app serve a alguém.

## A rota sai da árvore, e não é redirecionada

`Stack.Protected guard={...}` **remove** a rota da árvore de navegação. Não é
um redirecionamento — não é uma tela que existe e some depois.

A diferença aparece em três lugares: um link que aponte para dentro, o
histórico de navegação, e um engano meu numa rota futura. Com
redirecionamento, os três dependem de a guarda ser lembrada em cada caminho;
com a rota ausente, não há caminho.

`src/testes/porta-de-entrada.test.ts` lê o `_layout.tsx` e exige que **toda**
tela de `app/` esteja no bloco protegido, comparando com o que existe no
disco. Uma tela nova que eu esqueça de proteger cai no teste.

### Um defeito do meu próprio teste, encontrado por mutação

A primeira versão recortava do `guard={Boolean(userId)}` até o
`guard={!userId}` — e uma tela movida para **depois** do
`</Stack.Protected>` continuava dentro da janela. A mutação passou. É
exatamente o defeito que o teste dos cabeçalhos do Passo 5 já tinha tido:
janela por distância em vez de por estrutura. O recorte agora para no
fechamento do bloco, e há um teste afirmando que ele para lá.

## Três estados, e não dois

"Ainda não sei" é diferente de "não tem sessão". O `getSession` lê o cofre,
que é assíncrono. Com dois estados, a tela de entrar apareceria por um
instante em **toda** abertura de quem já está logado — e piscar um login na
cara de quem já entrou é o tipo de coisa que faz a pessoa achar que foi
desconectada.

Enquanto o cofre não responde, nenhuma das duas árvores é montada.

## O que sai, e o que fica, ao sair da conta

Na web, `logout` descarta o cache da estante e o progresso guardado no
aparelho, porque **o servidor é a verdade**. Aqui não é: a fila é a única
cópia do capítulo que alguém marcou no metrô. Apagá-la ao sair perderia
dado que ninguém mais tem.

**Sai:** a sessão no cofre e o cache de busca do catálogo — o que dá acesso,
e o que não é de ninguém.

**Fica:** a estante local, a história de leitura e a fila. Tudo isso é
guardado **por conta** (ADR 0010), então a conta seguinte não vê nada da
anterior mesmo com as linhas lá. Esse é o ponto: a web precisava apagar
porque o estado dela era global; o meu é chaveado por `user_id` desde o
Passo 7.

A tela diz isso antes de deixar sair, e diz quantas alterações estão
pendentes. Sair não perde nada, e dizer isso é o que evita a pessoa achar
que perdeu.

## A ordem do `sair` não é estilo

A sessão sai do cofre **antes** do `signOut`. Se a rede falhar no meio, o
pior estado possível é "sem sessão no aparelho e sessão viva no servidor" —
a pessoa entra de novo, e a do servidor expira sozinha. O contrário seria
"sessão no aparelho depois de ter pedido para sair", que é prender alguém
dentro da conta por causa de uma rede ruim.

Por isso cada faxina engole a própria falha e registra: uma que estourasse
deixaria o `signOut` sem acontecer.

## O que ficou de fora, e por quê

**O @nick.** É opcional na web, e escolhê-lo precisa da consulta de
disponibilidade e da tela que o edita depois — que aqui não existe. Quem
cria conta pelo app entra sem @nick, exatamente como quem cria pela web e
deixa o campo vazio.

**O link da recuperação volta para o SITE**, e não para o app. Um link
universal depende do Team ID da Apple e da impressão da chave de assinatura
do Android, que estão com o dono (Passo 1, decisão 1). A pessoa troca a
senha no site e volta ao app para entrar; funciona hoje, e quando o link
universal existir é uma constante que muda.

**Entrar com Google ou Apple.** A App Store exige uma opção de login social
quando há outras, mas não quando só existe e-mail e senha. Acrescentar isso
é decisão de produto e mexe na configuração do provedor.
