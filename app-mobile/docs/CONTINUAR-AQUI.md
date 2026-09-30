# Continuar aqui — o estado do app-mobile em 30/09/2026

Este arquivo existe para outra sessão assumir o trabalho sem reler o
histórico. Ele diz o que está de pé, o que está medido, o que eu errei e
consertei, e o que falta — nessa ordem, porque é a ordem em que essas coisas
custam caro.

Companheiro: **`PROMPT-QUE-FALTA.md`**, que compara o prompt mestre original
(recuperado verbatim do transcript) com o que existe, e traz o texto literal
dos passos não tocados. Leia os dois.

Branch: `claude/estanty-native-master-prompt-1trv94`
Último commit ao escrever isto: `793d7cb`
Projeto Supabase de produção: `minhaEstante` / `tyeaxmbsndzmjxnreklm`

---

## 1. O modo de trabalho (não é opcional)

O prompt mestre do dono estabelece regras que valeram em todos os passos e
continuam valendo:

- **Um passo por vez.** Entregar o relatório padrão e **parar**. Só avançar
  com aprovação explícita ("Pode continuar").
- **Diagnóstico antes de código.** Todo passo começa confirmando no código e
  no banco o que ele assume. Documentação e prompt podem estar errados;
  **código e banco decidem.**
- **Nenhum número herdado.** Contagem de teste, cobertura, tabela, tamanho de
  bundle só entram num relatório se foram medidos naquela execução.
- **Sem comentários em `src/design/tokens.ts`** (decisões vão para ADR). Os
  outros arquivos do app-mobile levam comentários explicativos no estilo da
  casa — o prompt pedia nenhum, e essa divergência é consciente e antiga.
- **Entregas rodáveis.** Cada passo que produz código termina com algo que
  roda num aparelho (development build), não um esboço.

**Relatório padrão por passo:** Descobertas · Decisões tomadas · Decisões
pendentes (com recomendação) · Arquivos alterados · Comandos executados com
saída real · Riscos · Rollback · Critérios de aceite (atendido/não atendido,
com evidência) · Proposta do próximo passo. E então **parar**.

### As 12 regras invioláveis

1. Nunca `service_role` no app, num repositório ou num log.
2. Nenhum segredo no Git.
3. Nenhum `select("*")` em tabela que possa devolver dado privado ou de
   terceiro; colunas explícitas sempre.
4. Nenhum SQL destrutivo. Nenhum merge, deploy, publicação de função ou envio
   para loja sem aprovação.
5. Erro nunca silenciado. "Salvo offline" só aparece se a gravação local foi
   confirmada.
6. Autorização nunca só no cliente. RLS e Edge Functions decidem.
7. Token, mensagem privada, anotação e e-mail nunca em log, crash report ou
   analytics.
8. Feed, Kanban e UI em inglês estão fora de escopo.
9. Sem WebView, Capacitor, iframe ou PWA embrulhado.
10. Dependência nova só com justificativa de peso, manutenção, licença e
    permissões.
11. Validação real em iOS **e** Android, incluindo um Android fraco.
12. Privacidade, retenção, exclusão e custo são decisões do dono.

### Onde o trabalho acontece

| pasta | regra |
| --- | --- |
| `app-mobile/` | o app novo. É aqui que se trabalha. |
| `app-react/` | **produção** (Cloudflare Pages, estanty.com.br). Só mudança **aditiva e justificada**, sempre com a suíte web inteira verde. |
| `legacy/` | congelado. Não tocar. |
| `supabase/` | migração nova é **arquivo novo**, aditivo, idempotente, com rollback, registrado em `instalacao/ordem.txt` ou `nao-instala.txt` (o `instalacao-limpa.test.js` cobra isso). |

---

## 2. O que está de pé

12 telas, 61 arquivos de fonte em `src/`, 31 suítes, **995 testes**, 21 ADRs,
9 vetores gerados com 9 geradores versionados. `npm run conferir` (lint +
prettier + tsc + jest) verde. `expo export` gera os dois bundles: iOS
~3,47 MiB, Android ~3,75 MiB.

O app funciona de ponta a ponta para uma pessoa: **entrar / criar conta →
adicionar obra (com busca no catálogo) → acompanhar capítulo → ver a Pilha
com meta e sequência → detalhe da obra → sair / apagar conta.**

### As peças, e onde elas moram

- **Design system** — `src/design/tokens.ts` (sem comentários, por decisão) e
  `tema.tsx`. Contraste WCAG medido par por par em `src/testes/contraste.test.ts`.
- **Fila offline** — `src/nucleo/fila-regras.ts` (regras puras) +
  `src/sync/fila.ts` (SQLite). Por conta, UUID de cliente, at-least-once,
  duplicata-como-sucesso, consolidação, 7 tentativas, espera de 30 s a 30 min,
  quarentena nunca descartada, um processador por vez via trava no SQLite.
