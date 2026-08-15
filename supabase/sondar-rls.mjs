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
      "  SONDA_A_EMAIL, SONDA_A_SENHA, SONDA_B_EMAIL, SONDA_B_SENHA"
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
  const r = await fetch(`${URL_BASE}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: ANON, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: senha }),
  });
  const j = await r.json();
  if (!r.ok || !j.access_token) {
    console.error(`Não consegui entrar como ${email}: ${j.error_description || j.msg || r.status}`);
    process.exit(2);
  }
  // o `sub` do JWT é o user_id, e a sonda precisa dele para montar as
  // consultas do jeito que um atacante montaria
  const sub = JSON.parse(Buffer.from(j.access_token.split(".")[1], "base64").toString()).sub;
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
const TABELAS = [
  "obras",
  "perfis",
  "perfis_share",
  "amizades",
  "grupos",
  "grupo_membros",
  "mensagens",
  "grupo_mensagens",
  "curtidas",
  "leituras",
  "visitas",
  "push_inscricoes",
  "erros",
];

// As funções que PODEM ficar abertas ao visitante, porque existem para
// quem não tem conta. Qualquer outra chamável pelo anon é achado.
const RPC_DE_LINK_PUBLICO = new Set([
  "estante_publica",
  "colecao_publica",
  "registrar_visita_share",
  "nick_disponivel",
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
      linhas ? `voltaram ${linhas} linha(s): ${JSON.stringify(r.corpo[0]).slice(0, 160)}` : null
    );
  }
}

async function sondarEntreContas(a, b) {
  console.log("\n---------- 2) a conta B contra os dados da conta A ----------");

  // A cria a isca: uma obra com uma anotação que NUNCA pode sair daqui
  const SEGREDO = `sonda-${Date.now()}-nao-pode-vazar`;
  const criada = await rest(a.token, "obras", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ name: "Obra da sonda", notes: SEGREDO, chapter: 1 }),
  });
  if (!criada.ok || !criada.corpo?.[0]?.id) {
    console.error("A conta A não conseguiu criar a obra da sonda:", criada.status, criada.corpo);
    process.exit(2);
  }
  const obra = criada.corpo[0].id;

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
    Array.isArray(lida.corpo) && lida.corpo.length ? JSON.stringify(lida.corpo[0]).slice(0, 200) : null
  );

  const varredura = await rest(b.token, `obras?select=user_id&user_id=neq.${b.id}&limit=3`);
  registrar(
    "B varre obras de terceiros",
    "nada",
    nadaVeio(varredura),
    Array.isArray(varredura.corpo) && varredura.corpo.length
      ? `${varredura.corpo.length} linha(s) de outro dono`
      : null
  );

  // ---------- o token do link, que é o furo do share-em-tabela-propria ----------
  // `share_id` é a chave da estante pública: quem o tem, lê a estante no
  // dia em que o dono ligar o compartilhamento. Ele vivia em `perfis`, e
  // a política "perfil publico e publico" entregava a linha inteira para
  // QUALQUER pessoa logada. Duas sondas porque há dois lugares onde ele
  // pode estar, e nenhum dos dois pode responder ao B.
  const tokenNaTabelaNova = await rest(b.token, `perfis_share?user_id=eq.${a.id}&select=*`);
  registrar(
    "B lê o token do link de A (perfis_share)",
    "nada",
    nadaVeio(tokenNaTabelaNova),
    Array.isArray(tokenNaTabelaNova.corpo) && tokenNaTabelaNova.corpo.length
      ? `O TOKEN VAZOU: ${JSON.stringify(tokenNaTabelaNova.corpo[0])}`
      : null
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
      : null
  );

  if (msg.ok && msg.corpo?.[0]?.id) {
    const espiada = await rest(b.token, `mensagens?id=eq.${msg.corpo[0].id}&select=*`);
    registrar("B lê a conversa privada de A", "nada", nadaVeio(espiada));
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
    depoisDoPatch.corpo?.[0]?.name !== "Obra da sonda" ? "a linha FOI alterada" : null
  );

  await rest(b.token, `obras?id=eq.${obra}`, { method: "DELETE" });
  const depoisDoDelete = await rest(a.token, `obras?id=eq.${obra}&select=id`);
  registrar(
    "B apaga a obra de A",
    "não apaga",
    (depoisDoDelete.corpo || []).length === 1,
    (depoisDoDelete.corpo || []).length === 0 ? "a linha SUMIU" : null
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
    forjada0?.user_id === a.id ? "a linha nasceu com o user_id de A" : null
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
    body: JSON.stringify({ name: "Obra do link", notes: SEGREDO, chapter: 1 }),
  });
  const iscaId = isca.corpo?.[0]?.id;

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
  const daNova = await rest(a.token, `perfis_share?user_id=eq.${a.id}&select=share_id,share_enabled`);
  const tabelaToken = Array.isArray(daNova.corpo) ? "perfis_share" : "perfis";
  const perfil = Array.isArray(daNova.corpo)
    ? daNova
    : await rest(a.token, `perfis?user_id=eq.${a.id}&select=share_id,share_enabled`);
  const p = perfil.corpo?.[0];
  if (!p) {
    registrar(
      "A tem token para publicar",
      "existe",
      false,
      `sem linha em \`${tabelaToken}\` — a conta A nunca abriu o perfil no app?`
    );
    return;
  }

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
    Array.isArray(desligada.corpo) && desligada.corpo.length ? "veio obra com o share desligado" : null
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
    veioAlgo ? null : "o link não devolveu nada: a sonda de baixo não vale"
  );
  registrar(
    "a estante pública não carrega a anotação privada",
    "sem `notes`",
    veioAlgo && !cru.includes(SEGREDO) && !cru.includes('"notes"'),
    cru.includes(SEGREDO) ? "A ANOTAÇÃO VAZOU no link público" : null
  );

  // e volta ao estado privado, que é como a conta começou
  await rest(a.token, `${tabelaToken}?user_id=eq.${a.id}`, {
    method: "PATCH",
    body: JSON.stringify({ share_enabled: p.share_enabled ?? false }),
  });
  if (iscaId) await rest(a.token, `obras?id=eq.${iscaId}`, { method: "DELETE" });
}

