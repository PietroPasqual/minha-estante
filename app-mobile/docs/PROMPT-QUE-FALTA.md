# O que falta do prompt mestre

Companheiro do `CONTINUAR-AQUI.md`. Este arquivo compara o **prompt mestre
original**, recuperado verbatim do transcript da sessão, com o que existe no
repositório hoje — e traz o texto literal do que não foi feito, para a
próxima sessão não trabalhar da minha paráfrase.

Levantado em 30/09/2026, conferindo no código (não de memória).

---

## Antes de tudo: a minha numeração divergiu da do prompt

Isto vai confundir quem ler os commits. O prompt tem 18 passos (0 a 17). Eu
numerei os meus commits por ordem de execução, inverti a ordem em dois
pontos, e reusei números que o prompt dá a outras coisas.

| commit meu | o que ele fez | passo do prompt |
| --- | --- | --- |
| Passo 0 a 5 | auditoria, decisões, design, fundação, contrato, conformidade | 0 a 5 |
| "Passo 6" (`c2ab34f`) | sessão no keystore | parte do 3 e do 6 |
| Passo 7 | fila offline | 7 |
| Passo 9 (`3fdf37b`, `48d85a1`) | Estante — **entregue antes do 8** | 9, parcial |
| Passo 8 (`be90408`) | Pilha | 8, parcial |
| "Passo 11" (`9b7be10`) | detalhe da obra | 9 |
| "Passo 12" (`1b17daf`) | adicionar obra | 9 |
| "Passo 13" (`4aa2e18`) | catálogo TMDB + Open Library | 9 |
| "Passo 14" (`d505722`) | catálogo MangaDex + AniList | 9 |
| "Passo 15" (`47a5b0e`) | cache de busca | 9 |
| "Passo 6" (`54c8e43`) | autenticação e entrada | 6 |
| "Passo 16" (`0c32cd8`) | apagar conta no app | 5 |
| "Passo 17" (`c0e969e`) | permissões, ícones, `eas.json` | 16, parcial |

**Recomendação:** a partir daqui, usar a numeração do prompt. Os passos
**10, 11, 12, 13, 14, 17** do prompt não foram tocados, e os números 11 a 17
dos meus commits **não** correspondem a eles.

---

## O estado real, passo por passo

| passo do prompt | estado | o que falta |
| --- | --- | --- |
| 0 — auditoria | **feito** | — |
| 1 — escopo e decisões | **parcial** | 4 das 8 decisões respondidas; a matriz de funcionalidades não foi entregue |
| 2 — design system | **parcial** | tokens, componentes e contraste feitos; **12 fluxos a especificar** e o protótipo das telas-chave não |
| 3 — fundação | **feito** | — |
| 4 — contrato do backend | **feito** | — |
| 5 — confiança e conformidade | **parcial** | ver seção própria abaixo |
| 6 — autenticação | **feito** | @nick no cadastro ficou de fora (decisão registrada no ADR 0018) |
| 7 — offline e sync | **feito** (01/10, ADR 0023) | desce `obras`, `leituras` e a meta; as outras tabelas entram com as telas que as usam |
| 8 — shell e Pilha | **feito** (01/10, ADR 0025) | novidades de capítulo ficaram com o catálogo (Passo 9) |
| 9 — Estante, detalhe, catálogo | **feito o que não depende do dono** (9a a 9j em 01/10, ADR 0027 a 0036) | ver seção própria abaixo |
| 10 — Ler | **feito no MVP** (01/10, ADR 0024) | Live Activity e contagem viva adiadas; Firebase pendente do dono; aceite só no aparelho |
| **11 — Social e mensagens** | **não feito** | — |
| **12 — Perfil e configurações** | **parcial** (12a e 12b em 02/10, ADR 0037 e 0038) | as Estatísticas e as conquistas; faltam nível, título, insígnias, perfil, privacidade, aparência, dados e backup |
| **13 — Push e deep links** | **não feito** | `push_nativo` nem existe no banco |
| **14 — Acessibilidade e desempenho** | **não feito** | rótulos e alvos foram cuidados por tela; **nada foi medido** |
| 15 — testes e CI | **parcial** (01/10, ADR 0026) | CI do app com teto de tamanho e deriva dos vetores; **falta build nativo e E2E Maestro** (conta EAS do dono) |
| 16 — lojas | **parcial** | ícones, splash, permissões e `eas.json` feitos; o resto não |
| **17 — entrega e lançamento** | **não feito** | — |

