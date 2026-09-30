# Excluir a conta — o plano, e o que dele já existe

**Este cabeçalho dizia "hoje não existe", e isso ficou falso em
04/09/2026.** O código entrou naquele dia (commit `17025df`) e o
documento não foi atualizado junto — o mesmo defeito que a seção de
premissas do `PENDENTE.md` existe para evitar: um fato medido morando
dentro de um item, onde só quem lê aquele item o encontra.

## O que existe, conferido no código em 11/09/2026

| peça | onde | estado |
|---|---|---|
| Edge Function | `supabase/functions/apagar-conta/` (`index`, `plano`, `executar`) | escrita e com testes |
| Serviço do app | `app-react/src/services/contaService.js` | chamando `functions.invoke` |
| Tela | `app-react/src/features/perfil/ApagarContaCard.jsx` | montada em `ConfiguracoesTab.jsx:552` |
| Exportação antes de apagar | `backupService.reunirTodosOsDados` | ligada ao passo 2 |
| Página pública | `app-react/public/excluir-conta.html` | escrita, com lacunas marcadas |

## As duas coisas que faltam, e as duas são do painel

**1. A função pode não estar publicada.** O fluxo `publicar-funcoes.yml`
tem quatro execuções em toda a história do repositório, e o job de cada
uma se chama `Publicar buscar-tmdb`. A opção `apagar-conta` existe no
menu desde `ab10e1b` e nunca foi escolhida. Conferir:

```
curl -i -X OPTIONS https://<ref>.supabase.co/functions/v1/apagar-conta
#   404 -> não publicada        200 ou 401 -> publicada
```

`OPTIONS` e não `POST`: a função responde `"ok"` ao preflight sem
executar nada (`index.ts:56`).

**2. ~~O `denunciante_id` ainda é `not null`.~~ — RESOLVIDO em
15/09/2026.** O `denuncias-denunciante-anulavel.sql` foi rodado no
painel, e o dono mediu na mesma janela:

```
alvo_dono_id      YES
denunciante_id    YES     <-- era NO
```

Enquanto era `not null`, o passo `anonimizarDenuncias` estourava para
**quem já denunciou alguém** — e como ele está em `ESSENCIAIS`
(`plano.ts:39`), o Auth nunca era apagado. Quem nunca denunciou apagava
a conta normalmente; quem denunciou não conseguia sair.

Consequência para a tela: `denuncias_anonimizadas` **saiu** do conjunto
"só o servidor conserta" (`lib/exclusao.js`). O passo escreve apenas
nulo nas duas colunas, roda como `service_role` (RLS não o alcança) e é
idempotente — a segunda passagem não encontra linha para atualizar, o
que é sucesso. Se ele falhar agora, é rede ou tempo esgotado, e repetir
adianta.

Manter a frase antiga seria pior que nunca tê-la escrito: ela mandaria
procurar o suporte justamente quando tentar de novo resolve.

O que existe já pronto é a peça de que tudo isto depende: **"Exportar
todos os meus dados"** (Bloco 5.2). Apagar sem oferecer a cópia antes
seria pedir uma decisão irreversível sem dar o que ela custa.

---

O plano original, abaixo, continua valendo como descrição do desenho.

---

## 1. Por que não dá para fazer no navegador

Apagar o usuário do Auth é `auth.admin.deleteUser()`, e isso exige a
**service-role key** — a chave que ignora RLS e abre o banco inteiro. Ela
não pode existir no JavaScript: qualquer visitante a leria.

Então a exclusão é uma **Edge Function**, que:

- recebe o token da própria pessoa (`verify_jwt` ligado);
- descobre quem é pelo `sub` desse token, **nunca** por um `user_id` que
  o navegador mande — senão qualquer pessoa logada apagaria a conta de
  outra;
- guarda a service-role key do lado dela, num secret.

## 2. O fluxo, em ordem

