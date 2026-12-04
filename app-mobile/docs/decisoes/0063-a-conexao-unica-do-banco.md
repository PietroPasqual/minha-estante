# 0063 — A conexão única do banco do aparelho

Data: 2026-12-04
Situação: aceita
Contexto do passo: Passo 16h, o que o dono viu no APK de teste do Passo 16g

## O que o dono relatou

Quatro capturas do APK `estanty-teste` (run 47338366813), com a conta
sincronizada e a rede boa:

- **a Estante** mostrou "Não foi possível ler a estante deste aparelho",
  com as 65 obras de antes ainda na tela;
- **o Perfil** mostrou "Não foi possível ler a sua estante neste aparelho";
- **a Obra** disse "Esta obra não está mais na estante deste aparelho"
  (e a obra estava);
- **o Descobrir** ficou em "carregando as sugestões…" sem sair.

Os dados da conta no Supabase estão limpos (70 obras, colunas certas,
nenhum valor estranho) e todos os endpoints e RPCs que o app chama
respondem. O problema era do aparelho, não do servidor.

## A causa

O `banco.ts` e o `local.ts` abriam o mesmo arquivo `estanty.db`, cada um
com o seu `openDatabaseAsync`, e guardavam a conexão **depois** do
`await`. Na abertura do app, Estante, Perfil, sincronização e as marcas
pedem o banco ao mesmo tempo: cada pedido via "ainda não abriu" e abria
de novo.

No Android, o expo-sqlite reaproveita a conexão nativa do mesmo arquivo
(`addRef()`), mas cada chamada recebe um **embrulho JS novo**. Quando o
coletor de lixo recolhe um embrulho que ficou órfão, o
`sharedObjectDidRelease()` dele **fecha a conexão nativa**, sem olhar a
contagem de referências. A partir daí toda leitura falha até o app ser
fechado — exatamente o que as quatro telas mostraram, minutos depois de
abrir.

O ADR 0061 tinha tratado as falhas passageiras (tentar de novo); esta é
a causa que sobrava.

## A decisão

- **`src/dados/conexao.ts`** é o único lugar que abre o banco. Ele
  guarda a **promessa** da abertura, não o resultado: quem pede junto
  espera a mesma abertura, e só existe um embrulho. Se a abertura falha,
  a promessa é esquecida e o próximo pedido tenta de novo.
- `banco.ts` e `local.ts` usam essa conexão. O `local.ts` também guarda
  como promessa a criação da tabela `marcas`.
- **As telas que ainda mentiam ao falhar:**
  - a Obra, quando a leitura falha, diz "Não foi possível ler esta obra
    no aparelho agora." com "Tentar de novo" — e só diz "não está mais na
    estante" quando a obra de fato não existe;
  - as Recomendadas do Descobrir, quando a estante não pôde ser lida,
    dizem isso com "Tentar de novo", em vez de carregar para sempre.

Uma varredura das outras promessas sem tratamento (19 candidatas) achou
só essas duas; as outras já tratam o erro por dentro.

## Testes e medidas (medidos nesta execução)

- `conexao-unica.test.ts`: seis pedidos juntos de `banco` e `local` → uma
  abertura; depois de aberta ninguém abre de novo; a tabela das marcas é
  criada uma vez; uma abertura que falhou não fica presa. Contra o código
  antigo, o primeiro teste falha (6 aberturas).
- Telas: a Obra que não pôde ser lida (3 testes) e as Recomendadas sem
  estante (1 teste).
- `npm run conferir`: 133 suítes, 3612 testes, linhas 95,28%.
- Orçamento: Android 6 516 202 bytes (+~1,1 KiB), folga 120 KiB.

## Riscos

- Sem emulador no ambiente (sem KVM): a prova é o próximo APK, no
  aparelho do dono (regra 11).
- Se um dia outro arquivo abrir o banco por fora de `conexao.ts`, a
  corrida volta. O comentário em `conexao.ts` e este ADR dizem por quê.

## Fora deste passo (achados do backend, sem mudança)

- As funções `buscar-trakt` e `avisar-capitulos` não estão publicadas:
  o importador do Trakt do **site** recebe 404. Publicar é pelo fluxo
  manual `publicar-funcoes.yml`, com aprovação do dono (regra 4).
- A migração `push_nativo` não está aplicada; o app ainda não a usa.
- Avisos do advisor: funções SECURITY DEFINER chamáveis por anon (6) e
  authenticated (31), 13 tabelas com RLS e sem política, proteção de
  senha vazada desligada.

## Rollback

Reverter o commit do Passo 16h. Os dados do aparelho não mudam de forma.