---

## O que falta do Passo 5 (P0, bloqueia lançamento)

Do que o prompt pede, medido em 30/09:

**Feito** — `apagar-conta` publicada (ACTIVE desde 06/09) e `denunciante_id`
anulável em produção; o fluxo no app com relatório, oferta de exportação,
reautenticação, descarte da fila e do cache da conta, chamada da função e
saída; retorno claro em falha parcial; página web pública de exclusão.

**Divergência registrada:** o prompt pede "digitar o @nick". O app pede o
**e-mail**, porque conta criada pelo app não tem @nick. A regra de comparação
é a mesma da web (ADR 0019).

**Falta:**
- **Idempotência testada** contra a função de verdade. Só testei com dublê.
- **Bloqueio simétrico provado em produção**, e o efeito documentado sobre
  amizade, grupo, chat, perfil, Trilha, ranking e estante pública.
- **Denúncia contextual** em perfil, obra, mensagem e grupo — nada disso
  existe no app.
- **Fila de moderação operável**, responsável e prazo publicados.
- **Inventário de dados** (o que, por quê, onde, por quanto tempo, como
  apaga), incluindo `erros` — cuja retenção de 90 dias é promessa da política
  e **não tem job no `pg_cron`**, que já está instalado.
- **App Privacy, Data Safety e Privacy Manifest.**
- **Contato público de suporte** que não seja e-mail pessoal.
- Os **15 marcadores `PREENCHER`** nas quatro páginas de `app-react/public/`.
- Decisão sobre o **cartão de apoio** nas builds de loja.

**Aceite que o prompt define:** "revisor consegue, sem ajuda, denunciar,
bloquear, apagar a conta e achar Termos, Privacidade e suporte." Hoje ele
consegue apagar a conta. **Não consegue denunciar nem bloquear.**

---

## O que falta do Passo 8 (Pilha)

O prompt pede mais do que eu entreguei, e o meu relatório disse "feito".

**Feito:** masthead editorial; meta semanal; sequência; estado offline (a
faixa de pendências); "em cima da mesa" com as três obras em andamento e
`+1` direto.

**Fechado em 01/10 (ADR 0025):** card da sessão ativa com o tempo derivado,
lombadas em carrossel, últimos progressos e primeiro uso. O **botão central
Ler já existia** — esta seção dizia que "o `ler` é uma aba comum", e estava
errada: a `BarraDeAbas` o desenha na coluna 3, como o ADR 0004 pede.

**Novidades de capítulo:** avaliadas e deixadas para o catálogo. O
`lib/novidades.js` só compara números; quem descobre o capítulo novo é a
conferida da web, que o app não tem.

**Aceite do prompt:** "abrir o app e voltar a ler leva no máximo dois
toques." Atendido em teste: a Pilha é a primeira tela, e o card da sessão é
um toque até o Ler.

---

## O que falta do Passo 9 (Estante, detalhe, catálogo)

Também marcado "feito" no meu relatório, e também parcial.

**Feito:** os seis tipos com a unidade certa; os cinco status (o Dropado
chegou em 30/09, ADR 0022); nota em meia estrela (escala 1–10, corrigida);
detalhe em tela cheia com ações frequentes em cima e destrutivas no fim;
catálogo por TMDB, MangaDex, AniList e Open Library com cache. E, no **9a
(01/10, ADR 0027)**: lista, grade e lombadas numa lista virtualizada;
folha de filtros com tipo, tags E/OU, nota mínima, ordenação e arquivadas
(a regra de `lib/filtros.js` portada e conferida por vetor); busca por
nome, `#tag` e pasta; ordenação estável; favoritar pelo card, pela grade e
pelo detalhe; arquivar e desarquivar pelo detalhe. E, no **9b (01/10, ADR
0028)**: releituras e finalizações — as regras de fim de `lib/releitura.js`
(teto do total, travas, fim automático com data, Reler) portadas e
aplicadas no repositório, com desfazer; "Quantas vezes você já leu"; editar
nome e tags. E, no **9c (01/10, ADR 0029)**: a anotação privada
(`obras_notas`, com "mostrar no perfil") e a resenha com spoiler. E, no
**9d (01/10, ADR 0030)**: pastas na lista e na grade (abrir, criar pelo
detalhe), o selo de volume e temporada, e a seleção múltipla (status,
favoritar, arquivar em lote, pelas regras de fim, numa transação). Do
9e ao 9i, ver os itens abaixo e os ADR 0031 a 0035. E, no **9j (01/10, ADR
0036)**: a estante pública pela folha do sistema — ligar, desligar,
compartilhar e gerar um link novo.

