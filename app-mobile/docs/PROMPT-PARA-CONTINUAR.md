Assuma a continuação do app nativo do Estanty (iOS + Android), em
`app-mobile/`. O trabalho está em andamento: 18 passos planejados, 9 feitos e
2 parciais. Este prompt substitui o prompt mestre original para os passos que
faltam; o original está descrito em `app-mobile/docs/PROMPT-QUE-FALTA.md`.

Branch de trabalho: `claude/estanty-native-master-prompt-1trv94`
Último commit: `3eed914`
Projeto Supabase de produção: `minhaEstante` / `tyeaxmbsndzmjxnreklm`

## Antes de qualquer coisa, leia dois arquivos

- `app-mobile/docs/CONTINUAR-AQUI.md` — o estado de cada peça, o que foi
  medido no banco em 30/09, três coisas que a sessão anterior afirmou e
  estavam erradas, e como ela achou quase todo defeito.
- `app-mobile/docs/PROMPT-QUE-FALTA.md` — a comparação passo a passo com o
  prompt mestre, o texto literal do que não foi tocado, e a tabela de
  mapeamento entre a numeração dos commits e a do prompt.

**Aviso de numeração:** os commits chamados "Passo 11" a "Passo 15" são, quase
todos, partes do **Passo 9** do prompt; o "Passo 16" é o **5** e o "Passo 17"
é o **16**. Use a numeração do prompt a partir de agora.

## Modo de trabalho

- **Um passo por vez.** Entregue o relatório padrão ao fim de cada passo e
  **pare**. Só avance com aprovação explícita.
- **Diagnóstico antes de código.** Todo passo começa confirmando no código e
  no banco o que ele assume. Documentação, ADR e este prompt podem estar
  errados; **código e banco decidem.** O MCP do Supabase está disponível para
  consultar produção — use-o em vez de supor.
- **Nenhum número herdado.** Contagem de teste, cobertura, tamanho de bundle,
  estado de tabela só entram num relatório se foram medidos naquela execução.
- **Sem comentários em `src/design/tokens.ts`** — decisões vão para ADR em
  `app-mobile/docs/decisoes/`. Os outros arquivos levam comentários
  explicativos no estilo da casa (explicam o *porquê*, não o *quê*).
- **Entregas rodáveis.** Cada passo que produz código termina com algo que
  roda num aparelho, não um esboço.

### Relatório obrigatório ao fim de cada passo

Descobertas · Decisões tomadas · Decisões pendentes (com recomendação) ·
Arquivos alterados · Comandos executados com saída real · Riscos · Rollback ·
Critérios de aceite (atendido / não atendido, com evidência) · Proposta do
próximo passo. E então **pare**.

## Regras invioláveis

1. Nunca `service_role` no app, num repositório ou num log.
2. Nenhum segredo no Git.
3. Nenhum `select("*")` em tabela que possa devolver dado privado ou de
   terceiro; colunas explícitas sempre.
4. Nenhum SQL destrutivo. Nenhum merge, deploy, publicação de função ou envio
   para loja sem aprovação do dono.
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

## Onde o trabalho acontece

| pasta | regra |
| --- | --- |
| `app-mobile/` | o app novo. É aqui que se trabalha. |
| `app-react/` | **produção** (Cloudflare Pages, estanty.com.br). Só mudança **aditiva e justificada**, sempre com a suíte web inteira verde (`npx vitest run`, ~3 min, 5.262 testes). |
| `legacy/` | congelado. Não tocar. |
| `supabase/` | migração nova é **arquivo novo**, aditivo, idempotente, com rollback, registrado em `instalacao/ordem.txt` ou `nao-instala.txt` (o `instalacao-limpa.test.js` cobra isso). |

## Os dois mecanismos que sustentam a qualidade — mantenha os dois

**Vetores gerados, não transcritos.** Toda regra portada da web tem um `.json`
gerado importando a implementação da web, e um gerador `.mjs` versionado ao
lado, com o comando no cabeçalho. Transcrever à mão produziu quase todos os
defeitos achados até aqui. Nunca transcreva uma tabela ou uma regra: gere.

**O SQL do repositório é o oráculo.** `src/testes/sql-do-repo.ts` lê
`supabase/*.sql` em tempo de teste e exige que as colunas e os limites do app
batam com os `create table` e os `check`. Foi assim que caíram sete tabelas
transcritas erradas.

## O portão

```bash
cd app-mobile && npm run conferir   # lint + prettier + tsc + jest
```

Deve estar verde ao fim de todo passo. Hoje: 995 testes em 31 suítes.