- **Estante local** — `src/recursos/estante/repositorio.ts`. Gravar e
  enfileirar são **uma transação**.
- **História de leitura** — `src/recursos/leituras/`. A meta da semana, a
  sequência e o gráfico são **derivados** dessas linhas, não um contador
  (ADR 0010).
- **Catálogo** — `src/nucleo/catalogo/` só interpreta resposta;
  `src/recursos/catalogo/` só chama. TMDB e MangaDex por Edge Function
  (chave no servidor); AniList e Open Library direto.
- **Auth** — `src/nucleo/auth/` (regras puras) + `src/recursos/auth/`
  (serviço). `app/_layout.tsx` usa `Stack.Protected`: sem sessão a rota de
  dentro **não existe** (ADR 0018).
- **Segurança** — `src/seguranca/logger.ts` (redator), `cofre.ts`
  (SecureStore em pedaços), `instalacao.ts` (limpa sessão herdada do
  Keychain numa instalação nova).

### Os dois mecanismos anti-erro que sustentam tudo

**Vetores gerados, não transcritos (ADR 0007).** Toda regra portada da web
tem um `.json` gerado importando a implementação da web, e um gerador `.mjs`
versionado ao lado. Transcrever à mão foi o que produziu quase todos os
defeitos que achei. Regenerar:

```bash
cd app-react
npx esbuild src/lib/<arquivo>.js --bundle --format=esm --platform=node \
  --outdir=/tmp/claude-0/web
node ../app-mobile/src/nucleo/vetores/gerar-<nome>.mjs
```

O cabeçalho de cada gerador tem o comando exato.

**O SQL do repositório é o oráculo (ADR 0009 e 0013).**
`src/testes/sql-do-repo.ts` lê `supabase/*.sql` em tempo de teste e exige que
`COLUNAS_DO_BANCO` e os limites do app batam com os `create table` e os
`check`. Foi assim que caíram sete tabelas transcritas erradas.

---

## 3. Medido em 30/09/2026 (não presumido)

Consultei o projeto de produção pelo MCP do Supabase. Isto substitui várias
afirmações minhas dos relatórios anteriores:

| fato | valor |
| --- | --- |
| `denuncias.denunciante_id` aceita nulo | **YES** (era `NO` — o P0 caiu) |
| `denuncias.alvo_dono_id` aceita nulo | YES |
| Edge Function `apagar-conta` | **ACTIVE, v1, publicada em 06/09/2026** |
| `metas` tem `lidos`, não tem `feitos` | confirma a correção do Passo 8 |
| checks `not valid` pendentes em `public` | **nenhum** — as 7 que o app confere estão validadas |
| tabela `push_nativo` | **NÃO existe** — a minha migração do Passo 5 nunca rodou |
| `pg_cron` | instalado, com 3 jobs — **nenhum** é a retenção de `erros` |

### Três coisas que eu afirmei e estavam erradas

1. **"`apagar-conta` pode não estar publicada"** — está, desde 06/09. Os ADRs
   0019 e 0021 dizem que falta publicar; **isso não é mais verdade.**
2. **"As restrições estão todas `not valid`"** (ADR 0013) — estão validadas.
   Corrigido no próprio ADR em 30/09.
3. **Método:** três vezes nesta sessão eu tirei conclusão de *presença de
   string* em vez de *valor*: `api_key` e `sb-` no bundle (os dois eram falso
   positivo), e `NSAllowsArbitraryLoads` no Info.plist (ATS está **ligado**,
   valor `<false/>`). Marcador de menos de 3 caracteres num binário de 3,5 MB
   não prova nada; em UTF-16 acham-se até emojis que o app nunca viu.

### Duas coisas em produção que não estão no repositório

- **Edge Function `catalogo-verificado`** — ACTIVE, v2, criada em 24/09/2026.
  **Não existe em `supabase/functions/`.** Função publicada sem fonte no git.
- **Schema `interno`** com `catalogo_votos` e `limites`, com faxina por cron.
  Não achei migração para eles no repositório.

Também: `supabase/functions/buscar-trakt` existe no repo e **não** está
publicada.

**Recomendação:** perguntar ao dono de onde vem esse trabalho antes de mexer
em catálogo ou em `midias`. Pode haver outra frente em paralelo.

---

## 4. O que falta — e o gargalo mudou

O gargalo **não é mais código nem servidor**. É aparelho.

### Bloqueios que só o dono resolve

1. **Conta de desenvolvedor Apple e Google.** Sem isso não há `eas build`.
   Ela também confirma ou troca o `bundleIdentifier` `br.com.estanty.app`,
   que **eu inventei**: trocar depois de publicar é impossível na Apple e
   cria um app novo na Play.