**Falta:**
- **Capa por câmera ou galeria** (dependência nova, decisão do dono). A
  capa por endereço https, o mapa de volumes e temporadas, o link e o
  resto da obra entraram no 9h (ADR 0034).
- **Publicar a pasta** (privada, por link ou no perfil) e **uma página
  pública de obra**. A estante pública pela folha do sistema entrou no 9j
  (ADR 0036); a pasta por link anuncia no feed na web (regra 8) e "no
  perfil" é social (Passo 11); página de obra pede função nova no banco.
- **A semente sozinha abrir o "Para você"** (decisão do dono, ADR 0033).
  O bloco entrou no 9g; Em alta, Populares, a ficha e o vínculo, no 9e.
- **O aviso do sistema de capítulo novo** (Passo 13, decisão do dono). A
  conferida e o selo entraram no 9f (ADR 0032).
- **O MyAnimeList e o Trakt na importação.** O AniList, com prévia, entrou
  no 9i (ADR 0035); o MAL pede duas dependências novas (decisão do dono), e
  o Trakt nem a web oferece (sem chave).
- **Desfazer** em ações seguras.

---

## O texto literal do que não foi tocado

Copiado do prompt mestre, sem alteração. São os passos 10, 11, 12, 13, 14 e
17, mais o que resta de 15 e 16.

### Passo 10 — Ler: sessão de leitura como recurso de sistema

**Objetivo:** fazer no nativo o que a "janelinha" PiP tentava fazer na web.

**Funcionalidades:** escolher obra; limite de leitura e intervalo (predefinidos e personalizado); pausar, retomar, +5 min, encerrar antes; registrar progresso ao encerrar; restauração após kill; regra de 24 h (pergunta) e 7 dias (descarta); teto de 12 h; som e haptics configuráveis; manter tela acesa só no modo escolhido.

**Tempo:** nenhum timer JS em segundo plano. Instantes absolutos persistidos em SQLite; o tempo é sempre derivado. Portar `lib/sessaoLeitura.js` com os mesmos casos de teste.

**iOS:** Live Activity (tela bloqueada e Dynamic Island) com obra, capítulo e **horário de término**, via extensão nativa e config plugin. Se ficar para depois do MVP, notificação local agendada para o fim.

**Android:** notificação local agendada para o fim e notificação persistente com contagem quando possível. Não declarar tipo de foreground service que não se aplique; pedir permissão de notificação no primeiro uso do timer, não na abertura.

**Aceite:** timer correto após bloquear a tela 30 min, após kill e após reiniciar o aparelho.

### Passo 11 — Social e mensagens (só depois do Passo 5 aprovado)

**Funcionalidades:** busca por @nick; solicitações e amizades; seguir; sugestões de perfil; perfil e estante de amigo conforme visibilidade; conversas 1:1 e grupos (só com amigos, como a web); realtime; histórico paginado; não lidas; Trilha; ranking; recomendações; denúncia; bloqueio.

**Requisitos:** envio com ID idempotente e estados pendente/falhou/reenviar; sem duplicar em reconexão; bloqueado não envia nem vê; nada de presença ou dado além da política; ações de moderação auditáveis. Feed continua fora.

### Passo 12 — Perfil, dados e configurações

**Telas nativas:** Conta · Aparência · Privacidade · Notificações · Compartilhamento público · Dados e backup · Importação · Sincronização (diagnóstico) · Bloqueados · Sobre (versão, Termos, Privacidade, suporte) · Zona de perigo.

**Conteúdo:** avatar com recorte, bio, título por conquista, estatísticas, meta, sequência e marcos, conquistas (número e regras lidos do código), diário, roleta, exportar estante, exportar todos os dados, importar backup com validação e prévia, apagar conta.

**Requisitos:** progresso visível em exportação/importação; nada sobrescrito sem confirmação; separação clara entre configuração da conta (servidor), preferência do aparelho (local) e o que é público.

### Passo 13 — Push e deep links

