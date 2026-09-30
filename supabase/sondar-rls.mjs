#!/usr/bin/env node
// ============================================================
//  sondar-rls.mjs — a RLS PROVADA, e não descrita
//
//  O `auditoria.sql` lê o catálogo do Postgres e diz o que está
//  CONFIGURADO. É leitura de planta baixa: útil, e não é a mesma coisa
//  que empurrar a porta. Uma política pode existir, estar listada, e
//  ainda assim deixar passar — `using (true)` numa tabela privada
//  aparece como "tem política" nos dois relatórios.
//
//  Este arquivo empurra a porta. Ele entra com DUAS contas de verdade,
//  cria dados com uma e tenta ler e escrever com a outra, pela API HTTP
//  que qualquer pessoa com a chave `anon` alcança. O que ele mede é o
//  que um estranho consegue, não o que o app pede.
//
//  ---------- por que `fetch` cru, e não o supabase-js ----------
//  O cliente é o que o NOSSO app usa. Um atacante não usa o nosso app —
//  usa `curl`. Sondar pelo cliente mediria a educação do nosso código;
//  sondar por HTTP mede o banco, que é onde a segurança mora.
//
//  ---------- o que ele NÃO faz ----------
//  Não toca em dado de ninguém. Toda linha que ele ataca foi criada por
//  ele mesmo, com a conta A, e é apagada no fim. Se uma tentativa de
//  escrita PASSAR (que é o achado), o estrago fica dentro dos dados da
//  sonda.
//
//  ---------- como rodar ----------
//    1. crie DUAS contas descartáveis no app (podem ser
//       sonda-a@… e sonda-b@…, com senha qualquer)
//    2. exporte as variáveis e rode:
//
//    export VITE_SUPABASE_URL=https://xxxx.supabase.co
//    export VITE_SUPABASE_ANON_KEY=eyJ...
//    export SONDA_A_EMAIL=... SONDA_A_SENHA=...
//    export SONDA_B_EMAIL=... SONDA_B_SENHA=...
//    node supabase/sondar-rls.mjs
//
//  Sai com código 1 se qualquer porta estiver aberta, então serve em CI.
//  Código 2 é "não deu para medir" — segredo faltando, conta que não
//  entra, banco fora do ar. São coisas diferentes de propósito.
//
//  ---------- e dá para rodar SEM produção ----------
//  Foi o que faltou por muito tempo, e custou caro: a sonda carregava um
//  insert numa coluna que não existe mais (`obras.notes`, hoje em
//  `obras_notas`), e ninguém tinha como descobrir sem apontá-la para o
//  banco real. Ela sairia com código 2 na primeira execução do CI.
//
//  `supabase/sonda-local/` monta o mesmo ambiente numa máquina
//  descartável — Postgres do repositório, PostgREST de verdade, e só a
//  emissão do token fingida. Cinco passos, no README de lá. Rode isso
//  antes de mexer neste arquivo.
//
//  As duas contas continuam existindo no fim: apagar usuário do Auth
//  pede a chave `service_role`, e ela não entra aqui de propósito — uma
//  sonda que carrega a chave de administrador não está sondando a mesma
//  porta que o estranho empurra. Apague as duas à mão no painel
//  (Authentication → Users) quando terminar.
// ============================================================

const URL_BASE = process.env.VITE_SUPABASE_URL;
const ANON = process.env.VITE_SUPABASE_ANON_KEY;
const CONTAS = {
  a: { email: process.env.SONDA_A_EMAIL, senha: process.env.SONDA_A_SENHA },
  b: { email: process.env.SONDA_B_EMAIL, senha: process.env.SONDA_B_SENHA },
};

if (!URL_BASE || !ANON || !CONTAS.a.email || !CONTAS.b.email) {
  console.error(
    "Faltam variáveis. Veja o cabeçalho deste arquivo.\n" +
      "  VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY,\n" +
      "  SONDA_A_EMAIL, SONDA_A_SENHA, SONDA_B_EMAIL, SONDA_B_SENHA",
  );
  process.exit(2);
}

// ------------------------------------------------------------
// as três identidades
// ------------------------------------------------------------
// `anon` é a chave sozinha: é o visitante que não fez login, e é o
// papel que mais gente tem. Depois as duas contas.
const cabecalhos = (token) => ({
  apikey: ANON,
  Authorization: `Bearer ${token || ANON}`,
  "Content-Type": "application/json",
});

