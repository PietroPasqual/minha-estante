# 0021 — O conjunto vazio, e o mecanismo vivo

Data: 2026-09-15
Situação: aceita

## O que mudou no mundo

O dono rodou `supabase/denuncias-denunciante-anulavel.sql` em produção e
mediu na mesma janela:

```
alvo_dono_id      YES
denunciante_id    YES     <-- era NO
```

O P0 que atravessou dez passos deste projeto — desde a auditoria do Passo 1 —
está resolvido no banco.

## O que isso invalida do que eu escrevi

Três comentários meus passaram a mentir, e um deles é uma frase que a pessoa
lê na tela:

1. **`SO_O_SERVIDOR_CONSERTA` continha `denuncias_anonimizadas`**, com a
   justificativa "a coluna é `not null` até alguém rodar o SQL". A premissa
   caiu. Mantê-lo ali mandaria alguém procurar o suporte justamente quando
   tentar de novo resolve — o defeito espelhado do que existia antes.
2. O comentário do `index.ts` da Edge Function dizia "é `not null` hoje".
3. `EXCLUSAO-DE-CONTA.md` tinha a pendência em aberto em duas seções.

Conferi antes de mexer: `anonimizarDenuncias` escreve **apenas** nulo nas
duas colunas, roda como `service_role` (RLS não o alcança) e é idempotente —
a segunda passagem não encontra linha para atualizar, o que é sucesso. Não
sobrou nenhum outro motivo de falha permanente.

## Decisão

**O conjunto fica, vazio.** Ele é o lugar onde uma falha permanente futura se
registra; apagá-lo faria a próxima pessoa ter de redescobrir a regra.

**E o mecanismo passa a ser testável sem membros.** Com o conjunto vazio,
nenhuma entrada exercita o ramo do suporte — um teste que só afirmasse "hoje
manda repetir" passaria igual se o `some` tivesse sido apagado por engano.
Então o conjunto é exportado, e o teste (e o gerador do vetor) põe um passo
lá dentro, mede, e tira num `finally`.

Medido por mutação, nos dois lados: apagar o `some` derruba 3 testes no app e
1 na web.

## Duas melhorias que os testes antigos cobraram

Os três testes da web que quebraram não foram só atualizados — dois deles
apontavam coisas reais.

**"Repita" sem saída é outro laço.** Com o conjunto vazio, todo passo que
falha manda repetir. Isso é verdade para os que existem hoje, e é armadilha
se algum falhar por um motivo que ninguém previu: a pessoa repetiria para
sempre. Agora a frase de "repita" **também** aponta o suporte, como segunda
tentativa e não como primeira — e um teste exige essa ordem.

**"A sua conta continua inteira" vale nos dois ramos.** Estava só no do
suporte. Quem lê "repita" precisa da mesma garantia de que nada foi
destruído pela metade. Foi o teste chamado *"avisa que a conta continua
inteira, para a pessoa não achar que perdeu tudo"* que cobrou isso ao
quebrar.

## O que ainda falta para a exclusão funcionar

**Publicar a `apagar-conta`.** Ela precisa da `service_role` key cadastrada
como secret do projeto, e isso não é decisão de código. Enquanto não
estiver no ar, a tela do app diz *"A exclusão de conta ainda não foi
publicada neste projeto. Nada foi apagado"* — que é verdade.

Esse é o último bloqueio de publicação nas lojas que depende de servidor.