- Tokens nativos na tabela do Passo 4, por instalação e ambiente; revogação de inválidos; sem duplicar entre aparelhos.
- Categorias com controle individual: mensagem, grupo, amizade, sessão de leitura, novidade de obra.
- Pedir permissão depois de mostrar valor.
- Envio por Edge Function autenticada; aviso de capítulo novo só com decisão explícita (hoje não existe em nenhuma ponta).
- Roteamento de notificação e link para obra, conversa, grupo, solicitação e sessão, validando acesso antes de abrir; deslogado guarda só o destino seguro.
- Links `?share=` e `?lista=` abrindo no app quando instalado.

Widgets e superfícies extras só com aprovação.

### Passo 14 — Acessibilidade, desempenho e endurecimento

**Acessibilidade:** VoiceOver e TalkBack em todos os fluxos; ordem de foco; rótulos e dicas; Dynamic Type até 200%; contraste AA; alvos ≥ 44 pt / 48 dp; alternativa a todo gesto; redução de movimento; status nunca só por cor.

**Desempenho:** tempo até primeira interação medido; listas virtualizadas; imagens redimensionadas; sem rerender global; inicialização progressiva; crash e ANR monitorados; teste em Android de entrada e no iPhone mais antigo suportado.

**Segurança:** revisão de armazenamento local; logs redigidos; deep links maliciosos; validação de backup importado, URL de capa e limites de upload; timeouts e cancelamento; licenças de dependências nativas; modelo de ameaças de auth, sync, chat, compartilhamento e exclusão.

### Passo 15 — Testes e CI do mobile (o que falta)

- Workflow próprio (`mobile.yml`), sem alterar os fluxos da web.
- Instalação limpa com lockfile, lint, typecheck estrito, testes com cobertura, contratos de schema, audit, verificação de configuração, build Android e build iOS quando houver runner macOS ou EAS.
- E2E Maestro: cadastro/login, adicionar obra, progresso offline, sessão de leitura, mensagem, bloqueio e denúncia, exportação, exclusão de conta.
- Relatório de tamanho do app por plataforma com teto, no mesmo espírito do `orcamento.json`.
- Nenhum segredo em log. Números publicados só da execução atual.

*Feito deste passo (01/10, ADR 0026):* `mobile.yml` próprio, sem tocar no
ci.yml — `npm ci`, audit (`--omit=dev`, `high`), lint, typecheck estrito,
1.240 testes em 43 suítes com pisos de cobertura, contratos de schema (o
`sql-do-repo.ts`), versões do SDK conferidas offline, export iOS+Android e
**teto de tamanho por plataforma** (`orcamento.json`, bundle + assets), e um
job que refaz os vetores a partir da web. **Falta:** build Android e iOS
(EAS ou runner macOS) e o E2E Maestro — os dois precisam de conta e decisão
de custo do dono.

### Passo 16 — Preparação para as lojas (o que falta)

Nome, subtítulo e descrição em pt-BR; ícone da pilha (com variante adaptativa Android); splash; capturas reais; classificação etária considerando chat e conteúdo de usuários; App Privacy e Data Safety; declaração de UGC; conta de revisão com dados de exemplo; instruções ao revisor mostrando denúncia, bloqueio e exclusão; justificativa de cada permissão; política de retenção; plano de resposta a incidentes.

**Não enviar com qualquer P0 aberto.**

*Feito deste passo:* ícone (com a variante adaptativa), splash, justificativa
de cada permissão (ADR 0020) e os perfis de build. **Falta todo o resto** —
e as instruções ao revisor mostrando denúncia e bloqueio não podem ser
escritas, porque as duas não existem no app.

### Passo 17 — Entrega e lançamento gradual

**PRs temáticas:** fundação · design system e navegação · contratos Supabase · offline e sync · Estante e Descobrir · Ler · segurança social · Social · Perfil e dados · push e links · release e conformidade. Cada uma com objetivo, escopo, capturas, testes, mudanças de banco, riscos, rollback e checklist de privacidade e acessibilidade.

**Lançamento:** build interna → TestFlight e teste interno da Play → grupo pequeno → monitorar crash, sync e exclusões → liberação gradual → flags remotas para desligar recursos sem nova versão.

**Entrega final:** apps iOS e Android · arquitetura e ADRs · setup · inventário de variáveis · migrações e rollbacks · runbooks de incidente e moderação · checklist de publicação · matriz de paridade web × PWA × app · limitações conhecidas, sem maquiagem.