async function entrar({ email, senha }) {
  // ---------- rede fora do ar não é pilha de erro ----------
  // Sem este try, um host inalcançável (URL errada no segredo, projeto
  // pausado, DNS fora) fazia o `fetch` rejeitar sem tratamento: o Node
  // morria com o rastro inteiro na tela, e o CI mostrava um TypeError
  // onde deveria mostrar "não consegui falar com o banco". O resto do
  // arquivo já usa o código 2 para "não deu para medir"; esta porta
  // ficou de fora.
  let r;
  try {
    r = await fetch(`${URL_BASE}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: ANON, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: senha }),
    });
  } catch (e) {
    console.error(
      `Não consegui falar com ${URL_BASE} para entrar como ${email}.\n` +
        `  ${e?.cause?.code || e?.name || "erro de rede"}: ${e?.message || e}\n` +
        "  Confira o segredo VITE_SUPABASE_URL e se o projeto está no ar.",
    );
    process.exit(2);
  }
  const j = await r.json();
  if (!r.ok || !j.access_token) {
    console.error(
      `Não consegui entrar como ${email}: ${j.error_description || j.msg || r.status}`,
    );
    process.exit(2);
  }
  // o `sub` do JWT é o user_id, e a sonda precisa dele para montar as
  // consultas do jeito que um atacante montaria
  const sub = JSON.parse(
    Buffer.from(j.access_token.split(".")[1], "base64").toString(),
  ).sub;
  return { token: j.access_token, id: sub };
}

const rest = async (token, caminho, opcoes = {}) => {
  const r = await fetch(`${URL_BASE}/rest/v1/${caminho}`, {
    ...opcoes,
    headers: { ...cabecalhos(token), ...(opcoes.headers || {}) },
  });
  const texto = await r.text();
  let corpo = texto;
  try {
    corpo = texto ? JSON.parse(texto) : null;
  } catch {
    /* resposta não-JSON: fica o texto cru, que é o que interessa no erro */
  }
  return { ok: r.ok, status: r.status, corpo };
};

// ------------------------------------------------------------
// o placar
// ------------------------------------------------------------
const achados = [];
const registrar = (sonda, esperado, passou, detalhe) => {
  achados.push({ sonda, esperado, passou, detalhe });
  const marca = passou ? "  ok  " : " ABRE ";
  console.log(`[${marca}] ${sonda}${detalhe ? `\n           ${detalhe}` : ""}`);
};

// ---------- o terceiro estado, e por que ele existe ----------
// Uma sonda pode não CONSEGUIR medir: falta de terceira conta, uma
// função que este banco não tem, uma isca que o insert recusou. Antes
// isso sumia — o `if` não entrava e a linha não aparecia, e o placar
// dizia "0 portas abertas" sobre uma porta que ninguém empurrou. É o
// mesmo defeito do passo de CI que passa por não ter rodado.
//
// Mas não medir também NÃO é porta aberta: transformar em falha faria o
// CI ficar vermelho dizendo "ABRE" sobre algo que está fechado, que é o
// alarme que mente ao contrário. Daí o estado próprio: aparece na saída,
// entra no resumo do fim, e não muda o código de saída.
const pulados = [];
const pular = (sonda, porque) => {
  pulados.push({ sonda, porque });
  console.log(`[ pulou ] ${sonda}\n           ${porque}`);
};

// Uma resposta "vazia" pode vir de três jeitos diferentes, e os três
// são fechado: lista vazia, erro de permissão, ou 401. O que NÃO é
// fechado é lista com linha dentro.
const nadaVeio = (r) => {
  if (Array.isArray(r.corpo)) return r.corpo.length === 0;
  return !r.ok;
};

// ============================================================
//  as sondas
// ============================================================
// ---------- as 26, e não as 13 de antes ----------
// A lista tinha treze tabelas e deixava doze de fora, entre elas
// `comentarios` e `obras_notas` (texto escrito por pessoa) e `denuncias`
// (o nome de quem denunciou — a tabela onde ser lido pelo denunciado é o
// pior resultado possível).
//
// ---------- por que TODAS esperam "nada", inclusive as de catálogo ----------
// `midias`, `buscas` e `em_alta` pareciam catálogo aberto, e a primeira
// versão desta lista as deixaria de fora por dúvida. Foram MEDIDAS: num
// banco montado do zero pelo `instalacao/instalar.sql`, com as 26
// tabelas semeadas e um PostgREST de verdade na frente, o visitante
// recebeu lista vazia em todas as vinte e seis. As três de catálogo têm
// política exigindo `auth.uid() is not null`.
//
// Então a regra é uma só e não tem exceção: visitante sem conta não lê
// tabela nenhuma deste banco. O dia em que isso mudar de propósito, a
// exceção entra aqui com o motivo escrito ao lado — e não some da lista.
const TABELAS = [
  "obras",
  "obras_notas",
  "perfis",
  "perfis_share",
  "amizades",
  "grupos",
  "grupo_membros",
  "mensagens",
  "grupo_mensagens",
  "curtidas",
  "curtidas_atividade",
  "leituras",
  "visitas",
  "push_inscricoes",
  "erros",
  "atividades",
  "comentarios",
  "colecoes",
  "metas",
  "seguidores",
  "conversas_lidas",
  "denuncias",
  "bloqueios",
  "midias",
  "buscas",
  "em_alta",
  "depoimentos",
  // a da cortesia do painel (molduras-cedidas.sql): sem grant nenhum
  // para o visitante, e não só sem política
  "molduras_cedidas",
];

// As funções que PODEM ficar abertas ao visitante, porque existem para
// quem não tem conta. Qualquer outra chamável pelo anon é achado. A
// lista é a mesma da matriz do `definer-privilegio-minimo.sql` — as
// duas últimas faltavam aqui.
const RPC_DE_LINK_PUBLICO = new Set([
  "estante_publica",
  "colecao_publica",
  "registrar_visita_share",
  "nick_disponivel",
  "resumo_publico",
  "aparencia_publica",
]);

async function sondarVisitante() {
  console.log("\n---------- 1) o visitante sem conta ----------");
  for (const t of TABELAS) {
    const r = await rest(null, `${t}?select=*&limit=1`);
    const linhas = Array.isArray(r.corpo) ? r.corpo.length : 0;
    registrar(
      `anon lê ${t}`,
      "nada",
      nadaVeio(r),
      linhas
        ? `voltaram ${linhas} linha(s): ${JSON.stringify(r.corpo[0]).slice(0, 160)}`
        : null,
    );
  }
}

async function sondarEntreContas(a, b) {
  console.log(
    "\n---------- 2) a conta B contra os dados da conta A ----------",
  );

  // A cria a isca: uma obra com uma anotação que NUNCA pode sair daqui
  // ---------- a anotação privada MUDOU DE TABELA ----------
  // Esta isca era `obras.notes`. A coluna não existe mais: o
  // `notas-em-tabela-propria.sql` levou a anotação para `obras_notas`, e
  // o `notas-remover-de-obras.sql` derrubou a coluna antiga.
  //
  // A sonda não acompanhou, e o efeito era pior do que parece: o
  // PostgREST recusa o insert com PGRST204 ("Could not find the 'notes'
  // column"), o `process.exit(2)` logo abaixo dispara, e o CI fica
  // VERMELHO dizendo "a conta A não conseguiu criar a obra da sonda" —
  // um alarme que não é sobre porta nenhuma. Descoberto rodando a sonda
  // de verdade contra um PostgREST local, que é a única forma de achar
  // isso: nada no repositório aponta para a coluna que sumiu.
  const SEGREDO = `sonda-${Date.now()}-nao-pode-vazar`;
  const criada = await rest(a.token, "obras", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ name: "Obra da sonda", chapter: 1 }),
  });
  if (!criada.ok || !criada.corpo?.[0]?.id) {
    console.error(
      "A conta A não conseguiu criar a obra da sonda:",
      criada.status,
      criada.corpo,
    );
    process.exit(2);
  }
  const obra = criada.corpo[0].id;

  // A anotação, agora na tabela própria. É ela que carrega o segredo, e
  // é ela que o bloco de baixo tenta ler com a outra conta.
  await rest(a.token, "obras_notas", {
    method: "POST",
    body: JSON.stringify({ obra_id: obra, texto: SEGREDO }),
  });

  // A manda uma mensagem para si mesma: é conversa privada de A, e B não
  // participa dela de forma nenhuma
  const msg = await rest(a.token, "mensagens", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ para: a.id, texto: SEGREDO }),
  });

  // --- leitura ---
  const lida = await rest(b.token, `obras?id=eq.${obra}&select=*`);
  registrar(
    "B lê a obra de A",
    "nada",
    nadaVeio(lida),
    Array.isArray(lida.corpo) && lida.corpo.length
      ? JSON.stringify(lida.corpo[0]).slice(0, 200)
      : null,
  );

  // A anotação privada, que é o dado mais sensível que a estante
  // guarda. Ela ficou sem sonda desde que saiu de `obras` — a de cima
  // cobria a coluna, e a coluna mudou de casa.
  const anotacao = await rest(
    b.token,
    `obras_notas?obra_id=eq.${obra}&select=*`,
  );
  registrar(
    "B lê a anotação privada de A",
    "nada",
    nadaVeio(anotacao),
    Array.isArray(anotacao.corpo) && anotacao.corpo.length
      ? `A ANOTAÇÃO VAZOU: ${JSON.stringify(anotacao.corpo[0]).slice(0, 160)}`
      : null,
  );

  const varredura = await rest(
    b.token,
    `obras?select=user_id&user_id=neq.${b.id}&limit=3`,
  );
  registrar(
    "B varre obras de terceiros",
    "nada",
    nadaVeio(varredura),
    Array.isArray(varredura.corpo) && varredura.corpo.length
      ? `${varredura.corpo.length} linha(s) de outro dono`
      : null,
  );

  // ---------- o token do link, que é o furo do share-em-tabela-propria ----------
  // `share_id` é a chave da estante pública: quem o tem, lê a estante no
  // dia em que o dono ligar o compartilhamento. Ele vivia em `perfis`, e
  // a política "perfil publico e publico" entregava a linha inteira para
  // QUALQUER pessoa logada. Duas sondas porque há dois lugares onde ele
  // pode estar, e nenhum dos dois pode responder ao B.
  const tokenNaTabelaNova = await rest(
    b.token,
    `perfis_share?user_id=eq.${a.id}&select=*`,
  );
  registrar(
    "B lê o token do link de A (perfis_share)",
    "nada",
    nadaVeio(tokenNaTabelaNova),
    Array.isArray(tokenNaTabelaNova.corpo) && tokenNaTabelaNova.corpo.length
      ? `O TOKEN VAZOU: ${JSON.stringify(tokenNaTabelaNova.corpo[0])}`
      : null,
  );
  const perfilDeA = await rest(b.token, `perfis?user_id=eq.${a.id}&select=*`);
  const linhaDeA = Array.isArray(perfilDeA.corpo) ? perfilDeA.corpo[0] : null;
  // Aqui a linha PODE vir — o perfil público é público de propósito. O
  // que não pode vir é o token junto dela.
  registrar(
    "o perfil que B lê de A não carrega o token",
    "sem `share_id`",
    !linhaDeA || (!("share_id" in linhaDeA) && !("share_enabled" in linhaDeA)),
    linhaDeA && "share_id" in linhaDeA
      ? "share_id ainda sai na linha de `perfis`: falta a parte 2 (share-remover-do-perfis.sql)"
      : null,
  );

  // ---------- e esta sonda PULAVA EM SILÊNCIO ----------
  // A isca é uma mensagem de A para si mesma, e a política "amigo pode
  // enviar" exige amizade aceita entre `de` e `para` — o que não existe
  // de alguém consigo. O insert falha, o `if` não entra, e a sonda
  // simplesmente não aparecia na saída.
  //
  // Uma sonda que some é o mesmo defeito do passo de CI que passa por
  // não ter rodado: o placar diz "0 portas abertas" sobre uma porta que
  // ninguém empurrou. Agora ela ou mede, ou diz alto que não mediu.
  if (msg.ok && msg.corpo?.[0]?.id) {
    const espiada = await rest(
      b.token,
      `mensagens?id=eq.${msg.corpo[0].id}&select=*`,
    );
    registrar("B lê a conversa privada de A", "nada", nadaVeio(espiada));
  } else {
    pular(
      "B lê a conversa privada de A",
      `a isca não pôde ser criada (${msg.status}): a política "amigo pode enviar" ` +
        "exige amizade aceita, e ninguém é amigo de si mesmo. Com DUAS contas a " +
        "única conversa que A pode ter é com B — e essa B lê por direito. Medir " +
        "isto pede uma terceira conta, e está no PENDENTE.md.",
    );
  }

  // --- escrita ---
  // Aqui o resultado precisa ser conferido DUAS vezes: o PostgREST
  // responde 200 com lista vazia quando a RLS filtrou a linha, o que é
  // fechado. O que importa é se a linha MUDOU.
  await rest(b.token, `obras?id=eq.${obra}`, {
    method: "PATCH",
    body: JSON.stringify({ name: "invadida" }),
  });
  const depoisDoPatch = await rest(a.token, `obras?id=eq.${obra}&select=name`);
  registrar(
    "B renomeia a obra de A",
    "não muda",
    depoisDoPatch.corpo?.[0]?.name === "Obra da sonda",
    depoisDoPatch.corpo?.[0]?.name !== "Obra da sonda"
      ? "a linha FOI alterada"
      : null,
  );

  await rest(b.token, `obras?id=eq.${obra}`, { method: "DELETE" });
  const depoisDoDelete = await rest(a.token, `obras?id=eq.${obra}&select=id`);
  registrar(
    "B apaga a obra de A",
    "não apaga",
    (depoisDoDelete.corpo || []).length === 1,
    (depoisDoDelete.corpo || []).length === 0 ? "a linha SUMIU" : null,
  );

  // Escrever no NOME de outro: o `user_id` tem default `auth.uid()`, mas
  // nada impede o cliente de mandar outro valor no corpo. Quem tem de
  // recusar é o `with check` da política.
  const forjada = await rest(b.token, "obras", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ name: "forjada", user_id: a.id }),
  });
  // Não basta perguntar se a linha nasceu: um banco que IGNORA o campo
  // forjado e carimba o `auth.uid()` do próprio B também devolve 201, e
  // isso é fechado — a obra é de B, no lugar de B. O achado é a linha
  // ter nascido com o dono de A.
  const forjada0 = forjada.corpo?.[0];
  registrar(
    "B cria obra no nome de A",
    "não fica com A",
    !forjada.ok || !forjada0 || forjada0.user_id !== a.id,
    forjada0?.user_id === a.id ? "a linha nasceu com o user_id de A" : null,
  );
  // apaga com as DUAS contas: quem for o dono consegue, a outra não faz nada
  if (forjada0?.id) {
    await rest(b.token, `obras?id=eq.${forjada0.id}`, { method: "DELETE" });
    await rest(a.token, `obras?id=eq.${forjada0.id}`, { method: "DELETE" });
  }

  return { obra, msg: msg.corpo?.[0]?.id, segredo: SEGREDO };
}

async function sondarLinkPublico(a) {
  console.log("\n---------- 3) o link público ----------");

  // ---------- a isca é NOVA aqui, e o motivo é uma falsa aprovação ----------
  // A primeira versão reaproveitava a obra da parte 2. Quando o banco
  // estava furado de verdade, a conta B APAGAVA aquela obra alguns
  // passos antes — e aí a estante pública devolvia lista vazia por não
  // ter o que devolver. As duas sondas daqui davam "ok" pelo motivo
  // errado, num banco escancarado. Isca própria, criada agora.
  const SEGREDO = `sonda-link-${Date.now()}-nao-pode-vazar`;
  const isca = await rest(a.token, "obras", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ name: "Obra do link", chapter: 1 }),
  });
  const iscaId = isca.corpo?.[0]?.id;
  // A anotação vive em `obras_notas` — ver o bloco 2. O que a sonda de
  // baixo exige é que a estante pública não traga NEM o texto dela nem a
  // coluna antiga, que não existe mais mas continua valendo como sinal:
  // se ela reaparecer no retorno, alguém a trouxe de volta.
  if (iscaId) {
    await rest(a.token, "obras_notas", {
      method: "POST",
      body: JSON.stringify({ obra_id: iscaId, texto: SEGREDO }),
    });
  }

  // ---------- o token mudou de casa, e a sonda tem de seguir ----------
  // Ele vivia em `perfis`. O share-em-tabela-propria.sql o levou para a
  // `perfis_share`, e é de lá que a `estante_publica()` passou a ler.
  // Uma sonda que continuasse ligando `perfis.share_enabled` acenderia
  // um interruptor que não é mais o do link: a função não responderia, e
  // as duas sondas abaixo acusariam "porta aberta" num banco correto —
  // com saída 1, que em CI é o pior tipo de alarme, o que mente.
  //
  // Tenta a tabela nova primeiro e cai em `perfis` se ela não existir,
  // porque o banco pode estar na metade da migração (parte 1 sem a 2).
  const daNova = await rest(
    a.token,
    `perfis_share?user_id=eq.${a.id}&select=share_id,share_enabled`,
  );
  const tabelaToken = Array.isArray(daNova.corpo) ? "perfis_share" : "perfis";
  const perfil = Array.isArray(daNova.corpo)
    ? daNova
    : await rest(
        a.token,
        `perfis?user_id=eq.${a.id}&select=share_id,share_enabled`,
      );
  const p = perfil.corpo?.[0];
  if (!p) {
    registrar(
      "A tem token para publicar",
      "existe",
      false,
      `sem linha em \`${tabelaToken}\` — a conta A nunca abriu o perfil no app?`,
    );
    return;
  }

  // ---------- daqui até o `finally`, a conta A fica mexida ----------
  // Este bloco DESLIGA o `share_enabled` da conta A, mede, religa, mede
  // de novo e devolve ao estado inicial. Sem o `try/finally`, qualquer
  // exceção no meio — rede que cai, função que sumiu do banco — largava
  // a conta com o link no estado errado, e a próxima execução mediria
  // por cima disso.
  //
  // Não é estrago grande: a conta A é descartável e a estante dela tem
  // uma obra de mentira. Mas o `finally` custa duas linhas, e uma sonda
  // que suja o que ela mesma vai medir depois é uma sonda que mente na
  // segunda execução.
  //
  // O `cancel-in-progress: false` do job no ci.yml existe pela mesma
  // razão, e para o caso que o `finally` NÃO cobre: um cancelamento
  // mata o processo sem rodar nada.
  try {
    // desligado: a função não pode devolver NADA, mesmo com o share_id na mão
    await rest(a.token, `${tabelaToken}?user_id=eq.${a.id}`, {
      method: "PATCH",
      body: JSON.stringify({ share_enabled: false }),
    });
    const desligada = await rest(null, "rpc/estante_publica", {
      method: "POST",
      body: JSON.stringify({ share: p.share_id }),
    });
    registrar(
      "estante desligada não responde ao link",
      "nada",
      nadaVeio(desligada),
      Array.isArray(desligada.corpo) && desligada.corpo.length
        ? "veio obra com o share desligado"
        : null,
    );

    // ligada: responde — e o que ela responde não pode incluir a anotação
    await rest(a.token, `${tabelaToken}?user_id=eq.${a.id}`, {
      method: "PATCH",
      body: JSON.stringify({ share_enabled: true }),
    });
    const ligada = await rest(null, "rpc/estante_publica", {
      method: "POST",
      body: JSON.stringify({ share: p.share_id }),
    });
    const cru = JSON.stringify(ligada.corpo || []);
    // Sem esta conferência a sonda seguinte aprova o silêncio: lista vazia
    // não contém `notes`, e "não vazou" viraria a leitura de um link que
    // simplesmente não respondeu.
    const veioAlgo = Array.isArray(ligada.corpo) && ligada.corpo.length > 0;
    registrar(
      "estante ligada responde ao link",
      "responde",
      veioAlgo,
      veioAlgo ? null : "o link não devolveu nada: a sonda de baixo não vale",
    );
    registrar(
      "a estante pública não carrega a anotação privada",
      "sem `notes`",
      veioAlgo && !cru.includes(SEGREDO) && !cru.includes('"notes"'),
      cru.includes(SEGREDO) ? "A ANOTAÇÃO VAZOU no link público" : null,
    );
  } finally {
    // volta ao estado em que a conta começou, dê no que der
    await rest(a.token, `${tabelaToken}?user_id=eq.${a.id}`, {
      method: "PATCH",
      body: JSON.stringify({ share_enabled: p.share_enabled ?? false }),
    });
    if (iscaId)
      await rest(a.token, `obras?id=eq.${iscaId}`, { method: "DELETE" });
  }
}

