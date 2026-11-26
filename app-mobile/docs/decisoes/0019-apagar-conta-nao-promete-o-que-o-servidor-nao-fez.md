# 0019 — Apagar conta não promete o que o servidor não fez

Data: 2026-09-15
Situação: aceita — com um bloqueio de publicação em aberto

## Por que este passo, e por que agora

A App Store exige exclusão de conta **dentro do app** onde há criação de
conta dentro do app. O Passo 6 acabou de criar contas. Isto deixou de ser
opcional e passou a ser bloqueio de publicação.

## O bloqueio que continua com o dono

O `apagar-conta` **falha permanentemente** para quem já denunciou ou foi
denunciado. O passo `denuncias_anonimizadas` escreve `null` em
`denuncias.denunciante_id`, e a coluna é `not null` até alguém rodar
`supabase/denuncias-denunciante-anulavel.sql`. Esse passo é **essencial** no
plano, então o Auth nunca é apagado: a pessoa fica com a conta inteira.

O arquivo do conserto existe, está correto (`drop not null` é afrouxamento:
nenhuma linha lida, nenhuma escrita, nenhum índice reconstruído) e está
registrado na `ordem.txt`. Ele **não foi rodado em produção**. E a função
pode não estar publicada, porque publicá-la exige a service-role key num
secret — o que não é decisão de código.

**Publicar o app com esta tela antes de rodar o SQL é publicar um botão de
apagar conta que falha para um subconjunto de pessoas.** A tela não esconde
isso, mas a tela honesta não substitui o conserto.

## O que a tela faz com isso

Ela nunca diz "conta apagada". A função devolve 200 mesmo com pendência, e a
tela lê `faltou`:

- **`storage`, `capas_anuladas`** — passos idempotentes que falham por rede
  ou arquivo travado. A frase manda repetir, e repetir resolve: cada
  tentativa encontra menos coisa.
- **`denuncias_anonimizadas`** — repetir **não** resolve. A frase diz que é
  problema nosso, manda escrever para o suporte, e não manda tentar de novo.

Sem essa separação, o conselho vira um laço: a pessoa digita a senha, escreve
o endereço inteiro, espera, e lê a mesma frase. Ela conclui que não consegue
sair, e está certa — e não é culpa dela.

Um passo insolúvel no meio de solúveis contamina o conjunto: se `storage` e
`denuncias_anonimizadas` falharem juntos, a frase é a do suporte.

`nao-publicada` é estado próprio, e não erro genérico: um projeto que ainda
não recebeu a última publicação tem de dizer o que falta.

## Os quatro passos, e onde eles diferem da web

A web tem cinco: relatório, backup, senha, @nick, apagando.

**A senha antes da confirmação digitada.** Um aparelho destravado na mão de
outra pessoa tem a sessão viva; só a senha separa "é você" de "é quem pegou o
celular". E pedir depois faria alguém escrever o endereço inteiro para
descobrir que errou a senha.

**A confirmação é o e-mail, e não o @nick.** Uma conta criada pelo app não
tem @nick (ADR 0018). A regra de comparação é a mesma da web, fixada por
vetor: `@` da frente e espaços das pontas não contam, caixa não conta, e o
meio não é tolerado — aí já é outro endereço.

**O relatório conta o que ESTE aparelho sabe, e diz isso.** A web conta a
partir da mesma consulta que a exportação faz, e assim o relatório não
promete apagar uma coisa e a exportação levar outra. Aqui não há exportação;
apresentar a contagem local como se fosse o total seria o defeito que a web
evitou. A tela diz que o servidor também tem perfil, amizades, mensagens,
publicações e comentários.

**O backup aponta para o site.** O app não exporta, e o passo diz isso em vez
de fingir que exporta. Depois de apagar não há como recuperar nada — nem por
suporte —, então o passo fica no caminho e não é escondido.

## Consequências

- `src/testes/porta-de-entrada.test.ts` lê a tela e exige: nenhuma frase de
  sucesso fixa, a pendência saindo do `mensagemDoQueFaltou`, os três estados
  de falha com caminho próprio, nenhum deles deixando a tela travada em
  "apagando", a senha antes do `apagarConta`, e a sessão local saindo depois.
  Três mutações derrubam esses testes.
- Apagou de verdade: a sessão local sai como num logout. Ela não vale mais
  nada, e deixá-la faria a próxima abertura tentar usar um usuário que não
  existe.