```
 1. a pessoa pede                              (tela)
 2. relatório: o que exatamente será apagado   (tela, lendo o banco)
 3. oferta de baixar todos os dados            (tela, 5.2)
 4. reautenticação: a senha atual              (tela → conferirSenha)
 5. confirmação explícita: digitar o @nick     (tela)
 6. a fila offline é descartada                (tela, antes de chamar)
 7. arquivos do Storage                        (função)
 8. dados sem cascata                          (função)
 9. o usuário do Auth                          (função)
10. sair da sessão                             (tela)
```

A ordem de 7 → 9 não é arbitrária: o Auth é o **último**. Enquanto o
usuário existe, tudo é retomável — se a função morrer no meio do passo
8, a pessoa ainda entra e tenta de novo. Apagando o Auth primeiro,
qualquer falha depois deixa arquivos e linhas órfãos sem ninguém que
possa alcançá-los.

### Passo 4 — reautenticação

Mesma porta da troca de senha: `perfilService.conferirSenha`. Uma sessão
esquecida aberta num computador emprestado não pode apagar uma conta.

### Passo 5 — confirmação explícita

Digitar o próprio @nick, e não "tem certeza?". Um segundo clique é
reflexo; escrever o próprio nome é uma frase que a pessoa lê.

### Passo 6 — a fila offline

`sync:fila:<user_id>` (ver `lib/fila.js`, Bloco 1) pode ter operações
esperando. Elas precisam ser **descartadas antes** da chamada: se a fila
esvaziar depois da exclusão, ela vai tentar gravar em nome de um usuário
que não existe mais — e, no aparelho de quem entrar em seguida com outra
conta, a gaveta por conta impede que essas operações vazem, mas a fila
antiga fica ocupando espaço para sempre.

`filaLimpar(userId)` **existe desde 03/09/2026**. Ele já existia sem
argumento, esvaziando a gaveta da conta ATIVA — e isso não bastava: o
`conta` é estado de módulo posto pelo `setUser`, e a sessão termina no
passo 10. Qualquer coisa que a zere antes (token que não renova, logout
de outra aba, uma reordenação futura destes passos) transformaria a
chamada em no-op silencioso, e a gaveta ficaria no aparelho para sempre.

Nomear a conta tira a dependência de ordem: quem apaga sabe de quem é a
conta. A função devolve se havia gaveta, para a tela poder relatar.

## 3. O que o banco já apaga sozinho

Levantado das chaves estrangeiras do `esquema-atual.sql`. Estas somem no
`delete` do usuário do Auth, sem ninguém pedir:

| tabela | por |
|---|---|
| `perfis`, `perfis_share` | `user_id` |
| `obras` → e por elas `obras_notas`, `leituras`, `curtidas`, `atividades` | `user_id` |
| `colecoes`, `metas`, `visitas`, `push_inscricoes`, `molduras_cedidas` | `user_id` |
| `amizades` | `de` **e** `para` |
| `seguidores` | `seguidor` **e** `seguido` |
| `mensagens` | `de` **e** `para` |
| `grupos` (os que ela criou) → e por eles `grupo_membros`, `grupo_mensagens` | `dono` |
| `grupo_membros`, `grupo_mensagens` (nos grupos de outros) | `user_id` / `de` |
| `atividades`, `comentarios`, `curtidas_atividade` | `user_id` |
| `depoimentos` (os que ela escreveu **e** os escritos sobre ela) | `autor_id` **e** `dono_id` — ver `depoimentos.sql`, que nasceu depois do retrato |

`obras.compartilhada_de` é `ON DELETE SET NULL`: a obra que um amigo
copiou **fica com ele**, perdendo só a atribuição. É o comportamento
certo — a estante dele não pode encolher porque outra pessoa saiu.

O `exclusao-em-cascata.test.js` guarda essa tabela: uma coluna de dono
nova que não cascatear derruba o teste, em vez de virar linha órfã
descoberta seis meses depois.

### 3.1 O schema `interno` (revisão de segurança de 23/09/2026)

Fora da API, e fora do `esquema-atual.sql` — por isso com regra própria
(o `revisao-de-seguranca.test.js` exige `on delete` em toda referência a
`auth.users` das migrações desta revisão):