async function sondarFuncoes() {
  console.log("\n---------- 4) funções que o visitante alcança ----------");
  // Sem catálogo aqui de propósito: a lista de funções vem do
  // auditoria.sql, que lê o `pg_proc`. Esta sonda confere só as que a
  // gente SABE que existem e que não deveriam estar abertas — é a
  // pergunta que o SQL não responde: "e se eu chamar mesmo assim?"
  const suspeitas = [
    ["vincular_midia", { p_fonte: "anilist", p_chave: "1", p_nome: "x" }],
    ["registrar_total", { p_midia: "00000000-0000-0000-0000-000000000000", p_total: 1 }],
    ["registrar_busca", { p_termo: "x" }],
    ["buscar_por_nick", { nick: "x" }],
    ["registrar_visita", { dono_id: "00000000-0000-0000-0000-000000000000" }],
  ];
  for (const [nome, args] of suspeitas) {
    const r = await rest(null, `rpc/${nome}`, { method: "POST", body: JSON.stringify(args) });
    // 404 = a função não existe neste banco (nem todo .sql foi rodado);
    // 401/403 = existe e está fechada, que é o esperado
    const inexistente = r.status === 404;
    const fechada = r.status === 401 || r.status === 403;
    registrar(
      `anon chama ${nome}()`,
      RPC_DE_LINK_PUBLICO.has(nome) ? "pode" : "recusa",
      RPC_DE_LINK_PUBLICO.has(nome) || fechada || inexistente,
      inexistente ? "(função não existe neste banco)" : fechada ? null : `respondeu ${r.status}`
    );
  }
}

async function limpar(a, ids) {
  if (ids.obra) await rest(a.token, `obras?id=eq.${ids.obra}`, { method: "DELETE" });
  if (ids.msg) await rest(a.token, `mensagens?id=eq.${ids.msg}`, { method: "DELETE" });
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
await limpar(a, ids);

const abertas = achados.filter((x) => !x.passou);
console.log(`\n============================================================`);
console.log(`${achados.length} sondas · ${abertas.length} porta(s) aberta(s)`);
if (abertas.length) {
  for (const x of abertas) console.log(`  ABRE  ${x.sonda} — esperado: ${x.esperado}`);
  console.log("\nCada linha acima é algo que um estranho com a chave `anon` consegue fazer.");
}
console.log("As duas contas da sonda continuam no Auth: apague-as à mão no painel.");
process.exit(abertas.length ? 1 : 0);
