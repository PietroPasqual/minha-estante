# 0041 — As anotações no perfil, em lote

Data: 2026-10-02
Situação: aceita
Contexto do passo: Passo 12e do prompt mestre (Privacidade, o resto do
painel da web)

## O que a produção disse (02/10, contagens agregadas)

- **59 anotações em 12 contas, 34 marcadas para o perfil.** Uma conta tem
  33 anotações.
- A RLS de `obras_notas` é "só o dono" para ver, criar, mudar e apagar.
- A tabela **não tem gatilho**: mudar a marca não toca a obra.

## O recorte

Na Privacidade (ADR 0040), a seção **"Anotações no perfil"**, com o par da
web:

- **"Esconder todas"** não pergunta. É a saída de quem publicou demais:
  fechar não expõe ninguém, e hesitar custa caro.
- **"Mostrar todas no perfil"** pergunta e diz o **número** ("Mostrar 2
  anotações no perfil?"), com o aviso da web sobre o texto antigo. Sem nada
  a publicar, a pergunta vira aviso, sem botão de publicar.

A seção também mostra quantas anotações há e quantas estão no perfil. Ela
aparece também para a conta sem linha em `perfis`, porque a anotação não
depende dela.

## Decisões

### O banco primeiro, como na web

O `update` de `obras_notas` funciona assim:

- vai por `user_id`, e não por uma lista de ids;
- só toca o que está no **outro** estado;
- devolve só `obra_id`, nunca o texto;
- não cria linha: obra sem anotação continua sem.

Só depois da confirmação o aparelho muda. Uma tela que diz "escondidas"
antes do banco pode estar dizendo o contrário da verdade sobre privacidade.

### A fila no meio: a trava da sincronização

Uma edição de anotação feita offline espera na fila com a marca de antes. Se
subisse depois do lote, "Esconder todas" seria **desfeito em silêncio**. Por
isso o lote segue esta ordem:

1. toma a **mesma trava** da sincronização (`sync:fila`), com um dono
   próprio, e nada sobe nem desce no meio; com a sincronização rodando,
   ele não começa e diz "tente de novo em instantes";
2. muda o banco;
3. no aparelho (`repositorio.marcarNotas`):
   - muda a marca de toda obra com texto, sem mexer no `updated_at` — nada
     foi editado, e a obra não sobe em "Recentes";
   - **reescreve cada edição de anotação pendente** com a marca nova e o
     texto de agora. A operação parada funde; a que já estava no ar ganha
     uma sucessora, que sobe depois dela. A edição pendente que já apagou o
     texto fica como está;
4. solta a trava, também quando algo falha.

Se o banco falha, nada muda no aparelho. Se o aparelho falha depois do
banco, a tela diz exatamente isso ("mudaram no servidor, mas este aparelho
não conseguiu acompanhar").

### A trava da tela é uma referência

O "Mostrar" da pergunta do sistema guarda a função do momento em que a
pergunta abriu, com o estado `rodando` ainda falso. Escrevendo o teste de um
mutante que escapou, apareceu um **defeito real**: a pergunta esquecida
aberta disparava um segundo lote no meio do primeiro. A trava virou
`useRef`, e o teste ficou.

## Custo

Bundle **+14,0 KiB** (iOS +14.299 bytes, Android +14.268): iOS 4.960.145
bytes, Android 6.227.062, numa cópia limpa. **Folga de 147 KiB.** Nenhuma
dependência nova.

## Mutações

Vinte e um mutantes no lote, no repositório, na ligação com o Supabase e na
tela.

- **Primeira rodada: 19 de 20.** Escapou a guarda de "rodando", e o caso
  escrito para ela achou o defeito acima.
- **Depois da correção:** 20 de 21. Escapou "soltar a trava da tela no fim",
  que ganhou o caso de dois lotes seguidos, inclusive depois de uma falha.
  Segunda rodada: 1 de 1.

## Riscos

- **Nada disto rodou num aparelho.** O `Alert` do sistema e o tempo do lote
  numa estante grande, só medindo.
- Durante o lote, a sincronização espera. O lote é uma consulta e algumas
  escritas locais, mas numa rede lenta a fila fica parada esse tempo.
- O mesmo padrão de trava por estado existe na saída da Conta
  (`executarSaida`, também atrás de um `Alert`). Ali o efeito de um segundo
  toque é sair duas vezes, o que não faz mal. Fica registrado, sem mudança.