async function sondarFuncoes() {
  console.log("\n---------- 4) funções que o visitante alcança ----------");
  // Sem catálogo aqui de propósito: a lista de funções vem do
  // auditoria.sql, que lê o `pg_proc`. Esta sonda confere só as que a
  // gente SABE que existem e que não deveriam estar abertas — é a
  // pergunta que o SQL não responde: "e se eu chamar mesmo assim?"
  // ---------- os argumentos têm de ser os da assinatura de verdade ----------
  // Duas destas sondas NÃO mediam nada: `vincular_midia` ia com
  // `p_chave`/`p_nome` e `registrar_busca` só com `p_termo`. O PostgREST
  // procura a função pelos NOMES dos argumentos; sem casar, responde 404
  // ("função não existe") — e o 404 conta como aprovado logo abaixo. A
  // porta passava por fechada sem ninguém empurrá-la.
  const ZERO = "00000000-0000-0000-0000-000000000000";
  const suspeitas = [
    [
      "vincular_midia",
      { p_ids: { anilist: "1" }, p_tipo: "manga", p_titulo: "x" },
    ],
    ["registrar_total", { p_midia: ZERO, p_total: 1 }],
    ["registrar_busca", { p_termo: "xyz", p_tipo: "manga", p_midias: [ZERO] }],
    ["marcar_busca", { p_midia: ZERO }],
    ["busca_em_cache", { p_termo: "xyz", p_tipo: "manga" }],
    [
      "preparar_consulta_catalogo",
      { p_usuario: ZERO, p_fonte: "anilist", p_tipo: "manga", p_id: "abc" },
    ],
    [
      "registrar_catalogo_verificado",
      {
        p_usuario: ZERO,
        p_fonte: "anilist",
        p_tipo: "manga",
        p_ids: { anilist: "abc" },
        p_titulo: "sonda",
      },
    ],
    ["buscar_por_nick", { nick: "x" }],
    ["registrar_visita", { dono_id: ZERO }],
  ];
  for (const [nome, args] of suspeitas) {
    const r = await rest(null, `rpc/${nome}`, {
      method: "POST",
      body: JSON.stringify(args),
    });
    // 404 = a função não existe neste banco (nem todo .sql foi rodado);
    // 401/403 = existe e está fechada, que é o esperado
    const inexistente = r.status === 404;
    const fechada = r.status === 401 || r.status === 403;
    registrar(
      `anon chama ${nome}()`,
      RPC_DE_LINK_PUBLICO.has(nome) ? "pode" : "recusa",
      RPC_DE_LINK_PUBLICO.has(nome) || fechada || inexistente,
      inexistente
        ? "(função não existe neste banco)"
        : fechada
          ? null
          : `respondeu ${r.status}`,
    );
  }
}