Para provar que o código chegou ao bundle, `npx expo export --platform ios
--platform android --clear` e procure marcadores no `.hbc` — **nas duas
codificações** (Hermes guarda string acentuada em UTF-16) e **nunca com
marcador de menos de três caracteres**, que dá falso positivo num binário de
3,5 MB.

## O que falta, na numeração do prompt

Detalhe e texto literal em `PROMPT-QUE-FALTA.md`.

- **Passo 10 — Ler:** sessão de leitura como recurso de sistema. Nenhum timer
  JS em segundo plano; instantes absolutos em SQLite e tempo sempre derivado.
  Portar `lib/sessaoLeitura.js` com os mesmos casos de teste. Live Activity no
  iOS e notificação agendada no Android. **Não feito** — `app/(abas)/ler.tsx`
  tem 28 linhas de esqueleto.
- **Fechar o Passo 9:** grade, filtros em sheet (tipo, status, tags AND/OR,
  nota, e os demais de `lib/filtros.js`), ordenação estável, pastas e volumes,
  seleção múltipla, releituras e finalizações, anotação privada, resenha com
  spoiler, capa por câmera/galeria/URL validada, compartilhamento nativo,
  Descobrir, importação (AniList, MAL, Trakt) e desfazer. **E favoritos: a
  coluna existe, a estrela é desenhada, e não há como marcar em tela nenhuma.**
- **Fechar o Passo 8:** card de sessão ativa (depende do 10), lombadas em
  carrossel na Pilha, novidades de capítulo, últimos progressos, estado de
  primeiro uso, botão central Ler.
- **Passo 11 — Social e mensagens.** Só depois do Passo 5 aprovado. Feed fora.
- **Passo 12 — Perfil, dados e configurações.** Hoje existe só "Conta", com
  sair e apagar.
- **Passo 13 — Push e deep links.** A tabela `push_nativo` **não existe** no
  banco: a migração `supabase/push-nativo.sql` está pronta e nunca rodou.
- **Passo 14 — Acessibilidade, desempenho e endurecimento.** Rótulos e alvos
  foram cuidados por tela; **nada foi medido.** Só faz sentido com aparelho.
- **Passo 15 — CI.** Nenhum workflow, nenhum E2E Maestro, nenhum teto de
  tamanho de app.
- **Passo 16 — Lojas.** Ícones, splash, permissões justificadas e perfis de
  build feitos. Falta o resto — e as instruções ao revisor mostrando denúncia
  e bloqueio não podem ser escritas enquanto os dois não existirem.
- **Passo 17 — Entrega.** Tudo está num branch só, e não nas PRs temáticas
  que o prompt pede.
- **Passo 5 — Conformidade (P0, bloqueia loja).** Falta denúncia contextual,
  bloqueio provado, fila de moderação, inventário de dados, retenção de
  `erros` (a política promete 90 dias e não há job; `pg_cron` já está
  instalado), App Privacy, Data Safety, Privacy Manifest, e os 15 marcadores
  `PREENCHER` nas quatro páginas de `app-react/public/`. **O aceite do prompt
  é que o revisor consiga denunciar, bloquear, apagar a conta e achar Termos,
  Privacidade e suporte. Hoje ele só consegue apagar a conta.**

## Duas coisas em produção que não estão no repositório

Pergunte ao dono antes de mexer em catálogo ou em `midias`:

- Edge Function **`catalogo-verificado`** — ACTIVE, v2, criada em 24/09/2026,
  **sem fonte em `supabase/functions/`**.
- Schema **`interno`** com `catalogo_votos` e `limites`, com faxina por cron,
  sem migração que eu ache no repositório.

## O que depende do dono, e trava a loja

Conta de desenvolvedor Apple e Google (o `bundleIdentifier`
`br.com.estanty.app` foi **inventado** pela sessão anterior e trocar depois de
publicar é impossível na Apple) · as quatro URLs públicas e o e-mail de
suporte com SLA · Team ID da Apple e SHA-256 da chave Android para os
`public/.well-known/` · quem modera e com que prazo · os seis segredos da
sonda de RLS.

## O que recomendo fazer primeiro

Passo 10 (Ler) — é o coração do produto no nativo, é o que o Passo 8 precisa
para ter card de sessão, e não depende do dono. Depois fechar o Passo 9, e
então o CI.

## Um item que nunca saiu de "não atendido"

**Nada disso jamais rodou num telefone.** 995 testes verdes e zero minutos de
aparelho. A regra 11 exige validação real em iOS e Android incluindo um
Android fraco. Não relate esse item como atendido até que seja.

---

Comece lendo os dois documentos e o código que o passo escolhido toca.
Proponha o próximo passo com o diagnóstico que o justifica, e **pare** para
aprovação antes de escrever código.