2. **As quatro URLs públicas** (privacidade, termos, suporte, exclusão) e o
   **e-mail de suporte com SLA**. As páginas existem em `app-react/public/`
   com **15 marcadores `PREENCHER`**.
3. **Team ID da Apple** e **impressão SHA-256 da chave de assinatura do
   Android**, para os arquivos `public/.well-known/` (hoje com placeholders).
   Sem eles não há link universal — é por isso que a recuperação de senha
   manda para o site em vez de voltar ao app.
4. **Retenção de `erros`**: a política de privacidade promete 90 dias e não há
   job. `pg_cron` já está instalado; falta rodar `supabase/erros-retencao.sql`
   e agendar.
5. **Seis segredos da sonda de RLS**, para rodar `supabase/sondar-rls.mjs`.
6. **Quem modera, e com que SLA.**
7. **`push_nativo`** nunca foi criada. Decidir se entra (a migração está
   pronta em `supabase/push-nativo.sql`, registrada como passo 10 da
   `ordem.txt`).

### O que dá para fazer sem o dono

- **Importação** — trazer a estante da web para o app. Hoje quem instala
  começa com a estante vazia até a primeira sincronização, e não há caminho
  para trazer as obras existentes.
- **A tela "Ler"** (`app/(abas)/ler.tsx`) — esqueleto desde o Passo 4. É a
  sessão de leitura com timer.
- **A tela "Descobrir"** (`app/(abas)/descobrir.tsx`) — idem.
- **Vínculo com `midias`** (`obra.midia_id` via `vincular_midia()`). Hoje a
  obra tem capa e não tem ficha. **Ver o aviso da seção 3 antes.**
- **Cache compartilhado de busca** (`busca_em_cache` / `registrar_busca`, já
  em produção). Ler dele é de graça; escrever depende do vínculo acima. A
  assimetria "ler sem contribuir" é decisão do dono (ADR 0017).
- **Editar nome e tags** na tela de detalhe — `mudarCampos` aceita os dois e
  nenhuma tela chama.
- **Exportar no app** — hoje o passo de backup da exclusão manda para o site.

### Riscos abertos que valem repetir

- **Nada disso jamais rodou num telefone.** 995 testes verdes e zero minutos
  de aparelho. Capa, teclado, autofill, gerenciador de senhas, alvo de toque
  e desempenho em Android fraco só se julgam no dedo.
- **A remoção de permissões foi verificada na diretiva, não no APK.** As três
  indesejadas saem com `tools:node="remove"`; confirmar pede `eas build` e
  `aapt dump permissions`.
- **Antes da primeira recarga, os números da Pilha são só deste aparelho.**
  Quem usa a web há meses e abre o app sem rede vê a sequência começar do
  zero.
- **Trocar de conta no mesmo aparelho acumula dados locais.** Cada conta tem
  as suas linhas e nenhuma vê a outra, mas nada apaga a antiga.

---

## 5. Comandos que você vai usar

```bash
cd app-mobile
npm run conferir        # lint + prettier + tsc + jest  (o portão)
npm test                # só jest
npx tsc --noEmit

# provar que o código chegou ao bundle (Hermes guarda acentuado em UTF-16:
# confira as DUAS codificações, e nunca com marcador de menos de 3 caracteres)
rm -rf dist && EXPO_PUBLIC_SUPABASE_URL=https://e.supabase.co \
  EXPO_PUBLIC_SUPABASE_ANON_KEY=k \
  npx expo export --platform ios --platform android --clear

# ler os manifestos nativos de verdade (gere, leia, APAGUE — os dois estão
# no .gitignore e o fluxo não usa prebuild; ver ADR 0005 e 0020)
npx expo prebuild --platform android --no-install --clean
```

A suíte web inteira (`cd app-react && npx vitest run`) leva ~3 min e tem
5.262 testes. Rode sempre que tocar em `app-react/`.

---

## 6. Como eu achei quase todo defeito

Vale mais que a lista de features:

1. **Mutação.** Depois de escrever um teste, quebre o código de propósito e
   confira que ele reprova. Foi assim que descobri um teste meu que afirmava
   `.toBe(3)` num caso que devia dar `0` — eu tinha travado o defeito com um
   nome que prometia o contrário.
2. **Recortar por estrutura, e não por distância.** Três testes meus
   passaram por engano porque a janela de busca cruzava o fim de um bloco.
   Acontece com `_headers`, com `Stack.Protected` e com qualquer `slice`
   entre dois `indexOf`.
3. **Ler o valor, não a presença da chave.** Ver a seção 3.
4. **Perguntar ao oráculo, não à memória.** SQL para colunas e limites,
   vetor gerado para regra portada, catálogo do Postgres para estado do
   banco.