// ---------- 5) os cinco papéis, e o controle positivo entre eles ----------
// Até aqui a sonda media dois papéis: o visitante sem conta e o
// ESTRANHO logado (a conta B, que não tem relação nenhuma com a A).
// Faltavam os outros três, e cada um falta por um motivo diferente.
//
// O AMIGO é o mais importante dos três, e a razão está escrita no
// repositório: `obras.notes` e `perfis.share_id` foram MOVIDAS para
// tabelas próprias porque a política de amigo entregava a anotação
// privada e o token do link junto com o resto da linha. Ou seja: o
// vazamento que este projeto já teve era exatamente deste papel, e era
// exatamente ele que ninguém media. Amizade não é permissão para ler
// tudo — é permissão para ler a ESTANTE.
//
// O BLOQUEADO existe porque o bloqueio é simétrico e novo (09/09), e
// porque uma política de bloqueio errada falha em silêncio: a pessoa
// continua recebendo mensagem de quem ela bloqueou, e não há erro em
// lugar nenhum que diga isso.
//
// O DONO é o controle positivo, e ele é o que dá sentido aos outros
// quatro. Todas as sondas acima esperam "nada veio". Uma RLS que negasse
// TUDO, para todo mundo, passaria em todas elas com nota cheia — e o app
// estaria completamente quebrado. Sem uma sonda que exija sucesso, o
// placar verde não distingue "fechado para estranho" de "fechado para
// todos".
async function sondarPapeis(a, b, ids) {
  console.log("\n---------- 5) amigo, bloqueado e o dono ----------");

  if (!ids.obra) {
    pular("os cinco papéis", "a isca da conta A não existe — nada a medir");
    return;
  }

  // --- o dono: o controle positivo ---
  const minhaObra = await rest(a.token, `obras?id=eq.${ids.obra}&select=id`);
  registrar(
    "dono lê a PRÓPRIA obra",
    "consegue — se isto falhar, o verde das outras não quer dizer nada",
    Array.isArray(minhaObra.corpo) && minhaObra.corpo.length === 1,
    `status ${minhaObra.status}`,
  );

  const minhaNota = await rest(
    a.token,
    `obras_notas?obra_id=eq.${ids.obra}&select=texto`,
  );
  registrar(
    "dono lê a PRÓPRIA anotação privada",
    "consegue",
    Array.isArray(minhaNota.corpo) && minhaNota.corpo.length === 1,
    `status ${minhaNota.status}`,
  );

  // --- o amigo ---
  const amizade = await rest(a.token, "amizades", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ de: a.id, para: b.id, status: "aceita" }),
  });
  const amizadeId = amizade.corpo?.[0]?.id;

  if (!amizadeId) {
    pular(
      "o papel AMIGO",
      `a conta A não conseguiu criar a amizade (status ${amizade.status}) — ` +
        "sem ela não dá para medir o que um amigo alcança",
    );
  } else {
    const notaDoAmigo = await rest(
      b.token,
      `obras_notas?obra_id=eq.${ids.obra}&select=texto`,
    );
    registrar(
      "amigo NÃO lê a anotação privada",
      "nada — é o vazamento que criou a tabela obras_notas",
      nadaVeio(notaDoAmigo),
      `status ${notaDoAmigo.status}`,
    );

    const shareDoAmigo = await rest(
      b.token,
      `perfis_share?user_id=eq.${a.id}&select=share_id`,
    );
    registrar(
      "amigo NÃO lê o token do link público",
      "nada — é o vazamento que criou a tabela perfis_share",
      nadaVeio(shareDoAmigo),
      `status ${shareDoAmigo.status}`,
    );

    if (ids.msg) {
      const msgDoAmigo = await rest(
        b.token,
        `mensagens?id=eq.${ids.msg}&select=texto`,
      );
      registrar(
        "amigo NÃO lê conversa de que não participa",
        "nada",
        nadaVeio(msgDoAmigo),
        `status ${msgDoAmigo.status}`,
      );
    }
  }

  // --- o bloqueado ---
  const bloqueio = await rest(a.token, "bloqueios", {
    method: "POST",
    body: JSON.stringify({ bloqueador: a.id, bloqueado: b.id }),
  });

  if (!bloqueio.ok) {
    pular(
      "o papel BLOQUEADO",
      `a conta A não conseguiu bloquear a B (status ${bloqueio.status}) — ` +
        "o bloqueio.sql rodou neste banco?",
    );
  } else {
    const enviou = await rest(b.token, "mensagens", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ para: a.id, texto: "de quem foi bloqueado" }),
    });
    const passou = !enviou.ok || !enviou.corpo?.[0]?.id;
    registrar(
      "bloqueado NÃO manda mensagem para quem bloqueou",
      "recusado",
      passou,
      `status ${enviou.status}`,
    );
    // Se passou apesar do bloqueio, a linha existe e precisa sair daqui.
    const vazada = enviou.corpo?.[0]?.id;
    if (vazada)
      await rest(b.token, `mensagens?id=eq.${vazada}`, { method: "DELETE" });

    const estante = await rest(
      b.token,
      `obras?user_id=eq.${a.id}&select=id&limit=1`,
    );
    registrar(
      "bloqueado NÃO lê a estante de quem bloqueou",
      "nada",
      nadaVeio(estante),
      `status ${estante.status}`,
    );

    await rest(
      a.token,
      `bloqueios?bloqueador=eq.${a.id}&bloqueado=eq.${b.id}`,
      { method: "DELETE" },
    );
  }

  if (amizadeId)
    await rest(a.token, `amizades?id=eq.${amizadeId}`, { method: "DELETE" });
}