*Nota:* tudo está num branch só, e não nas PRs temáticas que o prompt pede.

---

## Duas premissas do próprio prompt que a medição derrubou

O prompt diz, no Bloco 0, "confira de novo no Passo 0, não confie
cegamente". Valeu:

1. **"`apagar-conta` a publicar."** Está ACTIVE desde 06/09/2026. O Passo 5
   pede "confirmar publicação" — confirmado.
2. **"`denunciante_id` anulável em produção"** como pendência. Feito em
   15/09/2026, medido nos dois sentidos.

E duas coisas que o prompt não prevê: a Edge Function **`catalogo-verificado`**
(ACTIVE, v2, 24/09) e o schema **`interno`**. Uma versão anterior deste
arquivo dizia que estavam em produção sem fonte no repositório; **estão no
repositório, no `main`**, e a busca tinha sido feita só no branch do app.
Com o `main` fundido em 30/09, estão aqui também. Ver a seção 3 do
`CONTINUAR-AQUI.md` antes de mexer em catálogo.

---

## O caminho que eu recomendaria

0. **Sincronizar com o `main`** — feito em 30/09 (seção 0 do
   `CONTINUAR-AQUI.md`). Repetir no começo de todo passo.
1. **Fechar o Passo 7: baixar obras** — feito em 01/10 (ADR 0023).
2. **Passo 10 (Ler)** — feito no MVP em 01/10 (ADR 0024).
2b. **Fechar o Passo 8** — feito em 01/10 (ADR 0025).
3. **Passo 15 (CI)** — feito em 01/10 (ADR 0026), menos build nativo e E2E.
4. **Passo 9** — o 9a (Estante) e o 9b (fim e recomeço) foram feitos em
   01/10 (ADR 0027 e 0028), o 9c (anotação e resenha) e o 9d (pastas,
   volumes, seleção múltipla) também (ADR 0029 e 0030). O 9d subiu o teto
   de tamanho, e o dono aceitou pedindo folga (hoje, o medido depois do 9e
   mais 256 KiB). O 9e (a Descobrir e o vínculo, ADR 0031), o 9f (as novidades de
   capítulo, ADR 0032), o 9g (o "Para você", ADR 0033) e o 9h (editar a
   obra por inteiro, ADR 0034), o 9i (importar do AniList, ADR 0035) e o
   9j (a estante pública pela folha do sistema, ADR 0036) foram feitos. O
   que sobrou do Passo 9 é do dono.
4b. **Passo 12** — o 12a (as Estatísticas, ADR 0037), o 12b (as
   conquistas, ADR 0038), o 12c (o Perfil: nível, título e insígnias, ADR
   0039), o 12d (a Privacidade, ADR 0040), o 12e (as anotações em lote,
   ADR 0041), o 12f (exportar a estante, ADR 0042) e o 12g (importar um
   backup, ADR 0043) foram feitos em 02/10; o 12h (exportar todos os
   dados, ADR 0044), o 12i (a Aparência, ADR 0045), o 12j (os Bloqueados,
   ADR 0046) e o 12k (o "Sobre", ADR 0047), em 06/10. Telas novas pedem
   rever o teto de tamanho.
5. **Passo 5** — mas ele **depende do dono** (moderação, inventário de
   dados, retenção de `erros`, as quatro URLs) e do Passo 11 para denúncia e
   bloqueio.
6. **Passo 14** — o 14a (zero avisos de lint, ADR 0048), o 14b (a aba Ler
   testada, ADR 0049), o 14c (Entrar testada, ADR 0050), o 14d (a Estante
   testada, ADR 0051) e o 14e (nomes acessíveis conferidos em todo caso
   desenhado, ADR 0052), o 14f (o contraste com transparência, ADR 0053) e
   o 14g (o movimento reduzido e o texto ampliado, ADR 0054) foram feitos
   em 06/10. O que resta do Passo 14 pede aparelho. O resto do Passo 14 só faz
   sentido com aparelho na mão.

**Em 06/10, pela primeira vez, o app rodou num telefone:** o dono
instalou o APK de teste (ADR 0055) num Android e mandou o que viu. Daí
saiu o Passo 16a (ADR 0056). A regra 11 continua **não atendida**: falta o
iPhone, falta o Android fraco, e falta o roteiro inteiro
(`docs/ROTEIRO-DE-VALIDACAO.md`).
