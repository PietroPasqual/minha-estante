# Plano de segurança do Estanty — 16/09/2026

Base: `5365870f5e324253f78c8fb4baf0ec89833ae35b`.

**Nada foi alterado.** Este arquivo é leitura e classificação: não há migração
SQL, não há mudança de código, não há política tocada. Ele existe para ser
discutido antes de qualquer execução.

O escopo é o que está escrito no repositório — 70 arquivos `.sql`, 6 Edge
Functions, a Function de borda da Cloudflare, o `_headers`, o `vite.config.js`
e os 63 arquivos de `src/` que falam com o Supabase. O que só o painel
responde está separado na [seção 7](#7-o-que-só-o-painel-responde), e está
separado de propósito: um plano que mistura o que foi lido com o que foi
suposto não serve para decidir nada.

---

## 1. A primeira conclusão, e ela muda a ordem do resto

O pedido partia de cinco avisos do Security Advisor e propunha, a partir
deles, tirar o banco da frente do navegador. **Quatro dos cinco avisos já
foram triados neste repositório, com a decisão escrita e o motivo medido.**
Eles não são achados novos; são o estado desejado sendo relatado por uma
ferramenta que não lê comentário.

Isso importa porque muda a prioridade. O risco maior hoje não é o que o
Advisor aponta — é que **os controles que provariam que o Advisor está
enganado estão parados**, e que **três documentos do próprio projeto estão
descrevendo um sistema que já não existe**. Segurança que depende de leitura
humana de um arquivo de 79 mil caracteres é segurança que envelhece sem
avisar, e este repositório já nomeou esse defeito (a seção "Premissas" do
`PENDENTE.md`) antes de eu chegar.

---

## 2. As cinco premissas do pedido, reconferidas

| Premissa | Situação real | Evidência |
|---|---|---|
| Proteção contra senha vazada desligada | **Contraditória — não sei** | `src/lib/erroAuth.js:12` diz "o empurrão foi ligar a proteção contra senha vazada no painel" (passado); `PENDENTE.md` item 7 e o índice de 15/09 listam como aberta. Os dois textos foram tocados no **mesmo commit**, 04/09. Ver [A2](#a2--o-estado-da-senha-vazada-é-contraditório-no-próprio-repositório). |
| 5 funções `SECURITY DEFINER` abertas ao `anon` | **Deliberado, e são exatamente estas cinco** | `supabase/fechar-anon.sql` fecha tudo por lista de **exceções** e nomeia as cinco: `estante_publica`, `colecao_publica`, `registrar_visita_share`, `nick_disponivel`, `resumo_publico`. O Advisor contar 5 é a prova de que o arquivo rodou. |
| 29 funções `SECURITY DEFINER` acessíveis ao `authenticated` | **É o resultado pretendido** | O mesmo `fechar-anon.sql` faz `grant execute ... to authenticated` em cada função que revoga do `anon`. O número sobe a cada função nova, por desenho. |
| `unaccent` no schema `public` | **Aviso de organização** | `PENDENTE.md` item 9. Pertence ao dono da extensão; `revoke` de quem não é dono não faz nada e produziria relatório mentindo (`fechar-anon.sql`, cabeçalho). |
| Tabelas de backup com RLS e zero políticas | **É o cofre, não o furo** | `limpar-leituras-invalidas.sql:52-62`. RLS ligada sem política nenhuma = ninguém além do `service_role` lê. Era o objetivo. Fica uma ponta solta, em [M4](#m4--as-tabelas-de-backup-não-têm-data-de-morte). |

Sobre o `us-west-2`: latência é argumento real e vale por si. **Não é
argumento de LGPD.** A lei brasileira não exige residência de dados no
Brasil; ela exige base legal, finalidade e as garantias do art. 33 para
transferência internacional. Mudar de região sem mudar o contrato e o aviso
de privacidade não altera a conformidade — muda o ping. Vale fazer pelo ping.

Sobre os números: o `PENDENTE.md` registra **28 perfis e 886 obras em
02/09/2026**. O pedido fala em 64 usuários. Se os 64 forem de hoje, a base
**dobrou em duas semanas** — e isso muda a leitura de pelo menos dois itens
que foram decididos "porque nessa escala não compensa" (os índices do item 11
e a Trilha do item 6). É a primeira coisa que eu remediria.

---

## 3. Achados classificados

Nenhum achado **crítico** sobreviveu à leitura. Digo isso com a definição na
mão, para não virar elogio vazio: crítico seria dado de pessoa legível por
quem não deveria lê-lo, hoje, sem precisar de nada além do que já é público.
Não encontrei. A RLS está ligada nas tabelas que carregam pessoa, o `anon`
está fechado por lista de exceções, `mensagens` não tem `UPDATE` nem
`DELETE`, `erros` não tem `SELECT` nenhum, e as funções de catálogo passam por
`verify_jwt`.

O que segue é o que sobra — e o que sobra é, na maioria, **erosão**: controle
que parou, documento que envelheceu, token que não gira.

### Alto

#### A1 — A sonda de RLS está parada, e é o detector

`.github/workflows/ci.yml:178-260` tem um job `sondar-rls` que entra no banco
com duas contas de verdade e prova que a conta A não lê o que é da B. Ele
depende de seis segredos (`SONDA_A_EMAIL`, `SONDA_A_SENHA`, `SONDA_B_EMAIL`,
`SONDA_B_SENHA`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`). O
`PENDENTE.md` registra em **10/09/2026**: "faltam os seis".

Quando faltam, o job **não falha** — emite `::warning` e passa
(`ci.yml:235`). Isso é a escolha certa para não travar quem clona o
repositório, e é exatamente o que torna o item alto: **o CI fica verde sem
ter sondado nada**, e o verde é lido como prova.

Desde 10/09 entraram no `main`, entre outras coisas, a anotação publicada no
perfil (`notas-no-perfil.sql`, 3 funções `SECURITY DEFINER`) e a
reorganização de Configurações. Nenhuma delas foi verificada pelo único
controle automático de RLS que o projeto tem.

**Por que alto e não crítico:** não é um furo, é a ausência do detector de
furos. O estrago é condicional — mas é condicional a um erro humano numa
política, que é a classe de erro mais comum em RLS e a que este projeto já
cometeu duas vezes (`correcoes-seguranca.sql` bloco 1, e o
`atividade_visivel_para` que ficou aberto ao visitante por meses).

**O que fazer:** criar as duas contas descartáveis e cadastrar os seis
segredos. É a ação de melhor relação custo/benefício do plano inteiro e não
toca em uma linha de código.

#### A2 — O estado da "senha vazada" é contraditório no próprio repositório

`src/lib/erroAuth.js` foi escrito *porque* a proteção foi ligada — o arquivo
inteiro existe para traduzir o erro `pwned`, que, nas palavras dele, "cria um
caminho de erro que NUNCA existiu". Há teste cobrindo o caso
(`src/lib/erroAuth.test.js:10`). Ao mesmo tempo, o `PENDENTE.md` item 7
descreve como desligada, e o índice — atualizado em **15/09**, onze dias
depois — ainda a lista entre os cinco itens abertos.

Ou o interruptor está ligado e dois documentos mentem, ou ele foi desligado e
há código traduzindo um erro que não acontece mais.

**Por que alto:** é o controle que decide se o Estanty aceita uma senha que
já está numa lista pública de vazamento. Numa base que talvez tenha dobrado,
com login por e-mail e senha, é a diferença entre credential stuffing
funcionar e não funcionar. E não sei qual dos dois estados é o verdadeiro —
essa é a parte alta.

**O que fazer:** abrir Authentication → Policies, olhar, e **corrigir o
documento perdedor no mesmo commit**. Trinta segundos.

#### A3 — O `share_id` é credencial portadora e não gira

`perfis_share.share_id` é `uuid not null default gen_random_uuid()`
(`share-em-tabela-propria.sql:46`). Quem tem o uuid abre a estante sem conta —
o próprio `scrub.js` o trata como credencial, e o `_headers` ganhou
`Referrer-Policy` justamente para ele não vazar no `Referer` das capas. O
tratamento está correto.

O que falta é o depois. `share_enabled = false` desliga o link, mas **não
troca o token**; religar reabre o **mesmo** uuid, para quem quer que já o
tivesse. Procurei por um caminho de regeneração em `perfilService.js`, em
`colecaoService.js` e nos 70 arquivos `.sql`: não existe. A única saída de um
link vazado é desligar o recurso para sempre.

**Por que alto:** o modelo de ameaça do link é "ele vaza fácil — um print, um
link colado", e isso está escrito no `correcoes-seguranca.sql`. Um token
portador com revogação permanente mas sem rotação transforma um vazamento
menor na perda definitiva de um recurso de produto.

**O que fazer:** uma função `girar_share()` de dono, `update perfis_share set
share_id = gen_random_uuid() where user_id = auth.uid()`, e um botão
"Gerar link novo" em Configurações. Pequeno, isolado, sem mudar política
nenhuma. O mesmo vale para `colecoes.share_id`.

### Médio

#### M1 — O `connect-src` aceita qualquer projeto Supabase

`app-react/public/_headers` fecha bem: `default-src 'self'`, `base-uri
'self'`, `object-src 'none'`, `frame-ancestors 'none'`, `script-src` por hash
derivado no build (`plugins/csp-por-hash.js`). O comentário diz, sobre o
`connect-src`: "mesmo um script que rode não tem para onde MANDAR o que
roubou".

Tem. O valor é `https://*.supabase.co wss://*.supabase.co`, e o curinga cobre
**qualquer** projeto Supabase — inclusive um que o atacante crie de graça em
dois minutos. `https://roubo-do-estanty.supabase.co` casa com o curinga.

**Honestidade sobre o tamanho disso:** `img-src https:` é largo de propósito
(capa é URL colada pela pessoa), e um `GET` de imagem com dado na query já é
um canal de exfiltração. Então pinar o `connect-src` **encarece**, não fecha.
Ainda assim vale: o canal por imagem é `GET`, curto e sem resposta legível; o
`connect-src` aberto dá `POST` com corpo e leitura de volta.

**O que fazer:** trocar o curinga pelo ref do projeto
(`https://<ref>.supabase.co wss://<ref>.supabase.co`). Custo: o valor passa a
depender do ambiente, e Preview e Production têm projetos diferentes — o
`_headers` precisaria do mesmo tratamento de build que o `script-src` já
recebe.

#### M2 — `erros` aceita escrita de qualquer um, sem teto de taxa

`erros.sql:54` — `for insert with check (true)`, sem cláusula `to`, ou seja
`anon` incluído. É deliberado e a razão é boa: erro na estante pública
acontece com quem não tem login. A leitura é zero (nenhuma política de
`SELECT`), o `scrub.js` limpa antes, e as `check` constraints limitam cada
campo.

O que as constraints limitam é o **tamanho de cada linha**, não a **quantidade
delas**. Um laço contra `/rest/v1/erros` enche a tabela com linhas válidas.
Some-se a isso que o `erros-retencao.sql` está escrito e **nunca foi
executado**, e que a própria tabela de premissas do `PENDENTE.md` registra a
contagem de linhas como "desconhecido — nunca medido".

**Por que médio e não alto:** não vaza nada e não derruba o app. É custo de
armazenamento e uma tabela que ninguém sabe o tamanho.

**O que fazer:** rodar a seção 0 do `erros-retencao.sql` para medir, depois a
seção 1 para agendar a faxina. O teto de taxa de verdade vem junto com a
Cloudflare, na [fase 1](#fase-1--a-borda-que-já-existe-passa-a-contar) — não
vale uma tabela de rate limit no Postgres para isto.

#### M3 — O balde do limite de chamadas é escolhido por quem chama

`functions/_compartilhado/porteiro.ts:37-47`. Para quem tem sessão, a chave é
`u:<sub>` do JWT, e o `verify_jwt` do gateway garante o `sub` — isso está
certo, e o `subDoToken` não verificar assinatura não é problema **porque** o
gateway já verificou. Conferi que as funções de busca rodam sem
`--no-verify-jwt` (`buscar-tmdb/index.ts:37`, `buscar-mangaupdates/index.ts:18`).

Para quem não tem sessão, a chave é o primeiro valor de `x-forwarded-for`. O
comentário diz "o primeiro da lista é o cliente; o resto são os proxies pelo
caminho, e eles são forjáveis" — a segunda metade está certa, a primeira só
vale se a borda **sobrescrever** o cabeçalho. Quando ela concatena, o primeiro
valor é o que o cliente mandou, e aí cada requisição pode inventar um IP e um
balde novo.

**Por que médio:** o próprio arquivo já declara o limite como best-effort por
isolate, e o alvo que importa (cota de API paga) fica atrás de `verify_jwt`.
O caminho anônimo é o que sobra.

**O que fazer:** primeiro **medir** — imprimir o `x-forwarded-for` cru de uma
requisição real e ver se a borda do Supabase sobrescreve. Se concatenar, usar
o **último** valor, não o primeiro. Não mexer antes de medir: trocar para o
último num ambiente que sobrescreve piora.

#### M4 — As tabelas de backup não têm data de morte

`leituras_invalidas_backup` e `obras_capitulo_invalido_backup` estão trancadas
certo, e isso está resolvido. O que não está: elas guardam `user_id` real, a
PARTE 2 do `limpar-leituras-invalidas.sql` é uma **conferência manual** cujo
resultado ninguém registrou, e não há `drop` agendado.

Dado pessoal guardado sem prazo é dado pessoal guardado para sempre, e a
minimização é princípio da LGPD (art. 6º, III), não detalhe de arrumação.

**O que fazer:** rodar a PARTE 2, anotar o resultado no `PENDENTE.md`, e —
batendo — dar `drop` nas duas. Se não bater, aí há um item novo e maior.

### Baixo

| # | O quê | Onde | Leitura |
|---|---|---|---|
| B1 | `style-src 'unsafe-inline'` | `_headers` | Medido em 10/09 com as três origens nomeadas. Estilo não executa código; o caminho é nonce, e nonce pede uma Function na frente de toda página. Fica. |
| B2 | `registrar_visita` aceita qualquer id → contador inflável | `esquema-atual.sql:749` | Já registrado em `correcoes-seguranca.sql` como "enfeite, não dado sensível". Concordo. |
| B3 | `buscas` e `midias` legíveis por todo `authenticated` | `busca-cache.sql`, `midias.sql` | Cache de catálogo compartilhado, sem coluna de pessoa. `using (true)` é o correto aqui. |
| B4 | `unaccent` em `public` | — | Organização. Ver item 9 do `PENDENTE.md`. |
| B5 | `denuncias` só com política de `SELECT` | `denuncias.sql` | Escrita só pelas funções `definer`. É o desenho certo: o denunciante não reescreve a denúncia depois. |

---

## 4. Tabela por tabela

Vinte e cinco tabelas com política declarada no repositório. A coluna "o que
protege" é o que a política realmente entrega, não o que o nome dela promete.

| Tabela | Políticas | O que protege | Nota |
|---|---|---|---|
| `obras` | 10 | Escrita só do dono; leitura abre por amizade, grupo e link público | `notes` fora do `estante_publica` desde `correcoes-seguranca.sql` |
| `perfis` | 11 | Dono escreve; quem convida vê o nome antes do aceite | Exposição necessária para a tela de convites |
| `perfis_share` | 6 | Par `(share_id, share_enabled)` isolado de `perfis` | Ver [A3](#a3--o-share_id-é-credencial-portadora-e-não-gira) |
| `atividades` | 15 | O feed inteiro, incluindo bloqueio | Maior superfície de política do projeto — e a que mais merece a sonda de [A1](#a1--a-sonda-de-rls-está-parada-e-é-o-detector) |
| `mensagens` | 3 | `SELECT`/`INSERT` só; sem `UPDATE`/`DELETE` | Ninguém reescreve o passado. Bom desenho |
| `grupo_mensagens` | 3 | Só membros | Depende de `grupo_membros` estar correta |
| `grupo_membros` | 6 | Só o dono adiciona | Corrigido em `correcoes-seguranca.sql` bloco 1 — era o furo mais sério já achado |
| `grupos` | 4 | Dono administra | — |
| `obras_notas` | 8 | Anotação privada em tabela própria | Separada de `obras` de propósito |
| `colecoes` | 8 | Listas, com `share_id` próprio | Mesma falta de rotação de [A3](#a3--o-share_id-é-credencial-portadora-e-não-gira) |
| `amizades` / `seguidores` / `bloqueios` | 5 / 7 / 2 | Grafo social | `bloqueios` com 2 é o mínimo e está certo |
| `comentarios` / `curtidas` / `curtidas_atividade` | 7 / 4 / 7 | Interação | — |
| `leituras` | 2 | Só o dono lê e escreve | Sem `UPDATE`/`DELETE` |
| `metas` / `conversas_lidas` / `push_inscricoes` | 6 / 4 / 3 | Dono | `push_inscricoes` com 0 linhas em 02/09 |
| `denuncias` | 1 | Só `SELECT` do denunciante | [B5](#baixo) |
| `visitas` | 1 | Dono vê as próprias | [B2](#baixo) |
| `buscas` / `midias` | 1 / 1 | Cache compartilhado | [B3](#baixo) |
| `erros` | 2 | Escrita aberta, leitura zero | [M2](#m2--erros-aceita-escrita-de-qualquer-um-sem-teto-de-taxa) |
| `*_backup` (2) | 0 | RLS sem política = só `service_role` | [M4](#m4--as-tabelas-de-backup-não-têm-data-de-morte) |

Storage: três baldes — `avatars`, `capas`, `posts` — com 28 políticas
concentradas em `storage-completo.sql`. Não auditei arquivo a arquivo; é o
maior bloco que fica de fora desta leitura e está nomeado na
[seção 7](#7-o-que-só-o-painel-responde).

---

## 5. Três documentos que descrevem um sistema que não existe mais

Separo isto dos achados porque não é vulnerabilidade — é a condição que
produz vulnerabilidade sem ninguém decidir nada. O `PENDENTE.md` já
diagnosticou o mecanismo ("um fato medido morava dentro de um item, e um item
não sabe quem depende dele") e criou a seção de Premissas para ele. A seção
funcionou; o alcance dela é que ficou curto.

1. **`EXCLUSAO-DE-CONTA.md` abre com "Hoje não existe. Não há botão, não há
   função, não há SQL."** A função existe: `functions/apagar-conta/index.ts:121`
   chama `admin.auth.admin.deleteUser`, com `plano.ts`, `executar.ts` e testes
   dos dois. E está na lista de publicação do
   `publicar-funcoes.yml:60`.

2. **`PENDENTE.md` item 11 deixa 8 chaves estrangeiras sem índice, com o
   gatilho escrito: "no dia em que a exclusão de conta existir (...) cascata
   sem índice é varredura completa em cada tabela. Aí eles deixam de ser
   otimização e viram requisito."** Esse dia chegou — ver o ponto 1. As oito
   (`curtidas.user_id`, `comentarios.user_id`, `grupo_mensagens.de`,
   `grupos.dono`, e as de `atividades`) continuam sem índice.

3. **Item 7 contra `erroAuth.js`** — [A2](#a2--o-estado-da-senha-vazada-é-contraditório-no-próprio-repositório).

Os três são de setembro. Não é abandono; é que três das oito premissas são
conferíveis sem o banco e **nenhuma delas é conferida por máquina**.

**O que eu faria:** um teste que falha quando o repositório se contradiz.
Para o ponto 1, literalmente: se `functions/apagar-conta/index.ts` existe e o
`EXCLUSAO-DE-CONTA.md` contém "Hoje não existe", falhe. É feio e funciona —
custa uma dezena de linhas e teria pego os três. O `PENDENTE.md` já provou
que a regra escrita não basta.

---

## 6. A arquitetura: o que a Estanty API compra, e o que ela já não precisa comprar

O desenho proposto — Cloudflare na frente, API privada no meio, banco atrás —
é o certo. Mantenho a recomendação, inclusive a de **não escrever sistema de
senha próprio**: hash, salt, reset, refresh, MFA, confirmação de e-mail e
proteção contra credential stuffing são exatamente onde projeto pequeno se
machuca, e o Supabase Auth já os entrega.

O que muda depois de ler o repositório é o **preço** e a **ordem**.

O argumento original era "o usuário nunca mais conversa diretamente com o
banco". Ele vale. Mas três das camadas que a API traria já estão no ar:

- **CSP, anti-clickjacking, `nosniff`, `Permissions-Policy`, `Referrer-Policy`**
  — `_headers`, com `script-src` por hash derivado no build.
- **Recusa de método, identificação do chamador, limite de chamadas,
  comparação em tempo constante, recusa por segredo** — `porteiro.ts` e
  `autorizacao.ts`, com teste sem rede.
- **Validação no banco** — `check` constraints e as funções `definer` como
  única porta de escrita em `denuncias`, `visitas` e `midias`.

O que a API compraria de verdade, e que hoje não existe: **teto de taxa
autoritativo** (o do `porteiro.ts` é por isolate, e o do PostgREST não
existe), **auditoria central**, e a possibilidade de mudar de banco sem tocar
no cliente. Vale — mas é o terceiro item da fila, não o primeiro.

O custo, medido no repositório: **86 chamadas `.from(`, 27 `.rpc(` e 63
arquivos** de `src/` falam com o Supabase. Reescrever isso para `fetch`
contra endpoints próprios é uma refatoração grande num app com 5.217 testes
que hoje passam contra o cliente do Supabase. Não é impossível; é meses.

### Fase 0 — antes de mover qualquer dado

Nada aqui muda arquitetura, e tudo aqui é pré-requisito de mover dado com
segurança:

1. Cadastrar os seis segredos da sonda ([A1](#a1--a-sonda-de-rls-está-parada-e-é-o-detector)).
2. Conferir a senha vazada e corrigir o documento perdedor ([A2](#a2--o-estado-da-senha-vazada-é-contraditório-no-próprio-repositório)).
3. Rotação do `share_id` ([A3](#a3--o-share_id-é-credencial-portadora-e-não-gira)).
4. Medir e agendar a retenção de `erros` ([M2](#m2--erros-aceita-escrita-de-qualquer-um-sem-teto-de-taxa)); fechar as tabelas de backup ([M4](#m4--as-tabelas-de-backup-não-têm-data-de-morte)).
5. Reconferir as oito premissas do `PENDENTE.md` — em especial a contagem, se
   a base foi de 28 para 64.
6. Criar os oito índices de FK (seção 5, ponto 2). Não é segurança; é o que
   evita a exclusão de conta travar o banco quando a base crescer.

### Fase 1 — a borda que já existe passa a contar

Cloudflare já serve o site. Ligar WAF, rate limit e bot protection **no
domínio** dá teto de taxa autoritativo sem uma linha de backend, e resolve
[M2](#m2--erros-aceita-escrita-de-qualquer-um-sem-teto-de-taxa) melhor do que
qualquer coisa no Postgres. Junto: pinar o `connect-src`
([M1](#m1--o-connect-src-aceita-qualquer-projeto-supabase)).

### Fase 2 — a Estanty API nasce pelas bordas, não pelo meio

Não migrar as 86 chamadas de uma vez. Começar pelo que já é servidor: a
`functions/previa.js` da Cloudflare e as 6 Edge Functions. Depois, mover para
a API **uma superfície inteira por vez**, começando pela de maior risco e
menor volume — denúncia, bloqueio, exclusão de conta —, deixando estante e
feed (que são a maior parte das 86) por último. O cliente passa a ter dois
caminhos por um tempo, e isso é aceitável porque cada superfície migrada sai
inteira.

### Fase 3 — só então o banco

E só depois de a Fase 2 ter coberto o suficiente para que trocar o banco seja
mudar uma string de conexão no servidor, em vez de reescrever o cliente. Auth
fica no Supabase até o fim, e talvez para sempre.

**Se a base dobrou mesmo**, a Fase 0 e a Fase 1 são a resposta certa para os
próximos meses. As fases 2 e 3 são o desenho para quando o gargalo aparecer —
e o gargalo, quando aparecer, vai dizer por onde começar melhor do que eu
consigo adivinhar agora.

---

## 7. O que só o painel responde

Não está no repositório e não foi verificado. Sem isto, o plano tem buracos
nomeados — que é melhor do que ter buracos:

1. **A proteção contra senha vazada está ligada?** ([A2](#a2--o-estado-da-senha-vazada-é-contraditório-no-próprio-repositório))
2. **O `fechar-anon.sql` rodou na produção atual?** A contagem de 5 no Advisor
   diz que sim. O relatório no fim do arquivo confirma em um comando.
3. **Quantas linhas tem `erros`, e de quantos erros distintos?** Seção 0 do
   `erros-retencao.sql`.
4. **A PARTE 2 do `limpar-leituras-invalidas.sql` bateu?**
5. **Quantos perfis e obras existem hoje?** Os 64 contra os 28 de 02/09.
6. **As 28 políticas de Storage** — o maior bloco fora desta leitura.
7. **A borda do Supabase sobrescreve ou concatena o `x-forwarded-for`?**
   ([M3](#m3--o-balde-do-limite-de-chamadas-é-escolhido-por-quem-chama))
8. **O `pg_cron` continua ativo?** Premissa de 03/09, apoio dos itens 3 e 4.

Com as respostas de 1, 2, 4 e 7, três dos achados desta lista ou sobem de
classificação ou saem dela. Prefiro que saiam.