| tabela | o que guarda | ao apagar a conta |
|---|---|---|
| `interno.limites` | contadores de limite por ação e janela | `CASCADE` — somem |
| `interno.catalogo_votos` | o último total que a conta viu em cada obra | `CASCADE` — somem, e o total servido é recalculado no próximo voto |
| `interno.catalogo_log` | quem criou linha no catálogo ou acrescentou id | `SET NULL` — o registro fica, sem o nome |
| `interno.visitas_vistas` | hash do par visitante/perfil do DIA | sem `user_id`; o sal do dia é apagado no dia seguinte |
| `interno.catalogo_verificado` | quando cada obra do catálogo foi conferida na fonte | sem `user_id`: não guarda pessoa nenhuma, e sai junto com a obra |
| `interno.marcos` | as etapas de implantação que já rodaram (o corte do catálogo) | sem `user_id` |

A gravação pelo servidor (Edge Function `catalogo-verificado`) usa as
mesmas tabelas: o `catalogo_log` dela leva `via = servidor` no detalhe e
anula o nome do mesmo jeito, e os contadores de cota ficam em
`interno.limites`.

O catálogo (`midias`) e o cache (`buscas`) continuam sem dono: a obra que a
pessoa catalogou fica para as outras.

## 4. O que NÃO some sozinho — e a decisão de cada um

### 4.1 Arquivos do Storage

`avatars/<user_id>/…` e `capas/<user_id>/…` não têm relação nenhuma com
o banco: ficam lá para sempre. A função precisa listar a pasta e apagar,
nos dois baldes (e em `posts`, se um dia for usado).

> **DECIDIDO em 03/09/2026:** aceitar a imagem quebrada, com a capa
> virando `null` na obra de quem copiou.
>
> A capa que um amigo copiou aponta para o arquivo **desta** pessoa (ver
> `capaService.js`, que não apaga na troca justamente por isso). Apagar a
> pasta quebra a imagem na estante dele.
>
> A alternativa era copiar o arquivo para a pasta de quem copiou. Custa
> uma cópia por obra afetada, no momento em que alguém está saindo, e
> multiplica arquivo que ninguém pediu para guardar. Perdeu.
>
> **O que isto implica, e é a parte que precisava de autorização:**
> apagar a conta de A **grava na estante de B**. É um `update` na obra de
> outra pessoa, disparado por um ato de um terceiro. Fica registrado aqui
> porque quem for implementar precisa saber que essa escrita é
> deliberada, e não um efeito colateral que escapou.
>
> A obra do amigo continua inteira: título, capítulo, nota, tudo. O que
> sai é a capa, e ela volta com um toque em "buscar capa".
>
> A regra prática para a função: `update public.obras set cover_url = null
> where cover_url like '%/capas/<user_id>/%'` — antes de apagar a pasta,
> nunca depois, senão uma falha no meio deixa obra apontando para arquivo
> que já não existe.

### 4.2 Denúncias

`denuncias` **não tem chave estrangeira** para `auth.users`:
`denunciante_id` e `alvo_dono_id` são uuid soltos. Nada acontece com
elas, e isso é escolha, não esquecimento.

> **DECIDIDO em 03/09/2026:** a denúncia **fica**, e o `denunciante_id`
> vira nulo. O mesmo para `alvo_dono_id` nas denúncias contra ela.
>
> Ela é o registro de uma moderação: apagá-la esconderia por que algo foi
> tirado do ar, e quem apagou a conta não deveria conseguir apagar junto
> o histórico do que denunciou ou do que foi denunciado nela.
>
> Anular o id é o meio-termo honesto — o registro sobrevive, a ligação
> com a pessoa não. É também o que a LGPD pede em espírito: o dado deixa
> de ser pessoal sem que o fato desapareça.
>
> **O que isto obriga — e um dos dois já está conferido:**
>
> ```
> alvo_dono_id      aceita nulo:  SIM
> denunciante_id    aceita nulo:  NÃO   <-- é not null hoje
> ```
>
> Conferido no banco em 03/09/2026. Ou seja, **do jeito que está, a
> decisão não funciona**: o `update ... set denunciante_id = null`
> estoura com violação de not-null.
>
> O primeiro passo da implementação, então, não é a função — é:
>
> ```sql
> alter table public.denuncias alter column denunciante_id drop not null;
> ```
>
> É aditivo e não toca em linha nenhuma. **Não foi rodado**: mexer no
> esquema por causa de um recurso que ainda não existe seria inventar
> necessidade, e a hora certa é junto do resto.
>
> Falta ainda conferir a outra ponta: a tela de denúncias precisa tratar
> "denunciante desconhecido" sem quebrar. Isso é código, e é para olhar
> quando a tela for mexida.

