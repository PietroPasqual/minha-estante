# 0046 — Os Bloqueados

Data: 2026-10-06
Situação: aceita
Contexto do passo: Passo 12j do prompt mestre ("Bloqueados", entre as telas
do Passo 12)

## O que a web faz

O `BloqueadosCard` das Configurações lista quem a pessoa bloqueou e oferece
"Desbloquear". O comentário dele diz por que a tela é **obrigatória**: "É o
único caminho para desbloquear". Assim que o bloqueio existe, a RLS de
`perfis` esconde a pessoa: o perfil não abre, a busca não a acha, e o menu
onde estava o botão some.

- **A lista:** `bloqueios` com `bloqueado` e `created_at`, a mais recente
  primeiro. A RLS só entrega as linhas em que a pessoa é quem bloqueou.
- **O nome:** vem do que ficou guardado na loja ou de um `nomesDe`. Quando
  não vem, a linha mostra "Pessoa bloqueada" e o começo do id ("feio de
  propósito").
- **Desbloquear:** `delete` comum (a política de DELETE limita à própria
  linha), sem perguntar antes.
- **A frase do fim:** "Desbloquear devolve a visibilidade dos dois lados. A
  amizade e o seguir não voltam."
- **Bloquear** é a função `bloquear()` do banco, que desfaz amizade e
  seguir numa transação.

## O que a produção disse (03/10, catálogo)

- **`bloqueios`** tem duas políticas, as duas por `bloqueador` igual a quem
  pergunta: "cada um vê os próprios bloqueios" (SELECT) e "cada um desfaz o
  próprio bloqueio" (DELETE). Não há linha nenhuma hoje.
- **`ha_bloqueio(a, b)` é simétrica:** vale nos dois sentidos, e todas as
  políticas de `perfis` que não são "dono vê o seu" a usam. Ou seja, **quem
  bloqueou nunca lê o perfil de quem foi bloqueado**.

## O recorte

- Uma tela **Bloqueados** (`app/bloqueados.tsx`), aberta pela Conta, na
  seção Privacidade.
- Lista, desbloqueia, e tem estado vazio e de erro com "Tentar de novo".
- **Bloquear fica para o Passo 11 (Social).** O app não tem perfil de outra
  pessoa onde pôr o botão. Quem bloqueou pela web desbloqueia por aqui.

## Decisões

### O nome não é buscado

Como `ha_bloqueio` é simétrica, um `nomesDe` volta **sempre** vazio para o
bloqueado. A web tenta porque às vezes tem o nome guardado na loja, de antes
do bloqueio; o app não tem essa loja.

Buscar seria um pedido que nunca traz nada. Então a linha mostra, como a web
quando o nome falta:

- "Pessoa bloqueada";
- o começo do id;
- **o dia do bloqueio** (no relógio de quem lê), que é o que ajuda a
  lembrar quem é.

Guardar o nome em `bloqueios` foi descartado pelo mesmo motivo da web: seria
uma cópia do nome de alguém num lugar que essa pessoa não controla.

### Pergunta antes de desbloquear (diferença da web)

Na web, desbloquear é um toque. No app, **bloquear de novo não existe ainda**
(Passo 11), e um toque por engano não teria volta no celular. Por isso há um
alerta:

- **o título:** "Desbloquear esta pessoa?";
- **o texto:** "Vocês voltam a se ver. A amizade e o seguir não voltam — e
  bloquear de novo, por enquanto, só pela web."

O pedido sai só do botão "Desbloquear" do alerta.

### "Desbloqueada" só com a confirmação do servidor (regra 5)

O `delete` volta com as linhas apagadas (`.select("bloqueado")`).

- **Uma linha apagada:** "Desbloqueada. Vocês voltam a se ver; a amizade e
  o seguir não voltam."
- **Nenhuma** (já tinha sido desbloqueada pela web ou por outro aparelho):
  "Essa pessoa já não estava bloqueada." A pessoa sai da lista nos dois
  casos.
- **Erro:** a pessoa fica na lista, e a frase diz por quê (sem conexão, ou
  "Tente de novo"), nunca o texto cru do banco.

### Colunas explícitas (regra 3) e a RLS decidindo (regra 6)

- **A lista pede só `bloqueado,created_at`** (escopo
  `bloqueios.proprias`). O `bloqueador` é a própria pessoa e não precisa
  voltar.
- **O filtro por `bloqueador`** vai por extenso na leitura e no `delete`,
  como nas outras fontes do app; quem decide continua sendo a política.

### Uma trava por vez (ADR 0041)

A trava é uma referência:

- o segundo toque no alerta não manda outro pedido;
- com um desbloqueio em curso, outro alerta nem abre.

## Custo

Bundle **+12,0 KiB** (iOS +12.321 bytes, Android +12.388): iOS 5.087.754,
Android 6.354.677, numa cópia limpa. **A folga é de 23 KiB nas duas.**

## Mutações

**Vinte e dois mutantes, 20 pegos na primeira rodada.** Eles cobriram:

- a frase sem rede e os dois erros;
- a resposta que não é lista;
- a linha sem quem foi bloqueado;
- a confirmação pela linha apagada;
- o começo do id e a data;
- as colunas do escopo;
- as duas travas e a trava que solta;
- tirar da lista e a frase certa;
- o registro das duas falhas;
- o botão do alerta e o "Tentar de novo";
- a entrada na Conta.

**Os dois que escaparam:**

- **Uma data que não é texto virava data** (`String(12345)` daria 1970). É
  um defeito que os testes não pegavam. O caso entrou no teste, e o
  mutante foi pego na reexecução.
- **`l ?? {}` no lugar de `l && typeof l === "object" ? l : {}`** é
  equivalente: um valor primitivo não tem `bloqueado` e cai no filtro do
  mesmo jeito. O código ficou como estava, explícito.

**21 de 22, e o que sobrou é equivalente.**

## Riscos

- **Nada disto rodou num aparelho.**
- O "começo do id" não diz quem é. O dia do bloqueio ajuda, mas quem
  bloqueou muita gente no mesmo dia vai precisar da web, que às vezes ainda
  tem o nome guardado.