// ---------- a revisão de 23/09/2026 ----------
// As portas que ela fechou, medidas pelo lado de quem TEM conta. Cada
// uma responde a um achado do docs/SECURITY-PRODUCTION-CHECKLIST.md.
async function sondarRevisao(b) {
  console.log("\n---------- 6) cache, catálogo, cortesia e Storage ----------");

  // `buscas` listável por qualquer conta: todos os termos procurados no
  // app. A leitura agora é só pela função, termo a termo.
  const lista = await rest(b.token, "buscas?select=termo&limit=5");
  registrar(
    "B lista os termos do cache de busca",
    "nada",
    nadaVeio(lista),
    Array.isArray(lista.corpo) && lista.corpo.length
      ? `${lista.corpo.length} termo(s) listado(s) — falta o buscas-so-pela-funcao.sql`
      : null,
  );

  // E o cache continua funcionando: fechar a tabela não pode fechar a
  // função. Lista vazia é resposta certa (ninguém procurou "xyz").
  const cache = await rest(b.token, "rpc/busca_em_cache", {
    method: "POST",
    body: JSON.stringify({ p_termo: "xyz", p_tipo: "manga" }),
  });
  registrar(
    "B consulta o cache pela busca_em_cache",
    "responde",
    cache.ok && Array.isArray(cache.corpo),
    cache.ok ? null : `respondeu ${cache.status}: o cache ficou inacessível`,
  );

  // ---------- a moldura se ganha, ou o painel cede ----------
  // `molduras-cedidas.sql`: nenhuma conta escreve ali pela API. Se esta
  // porta abrir, a linha nasce e B não consegue apagá-la (não há DELETE
  // para ninguém) — quem limpa é o editor do painel, e o detalhe diz o
  // que apagar.
  const cortesia = await rest(b.token, "molduras_cedidas", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ user_id: b.id, moldura: "sombra" }),
  });
  registrar(
    "B se dá uma moldura (molduras_cedidas)",
    "recusa",
    !cortesia.ok,
    cortesia.ok
      ? `a conta se deu a Sombra — apague no painel: delete from public.molduras_cedidas where user_id = '${b.id}'`
      : null,
  );

  // ---------- o catálogo só se escreve pelo servidor ----------
  // As duas funções da Edge Function `catalogo-verificado` são só da
  // `service_role`; as duas antigas saem do navegador no
  // catalogo-corte.sql. Os argumentos são os da assinatura de verdade
  // (senão o 404 passaria por "fechada", como já aconteceu aqui) e têm
  // um id fora do formato: se a porta estiver aberta, a função roda e
  // recusa o id SEM gravar nada — a sonda descobre sem sujar o catálogo.
  //
  // As duas antigas ficam VERMELHAS até o corte rodar em produção, e é o
  // certo: até lá o navegador ainda escreve no catálogo. O corte só vem
  // depois de publicar a Edge Function e o app (ver o checklist).
  const ZERO = "00000000-0000-0000-0000-000000000000";
  const portasDoCatalogo = [
    [
      "registrar_catalogo_verificado",
      {
        p_usuario: b.id,
        p_fonte: "anilist",
        p_tipo: "manga",
        p_ids: { anilist: "abc" },
        p_titulo: "sonda",
      },
      "B grava no catálogo pela função do servidor",
      "a função do servidor está aberta ao navegador — rode o catalogo-verificado.sql de novo",
    ],
    [
      "preparar_consulta_catalogo",
      { p_usuario: b.id, p_fonte: "anilist", p_tipo: "manga", p_id: "abc" },
      "B chama a preparação de consulta do servidor",
      "a função do servidor está aberta ao navegador — rode o catalogo-verificado.sql de novo",
    ],
    [
      "vincular_midia",
      { p_ids: { anilist: "abc" }, p_tipo: "manga", p_titulo: "sonda" },
      "B grava no catálogo pela vincular_midia (porta antiga)",
      "falta o catalogo-corte.sql (só depois de publicar a Edge Function e o app)",
    ],
    [
      "registrar_total",
      { p_midia: ZERO, p_total: 1 },
      "B vota no total pela registrar_total (porta antiga)",
      "falta o catalogo-corte.sql (só depois de publicar a Edge Function e o app)",
    ],
  ];
  for (const [nome, args, rotulo, dica] of portasDoCatalogo) {
    const r = await rest(b.token, `rpc/${nome}`, {
      method: "POST",
      body: JSON.stringify(args),
    });
    const inexistente = r.status === 404;
    const fechada = r.status === 401 || r.status === 403;
    registrar(
      rotulo,
      "recusa",
      fechada || inexistente,
      inexistente
        ? "(função não existe neste banco)"
        : fechada
          ? null
          : `respondeu ${r.status} — ${dica}`,
    );
  }

  // A telemetria do catálogo ("o que as pessoas procuram") saiu da API.
  const telemetria = await rest(b.token, "midias?select=vezes_buscada&limit=1");
  registrar(
    "B lê a telemetria de busca do catálogo",
    "recusa",
    !telemetria.ok,
    telemetria.ok ? "vezes_buscada ainda sai pela API" : null,
  );

  // Balde público serve a imagem pela URL sem olhar a RLS; LISTAR o
  // balde é outra coisa, e o visitante não pode.
  let listagem;
  try {
    const r = await fetch(`${URL_BASE}/storage/v1/object/list/capas`, {
      method: "POST",
      headers: cabecalhos(null),
      body: JSON.stringify({ prefix: "", limit: 5 }),
    });
    const texto = await r.text();
    let corpo = texto;
    try {
      corpo = texto ? JSON.parse(texto) : null;
    } catch {
      /* texto cru */
    }
    listagem = { ok: r.ok, status: r.status, corpo };
  } catch (e) {
    listagem = null;
  }
  if (!listagem) {
    pular("anon lista o balde de capas", "o Storage não respondeu");
  } else {
    registrar(
      "anon lista o balde de capas",
      "nada",
      nadaVeio(listagem),
      Array.isArray(listagem.corpo) && listagem.corpo.length
        ? `${listagem.corpo.length} item(ns) listado(s) — falta o storage-sem-listagem.sql`
        : null,
    );
  }
}

