# 0023 — A estante desce, e o que a subida tinha de errado

Data: 2026-10-01
Situação: aceita
Contexto do passo: Passo 7 — offline e sync (fechamento)

## O que estava faltando

O app só subia. `COLUNAS_DA_ESTANTE` estava declarada e ninguém a usava:
quem já usa o Estanty na web abria o app com a estante vazia, e uma edição
feita na web nunca aparecia no celular. A tela Ler (Passo 10) começa por
"escolher obra", então ela nasceria sem nada para escolher.

## O que o diagnóstico achou antes de escrever a descida

Quatro defeitos no caminho de **subida**, todos invisíveis aos testes porque
o dublê de servidor aceitava qualquer coisa — e o app nunca tinha falado com
um Postgres. Medidos contra o banco de produção em 30/09 (`leituras.id`,
`obras.id` e `user_id` são `uuid`; a fila classifica 22P02 como validação,
portanto permanente):

| | defeito | efeito |
|---|---|---|
| D1 | o `opId` da leitura vinha de `Math.random().toString(36)` | todo `+1` feito no app ia para a quarentena na 1ª tentativa (22P02) |
| D2 | `repo.remapear` existia, tinha teste e não tinha chamador | depois de subir, a obra criada no app ficava `tmp_`: toda alteração seguinte era adiada para sempre, e apagá-la era pulada como "nunca existiu" |
| D3 | sem id nascido no aparelho | um insert cuja resposta se perdeu duplicava a obra no servidor |
| D4 | `useSincronizacao` montava as funções com o `userId` da montagem | numa instalação nova, tudo subia com `user_id: ""` (22P02); depois de trocar de conta, com o id da anterior (42501) |

## As decisões

**O id nasce UUID, e o repositório recusa o que não for.** O gerador deixou
de ter padrão; a produção passa `Crypto.randomUUID`. Um gerador errado
estoura no primeiro toque, antes de gravar, em vez de mandar a alteração em
silêncio para a quarentena. Com `tmp_<uuid>`, o id real é **dedutível** do
temporário (`nucleo/ids.ts`), e é isso que torna o reenvio seguro (23505 =
sucesso) e o remapeamento recuperável.

**O dono é perguntado a cada envio**, e não na montagem.

**A subida avisa a estante** (`remapearLocal`), e **a descida cura** o
remapeamento que se perdeu: `tmp_<uuid>` local com `<uuid>` no servidor é a
mesma obra.

**A descida roda na mesma trava da subida, depois dela.** Fora da trava, uma
subida podia concluir uma alteração entre a leitura do servidor e a
conciliação, e a cópia velha desfaria na tela o que a pessoa acabou de
fazer. Espaçada em 5 minutos, como a recarga da história; o `manual` e a
sessão nova não esperam. A marca é posta só depois de dar certo.

**A leitura é paginada, filtrada pelo dono e com colunas explícitas.** Páginas
de 500 pelo `id`, até a página vazia — o Supabase corta em 1.000, e uma
resposta cortada faria a conciliação APAGAR do aparelho a metade que não
veio. O `user_id` é obrigatório porque a RLS de `obras` também entrega a
estante dos amigos. Desce só o que o SQLite guarda.

**A conciliação é uma função pura** (`nucleo/conciliar.ts`). O servidor é a
verdade, com três exceções, todas alteração de gente a caminho: obra com
operação pendente fica como está; `tmp_` que o servidor não tem fica; obra
apagada aqui com o `delete` na fila não volta. Operação em **quarentena não
protege**: o servidor já a recusou, e mostrar a versão recusada seria mostrar
um estado que não existe em lugar nenhum (a exceção é o `tmp_`, que não tem
versão do servidor para pôr no lugar). Obra apagada no servidor sai do
aparelho **com as leituras dela**, como a chave estrangeira (`on delete
cascade`) faz lá.

Ler as pendências, decidir e gravar acontecem **numa transação só**; a rede
fica fora dela.

**Status desconhecido cai em "lendo"** — a escolha do `atividadeDe` da web —
e aparece na aba Lendo. O valor cru fica no SQLite e não sobe: a fila só
manda `status` quando a pessoa o muda. Uma obra com um status de uma web
mais nova continua com ele no servidor. Isso paga a dívida que o ADR 0022
deixou.

**A renovação no 401 de relógio atrasado foi portada** de
`lib/sessaoRecusada.js` (`dados/sessaoRecusada.ts`) e ligada ao cliente do
Supabase. O porte é conferido contra a implementação da web em 19 cenários
gerados (`vetores/gerar-sessao.mjs`): cada pedido sai com os mesmos tokens,
o mesmo número de renovações e o mesmo status. Os tokens vão no JSON como
descritores, e não como JWT.

## Como isso é provado

`sync-do-app.test.ts` monta o sincronizador do app pelo mesmo
`contextoDoApp` que a produção usa, contra um servidor de mentira que recusa
o que o Postgres e a RLS recusariam. Cada um destes reprova pelo menos um
teste quando quebrado de propósito: desligar o remapeamento local, congelar
o dono, tirar o filtro do dono (no adaptador e na descida), parar na
primeira página, deixar a quarentena proteger, apagar `tmp_`, tirar o
`statusDe`, tirar a guarda do UUID, tirar da renovação a checagem de conta,
a trava contra laço ou a exceção das rotas `/auth/v1/`.

## O risco que fica

`banco.transacao` (`dados/banco.ts`) usa um contador **global** de
profundidade: uma chamada concorrente feita no meio de uma transação entra
nela em vez de esperar. Se a transação de fora desfizer, a de dentro é
desfeita junto, sem que quem a chamou saiba. É anterior a este passo; a
descida não o piora de forma relevante porque a transação dela só tem
SQLite e dura milissegundos. Consertar pede isolamento de verdade
(`withExclusiveTransactionAsync` ou uma fila de espera que reconheça
aninhamento), e é trabalho para um passo próprio.

## O que este passo não faz

Só `obras` (e, como antes, `leituras` e a meta) descem. Anotação privada,
resenha, releituras e o resto entram junto com as telas que os usam
(Passo 9). Nada disto rodou num telefone.