### 4.3 O que a pessoa escreveu no chat de outros

`mensagens` e `grupo_mensagens` cascateiam — o histórico some dos dois
lados. É o que a maioria dos apps faz e é a leitura mais protetora da
privacidade de quem sai, mas quem ficou perde metade da conversa.
Nenhuma mudança proposta: só registrado para não ser surpresa.

## 5. Falhas parciais

O passo 7 (Storage) e o 8 (dados sem cascata) podem falhar sozinhos. A
função deve:

- **continuar** depois de uma falha, e devolver a lista do que não deu;
- **não apagar o Auth** se algo essencial falhou — a pessoa entra de novo
  e repete, e a segunda tentativa encontra menos coisa (todo passo é
  idempotente por construção: apagar o que já não existe não é erro);
- devolver `{ apagado: [...], faltou: [...] }`, e a tela mostrar o que
  faltou em vez de dizer "conta apagada".

O arquivo órfão no Storage é o único resto tolerável: ele não é
alcançável por ninguém depois que a obra some, e a faxina do
`limpar-storage.sql` o pega.

## 6. O relatório do passo 2

Antes de confirmar, a tela mostra o que vai sumir — contado, não
estimado. As contagens saem da MESMA consulta que a exportação completa
já faz (`reunirTodosOsDados`), então não é código novo:

```
Serão apagados:
  312 obras e 45 anotações
  1.204 marcações de capítulo
  8 coleções
  23 amizades e 12 seguidores
  456 mensagens
  17 publicações
  3 arquivos enviados
```

## 7. O que falta para implementar

1. ~~**Sua decisão** nos dois pontos da seção 4.~~ — tomadas em
   03/09/2026, e escritas lá.
2. `supabase/functions/apagar-conta/` — **escrita em 03/09/2026, e NÃO
   publicada.** São três arquivos, e a divisão é o que a torna
   verificável sem deploy:

   - `plano.ts` — as decisões (quem é apagado, o que é essencial, a
     ordem). 11 testes.
   - `executar.ts` — a orquestração: continuar depois de uma falha, não
     apagar o Auth com pendência, não deixar um balde derrubar o outro.
     11 testes, com as operações injetadas.
   - `index.ts` — a casca do Deno. Monta o cliente, traduz cada operação
     para uma chamada, devolve JSON. É a única parte não testável sem
     publicar, e por isso é a mais fina possível.

   **Publicar exige duas coisas suas:**

   ```
   npx supabase secrets set SUPABASE_SERVICE_ROLE_KEY=...
   npx supabase functions deploy apagar-conta
   ```

   Sem `--no-verify-jwt`, e isso não é detalhe: é a conferência de
   assinatura do gateway que permite confiar no `sub`.
3. ~~`filaLimpar(userId)` em `lib/fila.js`.~~ — FEITO em 03/09/2026.
4. ~~A tela, em Configurações, separada do resto por uma linha e com o
   fluxo dos passos 1–6.~~ — FEITA em 03/09/2026. Ela está completa e
   inerte: os passos 1 a 5 funcionam, e o 6 recebe "a exclusão ainda não
   foi publicada" enquanto a função não estiver no ar.
5. ~~SQL: **um `alter table`**, e ele é o primeiro passo, não o
   último.~~ — FEITO em 15/09/2026. O
   `denuncias-denunciante-anulavel.sql` foi rodado e conferido: as duas
   colunas aceitam nulo. O resto da exclusão de denúncias é `update`
   dentro da função, sem migração.

Nada disso foi feito, e agora é só trabalho: as duas decisões que
faltavam foram tomadas. O que resta é a função, a limpeza da fila, a tela
e um `update` que já está escrito na seção 4.