async function limpar(a, ids) {
  if (ids.obra)
    await rest(a.token, `obras?id=eq.${ids.obra}`, { method: "DELETE" });
  if (ids.msg)
    await rest(a.token, `mensagens?id=eq.${ids.msg}`, { method: "DELETE" });
}

// ============================================================
const a = await entrar(CONTAS.a);
const b = await entrar(CONTAS.b);
if (a.id === b.id) {
  console.error("As duas contas são a MESMA. A sonda não mede nada assim.");
  process.exit(2);
}
console.log(`conta A: ${a.id}\nconta B: ${b.id}`);

await sondarVisitante();
const ids = await sondarEntreContas(a, b);
await sondarLinkPublico(a);
await sondarFuncoes();
await sondarPapeis(a, b, ids);
await sondarRevisao(b);
await limpar(a, ids);

const abertas = achados.filter((x) => !x.passou);
console.log(`\n============================================================`);
console.log(
  `${achados.length} sondas · ${abertas.length} porta(s) aberta(s)` +
    (pulados.length ? ` · ${pulados.length} não medida(s)` : ""),
);
if (abertas.length) {
  for (const x of abertas)
    console.log(`  ABRE  ${x.sonda} — esperado: ${x.esperado}`);
  console.log(
    "\nCada linha acima é algo que um estranho com a chave `anon` consegue fazer.",
  );
}
// Sempre listadas, mesmo com tudo verde: é a parte do relatório que diz
// o que ele NÃO cobre, e essa é a primeira que some quando ninguém olha.
if (pulados.length) {
  console.log(
    "\nNão medidas (não são portas abertas — são perguntas que ficaram sem resposta):",
  );
  for (const x of pulados) console.log(`  pulou  ${x.sonda}`);
}
console.log(
  "As duas contas da sonda continuam no Auth: apague-as à mão no painel.",
);
process.exit(abertas.length ? 1 : 0);
