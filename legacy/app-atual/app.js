/* =================================================================
   CONFIGURAÇÃO — chaves do projeto Supabase
   Ficam em branco no repositório de propósito: este código é só
   consulta, e com a chave real ele escrevia no banco de produção.
   Para rodar, cole a "Project URL" e a chave "anon/public" (NUNCA a
   service_role) de um projeto de TESTE. Ver legacy/README.md.
   ================================================================= */
const SUPABASE_URL = "COLE_AQUI_A_PROJECT_URL";
const SUPABASE_ANON_KEY = "COLE_AQUI_A_CHAVE_ANON";
/* ================================================================= */

const STATUS = {
  lendo: { label: "Lendo" },
  comecar: { label: "Começar" },
  finalizado: { label: "Finalizado" },
};
// tipos de mídia — cada um adapta o vocabulário (capítulo/episódio/página)
const TIPOS = {
  manga:  { label: "Mangá/Manhwa", emoji: "📚", icone: "<svg viewBox=\"0 0 24 24\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"><path d=\"M4 19.5A2.5 2.5 0 0 1 6.5 17H20\"/><path d=\"M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z\"/></svg>", unidade: "cap.", unidadeLonga: "Capítulo", temporadas: false, verbo: "Lendo" },
  serie:  { label: "Série/TV",     emoji: "📺", icone: "<svg viewBox=\"0 0 24 24\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"><rect x=\"2\" y=\"7\" width=\"20\" height=\"14\" rx=\"2\"/><path d=\"m17 2-5 5-5-5\"/></svg>", unidade: "ep.",  unidadeLonga: "Episódio", temporadas: true,  verbo: "Vendo" },
  dorama: { label: "Dorama",       emoji: "🎭", icone: "<svg viewBox=\"0 0 24 24\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"><path d=\"M5 3h14v8a7 7 0 0 1-14 0z\"/><path d=\"M9 8h.01\"/><path d=\"M15 8h.01\"/><path d=\"M9.5 12.5a3.5 3.5 0 0 0 5 0\"/><path d=\"M12 18v3\"/></svg>", unidade: "ep.",  unidadeLonga: "Episódio", temporadas: true,  verbo: "Vendo" },
  anime:  { label: "Anime",        emoji: "🌸", icone: "<svg viewBox=\"0 0 24 24\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M12 16.5A4.5 4.5 0 1 1 7.5 12 4.5 4.5 0 1 1 12 7.5a4.5 4.5 0 1 1 4.5 4.5 4.5 4.5 0 1 1-4.5 4.5\"/></svg>", unidade: "ep.",  unidadeLonga: "Episódio", temporadas: true,  verbo: "Vendo" },
  filme:  { label: "Filme",        emoji: "🎬", icone: "<svg viewBox=\"0 0 24 24\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"><path d=\"M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z\"/><path d=\"M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3z\"/><path d=\"m6.2 5.3 3.1 3.9\"/><path d=\"m12.4 3.4 3.1 4\"/></svg>", unidade: "min",  unidadeLonga: "Minuto", temporadas: false, verbo: "Vendo", minutos: true },
  livro:  { label: "Livro",        emoji: "📖", icone: "<svg viewBox=\"0 0 24 24\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"><path d=\"M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z\"/><path d=\"M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z\"/></svg>", unidade: "cap.", unidadeLonga: "Capítulo", temporadas: false, verbo: "Lendo" },
};
const tipoDe = (it) => TIPOS[it && it.tipo] || TIPOS.manga;
// rótulo do status "lendo" muda conforme o tipo (Lendo p/ mangá/livro, Vendo p/ vídeo)
const statusLabel = (it, k) => {
  if (k === "lendo") return tipoDe(it).verbo || "Lendo";
  return STATUS[k] ? STATUS[k].label : k;
};
let navSecao = "lib"; // "lib" ou "social" — controla o que o topo mostra no celular
const TABS = [
  { id: "todos", label: "Todos", group: "lib" },
  { id: "lendo", label: "Lendo", group: "lib" },
  { id: "comecar", label: "Começar", group: "lib" },
  { id: "finalizado", label: "Finalizados", group: "lib" },
  { id: "favoritos", label: "★ Favoritos", group: "lib" },
  { id: "amigos", label: "<svg viewBox=\"0 0 24 24\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"><path d=\"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2\"/><circle cx=\"9\" cy=\"7\" r=\"4\"/><path d=\"M22 21v-2a4 4 0 0 0-3-3.87\"/><path d=\"M16 3.13a4 4 0 0 1 0 7.75\"/></svg> Amigos", group: "social" },
  { id: "grupos", label: "<svg viewBox=\"0 0 24 24\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"><circle cx=\"12\" cy=\"6\" r=\"2.6\"/><circle cx=\"5\" cy=\"9\" r=\"2.2\"/><circle cx=\"19\" cy=\"9\" r=\"2.2\"/><path d=\"M7.5 21v-1a4.5 4.5 0 0 1 9 0v1\"/><path d=\"M1.5 17.5V17a3.5 3.5 0 0 1 4.6-3.3\"/><path d=\"M22.5 17.5V17a3.5 3.5 0 0 0-4.6-3.3\"/></svg> Grupos", group: "social" },
  { id: "trilha", label: "<svg viewBox=\"0 0 24 24\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"><circle cx=\"6\" cy=\"19\" r=\"3\"/><path d=\"M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15\"/><circle cx=\"18\" cy=\"5\" r=\"3\"/></svg> Trilha", group: "social" },
];
const EMPTY_COPY = {
  todos: ["Estante vazia.", "Toque em + para adicionar mangá, série, dorama, anime, filme ou livro.", "(⊙_⊙)"],
  lendo: ["Nada em leitura por aqui.", "Adicione a obra que você está acompanhando agora.", "(＞﹏＜)"],
  comecar: ["Sua fila está vazia.", "Salve aqui os títulos que você quer começar depois.", "(・_・;)"],
  finalizado: ["Nenhuma obra finalizada ainda.", "Quando terminar uma leitura, mova ela para cá.", "(￣^￣)ゞ"],
  favoritos: ["Nenhum favorito marcado.", "Toque na ★ de qualquer obra para destacá-la aqui.", "(☆ω☆)"],
};

// ---------- estado ----------
let sb = null;
let user = null;
let items = [];
let readOnly = false;
let tab = ["todos", "lendo", "comecar", "finalizado", "favoritos", "amigos", "grupos", "trilha"].includes(localStorage.getItem("estante:tab"))
  ? localStorage.getItem("estante:tab") : "lendo";
let viewMode = ["lista", "grade", "compacto"].includes(localStorage.getItem("estante:view"))
  ? localStorage.getItem("estante:view") : "lista";
let filtroTipo = localStorage.getItem("estante:filtro-tipo") || "";
let sortMode = ["recent", "az", "chapter", "rating", "behind"].includes(localStorage.getItem("estante:sort"))
  ? localStorage.getItem("estante:sort") : "recent";
let query = "";
let activeTag = null;
let activeSerie = null;
let activeAmigo = null;      // {id, nome} — estante do amigo aberta
let amigoObras = [];
let conexoes = [];           // linhas de amizades
let nomesConexoes = {};      // user_id -> display_name
let curtidasMap = {};        // obra_id -> { n, eu }
let chatCom = null;          // {id, nome} — chat aberto
let naoLidas = new Set();    // amigos com mensagem não lida
let ultAtividade = {};       // uid -> última obra mexida
let trilhaCache = { dados: [], quando: 0, carregando: false };
let grupos = [];             // grupos do usuário
let membrosCache = {};       // grupo_id -> [{user_id, nome}]
let grupoChatAberto = null;  // grupo aberto no chat
let grupoParaConvidar = null;
let editingId = null;
let formStatus = "lendo";
let formFav = false;
let formRating = null;
let formPub = "lancamento";
let formTipo = "manga";
let confirmDeleteId = null;
let confirmTimer = null;
let toastTimer = null;
let channel = null;
let perfil = null;

// ---------- helpers ----------
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const normalizeLink = (raw) => {
  const v = (raw || "").trim();
  if (!v) return "";
  return /^https?:\/\//i.test(v) ? v : "https://" + v;
};
const hostOf = (url) => {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
};
const fmtChap = (n) => (n === null || n === undefined || isNaN(n)) ? "0" : String(Number(n));
const urlValida = (u) => {
  try {
    const h = new URL(u).hostname;
    return /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(h);
  } catch { return false; }
};
const validarCapa = (url) => new Promise((res) => {
  const img = new Image();
  const timer = setTimeout(() => res({ ok: false, motivo: "a imagem não carregou" }), 7000);
  img.onload = () => {
    clearTimeout(timer);
    if (img.naturalWidth < 80 || img.naturalHeight < 100)
      res({ ok: false, motivo: `resolução muito baixa (${img.naturalWidth}×${img.naturalHeight}, mínimo 80×100)` });
    else res({ ok: true });
  };
  img.onerror = () => { clearTimeout(timer); res({ ok: false, motivo: "a imagem não carregou" }); };
  img.src = url;
});
const parseNum = (v) => {
  const n = parseFloat(String(v ?? "").replace(",", "."));
  return isNaN(n) ? null : Math.min(99999, Math.max(0, n));
};
const parseTags = (v) => {
  const set = new Set(
    String(v || "").split(",")
      .map((t) => t.trim().toLowerCase().replace(/^#/, "").slice(0, 20))
      .filter(Boolean)
  );
  return [...set].slice(0, 8);
};
const combinaBusca = (it, q) =>
  it.name.toLowerCase().includes(q) ||
  (it.serie || "").toLowerCase().includes(q) ||
  (it.tags || []).some((t) => t.includes(q));

const tempoRel = (iso) => {
  if (!iso) return "";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "agora";
  const m = Math.floor(s / 60);
  if (m < 60) return `há ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.floor(h / 24);
  if (d < 30) return `há ${d} d`;
  const mo = Math.floor(d / 30);
  if (mo < 12) return mo === 1 ? "há 1 mês" : `há ${mo} meses`;
  const a = Math.floor(mo / 12);
  return a === 1 ? "há 1 ano" : `há ${a} anos`;
};
const weekStart = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); // segunda-feira
  return x;
};
const skeletonHTML = (n = 3) => Array.from({ length: n }, () => '<div class="skel"></div>').join("");
function fecharComCliqueFora(el, fechar) {
  let desceuNoFundo = false;
  el.addEventListener("mousedown", (e) => { desceuNoFundo = e.target === el; });
  el.addEventListener("click", (e) => {
    if (e.target === el && desceuNoFundo) fechar();
    desceuNoFundo = false;
  });

  // gesto: arrastar o sheet pra baixo fecha (só no celular)
  const modal = el.querySelector(".modal");
  if (!modal) return;
  let startY = 0, dragging = false, delta = 0;
  const ehCelular = () => window.matchMedia("(max-width: 559px)").matches;
  modal.addEventListener("touchstart", (e) => {
    if (!ehCelular()) return;
    // só inicia o arraste se estiver no topo do conteúdo (pra não brigar com o scroll)
    if (modal.scrollTop > 0) return;
    startY = e.touches[0].clientY;
    dragging = true;
    delta = 0;
    modal.style.transition = "none";
  }, { passive: true });
  modal.addEventListener("touchmove", (e) => {
    if (!dragging) return;
    delta = e.touches[0].clientY - startY;
    if (delta > 0) modal.style.transform = `translateY(${delta}px)`;
  }, { passive: true });
  modal.addEventListener("touchend", () => {
    if (!dragging) return;
    dragging = false;
    modal.style.transition = "";
    modal.style.transform = "";
    if (delta > 110) fechar(); // arrastou o suficiente = fecha
  });
}
const showToast = (msg) => {
  const t = $("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add("hidden"), 3200);
};

// toast especial com botão "Desfazer" — usado na exclusão de obra
const showToastDesfazer = (msg, aoDesfazer, ms = 5000) => {
  const t = $("toast");
  t.innerHTML = "";
  const span = document.createElement("span");
  span.textContent = msg;
  const btn = document.createElement("button");
  btn.className = "toast-desfazer";
  btn.textContent = "Desfazer";
  btn.addEventListener("click", () => {
    clearTimeout(toastTimer);
    t.classList.add("hidden");
    aoDesfazer();
  });
  t.append(span, btn);
  t.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add("hidden"), ms);
};
const showView = (name) => {
  ["setup-view", "auth-view", "app-view"].forEach((v) =>
    $(v).classList.toggle("hidden", v !== name + "-view"));
};
function displayName(u) {
  return (u && u.user_metadata && u.user_metadata.display_name) ||
    (u && u.email ? u.email.split("@")[0] : "");
}

// ---------- inicialização ----------
window.addEventListener("DOMContentLoaded", async () => {
  if (SUPABASE_URL.startsWith("COLE_AQUI") || SUPABASE_ANON_KEY.startsWith("COLE_AQUI")) {
    showView("setup");
    return;
  }
  sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  buildTabs();
  { const t0 = TABS.find((x) => x.id === tab); navSecao = (t0 && t0.group === "social") ? "social" : "lib"; aplicarNavSecao(); }
  buildTipoChips();
  buildStatusChips();
  buildRatingChips();
  bindApp();

  // Modo estante pública (?share=...)
  const shareId = new URLSearchParams(location.search).get("share");
  if (shareId) {
    readOnly = true;
    document.body.classList.add("readonly");
    await enterPublic(shareId);
    return;
  }

  bindAuth();

  const { data } = await sb.auth.getSession();
  if (data.session) {
    user = data.session.user;
    await Promise.resolve();
    enterApp();
  } else {
    showView("auth");
  }

  sb.auth.onAuthStateChange((_event, session) => {
    if (_event === "PASSWORD_RECOVERY") $("recovery-overlay").classList.remove("hidden");
    if (session && !user) {
      user = session.user;
      enterApp();
    }
    if (!session) {
      user = null;
      items = [];
      stopRealtime();
      const m = $("auth-msg");
      if (m) { m.textContent = ""; m.className = "auth-msg"; }
      $("btn-auth-submit").disabled = false;
      showView("auth");
    }
  });
});

// ---------- estante pública ----------
async function enterPublic(shareId) {
  showView("app");
  $("user-badge-label").textContent = "Estante de";
  $("user-name").textContent = "…";
  $("btn-make-own").classList.remove("hidden");
  $("btn-make-own").href = location.pathname;
  $("list").innerHTML = skeletonHTML(3);

  sb.rpc("registrar_visita_share", { share: shareId }).then(() => {}, () => {});
  const { data, error } = await sb.rpc("estante_publica", { share: shareId });
  if (error || !data || data.length === 0) {
    $("user-name").textContent = "???";
    $("stats").textContent = "";
    $("list").innerHTML = `<div class="empty">
      <div class="big display">Estante não encontrada</div>
      <p>O link pode estar errado, a estante foi desativada ou ainda está vazia.</p>
    </div>`;
    return;
  }
  items = data;
  $("user-name").textContent = data[0].dono || "Leitor";
  render();
  renderTagbar();
}

// ---------- autenticação ----------
function bindAuth() {
  const msg = $("auth-msg");
  const setMsg = (text, kind) => {
    msg.textContent = text;
    msg.className = "auth-msg" + (kind ? " " + kind : "");
  };

  let authMode = "login"; // "login" | "signup"

  const applyAuthMode = () => {
    const isLogin = authMode === "login";
    $("auth-title").textContent = isLogin ? "Entrar" : "Criar conta";
    $("auth-sub").textContent = isLogin
      ? "Sua estante te acompanha em qualquer dispositivo."
      : "Leva menos de um minuto. Escolha um @nick para os amigos te acharem.";
    $("auth-name-field").classList.toggle("hidden", isLogin);
    $("auth-nick-field").classList.toggle("hidden", isLogin);
    $("btn-auth-submit").textContent = isLogin ? "Entrar" : "Criar conta";
    $("auth-switch-text").textContent = isLogin ? "Não tem conta?" : "Já tem conta?";
    $("auth-toggle").textContent = isLogin ? "Criar conta" : "Entrar";
    $("auth-pass").autocomplete = isLogin ? "current-password" : "new-password";
    setMsg("");
  };

  $("auth-toggle").addEventListener("click", () => {
    authMode = authMode === "login" ? "signup" : "login";
    applyAuthMode();
  });
  $("auth-nick").addEventListener("input", (e) => { e.target.value = limparNick(e.target.value); });
  applyAuthMode();

  $("auth-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = $("auth-email").value.trim();
    const password = $("auth-pass").value;
    const btn = $("btn-auth-submit");

    if (authMode === "login") {
      setMsg("Entrando…");
      btn.disabled = true;
      const { error } = await sb.auth.signInWithPassword({ email, password });
      btn.disabled = false;
      if (error) {
        if (/confirm/i.test(error.message)) setMsg("Confirme seu email antes de entrar (verifique a caixa de entrada).", "err");
        else if (/invalid/i.test(error.message)) setMsg("Email ou senha incorretos.", "err");
        else setMsg(error.message, "err");
      }
    } else {
      const name = $("auth-name").value.trim();
      const nick = limparNick($("auth-nick").value);
      if (password.length < 6) {
        setMsg("A senha precisa ter pelo menos 6 caracteres.", "err");
        return;
      }
      if (nick && nick.length < 3) {
        setMsg("O @nick precisa ter ao menos 3 caracteres.", "err");
        return;
      }
      setMsg("Criando conta…");
      btn.disabled = true;
      const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: { data: { display_name: name || email.split("@")[0] } },
      });
      btn.disabled = false;
      if (error) {
        if (/already registered/i.test(error.message)) setMsg("Esse email já tem conta. Tente entrar.", "err");
        else setMsg(error.message, "err");
        return;
      }
      // guarda o nick escolhido para gravar no perfil assim que logar
      if (nick) sessionStorage.setItem("estante:nick-novo", nick);
      if (data.session) setMsg("Conta criada!", "ok");
      else setMsg("Conta criada! Verifique seu email para confirmar.", "ok");
    }
  });

  $("btn-logout").addEventListener("click", () => sb.auth.signOut());
  $("btn-logout-perfil").addEventListener("click", () => sb.auth.signOut());

  // ---------- esqueci minha senha ----------
  $("btn-esqueci").addEventListener("click", async () => {
    const email = $("auth-email").value.trim();
    if (!email) { setMsg("Digite seu email no campo acima e toque de novo.", "err"); return; }
    $("btn-esqueci").disabled = true;
    const { error } = await sb.auth.resetPasswordForEmail(email, {
      redirectTo: location.origin + location.pathname,
    });
    $("btn-esqueci").disabled = false;
    if (error) setMsg(/rate limit/i.test(error.message) ? "Muitos emails enviados — espere um pouco." : error.message, "err");
    else setMsg("Enviamos um link de recuperação — confira o email (e o spam).", "ok");
  });

  // ---------- definir nova senha vindo do link ----------
  $("btn-recovery-save").addEventListener("click", async () => {
    const p1 = $("r-pass").value, p2 = $("r-pass2").value;
    if (p1.length < 6) { showToast("A senha precisa ter pelo menos 6 caracteres."); return; }
    if (p1 !== p2) { showToast("As senhas não conferem."); return; }
    $("btn-recovery-save").disabled = true;
    const { error } = await sb.auth.updateUser({ password: p1 });
    $("btn-recovery-save").disabled = false;
    if (error) { showToast("Erro: " + error.message); return; }
    $("recovery-overlay").classList.add("hidden");
    showToast("Senha alterada! 🔑");
  });

  // ---------- perfil ----------
  $("btn-profile").addEventListener("click", async () => {
    $("p-name").value = displayName(user);
    $("p-email").value = user.email || "";
    $("p-pass").value = "";
    $("p-pass2").value = "";
    $("profile-overlay").classList.remove("hidden");
    atualizarBotaoTema();
    // carrega estado da estante pública
    $("p-share-toggle").textContent = "Carregando…";
    // FILTRA pelo próprio usuário — sem isso, .maybeSingle() falha quando há vários perfis
    const { data } = await sb.from("perfis").select("*").eq("user_id", user.id).maybeSingle();
    perfil = data || null;
    $("p-nick").value = (perfil && perfil.username) || "";
    refreshShareUI();
  });
  $("p-nick").addEventListener("input", (e) => { e.target.value = limparNick(e.target.value); });
  $("btn-profile-cancel").addEventListener("click", () =>
    $("profile-overlay").classList.add("hidden"));
  fecharComCliqueFora($("profile-overlay"), () => $("profile-overlay").classList.add("hidden"));

  // ---------- tema claro/escuro ----------
  function temaAtual() {
    const manual = document.documentElement.getAttribute("data-theme");
    if (manual === "dark" || manual === "light") return manual;
    return (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) ? "dark" : "light";
  }
  function atualizarBotaoTema() {
    $("p-theme-toggle").textContent = temaAtual() === "dark" ? "☀️ Modo claro" : "🌙 Modo escuro";
  }
  $("p-theme-toggle").addEventListener("click", () => {
    const novo = temaAtual() === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", novo);
    try { localStorage.setItem("me-theme", novo); } catch (e) {}
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", novo === "dark" ? "#16130F" : "#F4EDDF");
    atualizarBotaoTema();
  });


  $("p-share-toggle").addEventListener("click", async () => {
    $("p-share-toggle").disabled = true;
    // lê o perfil atual para preservar username/display_name ao alternar
    const { data: atual } = await sb.from("perfis").select("*").eq("user_id", user.id).maybeSingle();
    const enabling = !(atual && atual.share_enabled);
    const { data, error } = await sb
      .from("perfis")
      .upsert({ ...(atual || {}), user_id: user.id, share_enabled: enabling }, { onConflict: "user_id" })
      .select()
      .single();
    $("p-share-toggle").disabled = false;
    if (error) { showToast("Erro ao alterar a estante pública."); return; }
    perfil = data;
    refreshShareUI();
    showToast(enabling ? "Estante pública ativada!" : "Estante pública desativada.");
  });

  // ---------- Backup: exportar / importar ----------
  function exportarDados() {
    if (!items || items.length === 0) { showToast("Nada para exportar ainda."); return; }
    // limpa campos internos, mantém só o conteúdo da obra
    const limpo = items.map((it) => {
      const { id, user_id, share_id, created_at, updated_at, compartilhada_de, ...resto } = it;
      return resto;
    });
    const backup = {
      app: "Minha Estante",
      versao: 1,
      exportado_em: new Date().toISOString(),
      total: limpo.length,
      obras: limpo,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const data = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `minha-estante-${data}.json`;
    a.click();
    URL.revokeObjectURL(url);
    localStorage.setItem("achv:backup", "1");
    showToast(`Exportadas ${limpo.length} obras.`);
  }

  async function importarDados(file) {
    try {
      const texto = await file.text();
      const dados = JSON.parse(texto);
      const lista = Array.isArray(dados) ? dados : dados.obras;
      if (!Array.isArray(lista) || lista.length === 0) {
        showToast("Arquivo sem obras válidas."); return;
      }
      // evita duplicar: pula obras com nome que já existe (ignora maiúsculas)
      const existentes = new Set(items.map((it) => (it.name || "").toLowerCase().trim()));
      const novas = lista.filter((o) => o.name && !existentes.has(o.name.toLowerCase().trim()));
      if (novas.length === 0) { showToast("Todas as obras do arquivo já estão na estante."); return; }

      let ok = 0;
      for (const o of novas) {
        const { id, user_id, share_id, created_at, updated_at, compartilhada_de, ...resto } = o;
        const inserida = await dbInsert({ ...resto, user_id: user.id });
        if (inserida) ok++;
      }
      await fetchItems();
      render();
      renderTagbar();
      showToast(`Importadas ${ok} obras novas.`);
    } catch (e) {
      showToast("Arquivo inválido ou corrompido.");
    }
  }

  $("btn-exportar").addEventListener("click", exportarDados);
  $("btn-importar").addEventListener("click", () => $("import-file").click());
  $("import-file").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (file) importarDados(file);
    e.target.value = ""; // permite reimportar o mesmo arquivo
  });

  $("btn-copy-share").addEventListener("click", async () => {
    const link = $("share-link").value;
    try {
      await navigator.clipboard.writeText(link);
      showToast("Link copiado!");
    } catch {
      $("share-link").select();
      showToast("Não deu para copiar automático — segure e copie o texto.");
    }
  });

  $("btn-profile-save").addEventListener("click", async () => {
    const name = $("p-name").value.trim();
    const pass = $("p-pass").value;
    const pass2 = $("p-pass2").value;

    if (!name) { showToast("O nome de usuário não pode ficar vazio."); return; }
    if (pass || pass2) {
      if (pass.length < 6) { showToast("A nova senha precisa ter pelo menos 6 caracteres."); return; }
      if (pass !== pass2) { showToast("As senhas não conferem."); return; }
      const atual = $("p-atual").value;
      if (!atual) { showToast("Digite a senha atual para confirmar a troca."); return; }
      const { error: eAtual } = await sb.auth.signInWithPassword({ email: user.email, password: atual });
      if (eAtual) { showToast("Senha atual incorreta."); return; }
    }

    $("btn-profile-save").disabled = true;
    const payload = { data: { display_name: name } };
    if (pass) payload.password = pass;

    const { data, error } = await sb.auth.updateUser(payload);
    $("btn-profile-save").disabled = false;

    if (error) {
      if (/same password|different from the old/i.test(error.message))
        showToast("A nova senha precisa ser diferente da atual.");
      else showToast("Erro ao salvar: " + error.message);
      return;
    }
    if (data.user) user = data.user;

    // lê o perfil COMPLETO atual para não apagar share_enabled/share_id/username
    const { data: perfilReal } = await sb.from("perfis").select("*").eq("user_id", user.id).maybeSingle();

    // monta o payload MESCLANDO com o que já existe
    const perfilPayload = { ...(perfilReal || {}), user_id: user.id, display_name: name };

    const nick = limparNick($("p-nick").value);
    if (nick && nick.length >= 3) {
      const nickAtual = (perfilReal && perfilReal.username) || "";
      if (nick !== nickAtual) {
        const { data: livre } = await sb.rpc("nick_disponivel", { nick });
        if (livre === false) { showToast(`O @${nick} já está em uso — escolha outro.`); return; }
        perfilPayload.username = nick;
      }
    } else if (nick && nick.length < 3) {
      showToast("O @nick precisa ter ao menos 3 caracteres."); return;
    }

    const { data: pNovo } = await sb.from("perfis").upsert(perfilPayload, { onConflict: "user_id" }).select().maybeSingle();
    if (pNovo) perfil = pNovo;
    $("user-name").textContent = displayName(user);
    $("profile-overlay").classList.add("hidden");
    showToast(pass ? "Perfil e senha atualizados!" : "Perfil atualizado!");
  });
}

function refreshShareUI() {
  const on = !!(perfil && perfil.share_enabled);
  const btn = $("p-share-toggle");
  btn.textContent = on ? "★ Ativada" : "Desativada";
  btn.classList.toggle("on", on);
  btn.classList.toggle("c-fav", on);
  $("share-row").classList.toggle("hidden", !on);
  if (on && perfil.share_id) {
    $("share-link").value = `${location.origin}${location.pathname}?share=${perfil.share_id}`;
  }
}

async function enterApp() {
  $("user-badge-label").textContent = "Leitor";
  $("user-name").textContent = displayName(user);
  showView("app");
  $("list").innerHTML = skeletonHTML(3);
  await Promise.all([fetchItems(), carregarConexoes(), garantirPerfil(), carregarGrupos()]);
  render();
  renderTagbar();
  startRealtime();
  mostrarDica();
  carregarMinhasCurtidas().then(render);
  if (!localStorage.getItem("estante:guia-v1")) $("guia-overlay").classList.remove("hidden");
}

// ---------- realtime ----------
function startRealtime() {
  stopRealtime();
  if (!user) return;
  channel = sb.channel("obras-" + user.id)
    .on("postgres_changes",
      { event: "*", schema: "public", table: "obras", filter: `user_id=eq.${user.id}` },
      (payload) => {
        if (payload.eventType === "INSERT") {
          if (!items.find((x) => x.id === payload.new.id)) items.unshift(payload.new);
        } else if (payload.eventType === "UPDATE") {
          const i = items.findIndex((x) => x.id === payload.new.id);
          if (i > -1) items[i] = capPend[payload.new.id]
            ? { ...payload.new, chapter: items[i].chapter }
            : payload.new;
        } else if (payload.eventType === "DELETE") {
          items = items.filter((x) => x.id !== payload.old.id);
        }
        render();
        renderTagbar();
      })
    .on("postgres_changes",
      { event: "INSERT", schema: "public", table: "grupo_mensagens" },
      (payload) => {
        const m = payload.new;
        if (m.de === user.id) return;
        if (grupoChatAberto === m.grupo_id && !$("gchat-overlay").classList.contains("hidden")) {
          const box = $("gchat-msgs");
          if (box.querySelector(".con-vazio")) box.innerHTML = "";
          box.insertAdjacentHTML("beforeend", gmsgHTML(m));
          box.scrollTop = box.scrollHeight;
        } else if (grupos.find((g) => g.id === m.grupo_id)) {
          showToast(`🫂 Mensagem em ${(grupos.find((g) => g.id === m.grupo_id) || {}).nome || "um grupo"}`);
        }
      })
    .on("postgres_changes",
      { event: "INSERT", schema: "public", table: "mensagens", filter: `para=eq.${user.id}` },
      (payload) => {
        const m = payload.new;
        if (chatCom && m.de === chatCom.id && !$("chat-overlay").classList.contains("hidden")) {
          const box = $("chat-msgs");
          if (box.querySelector(".con-vazio")) box.innerHTML = "";
          box.insertAdjacentHTML("beforeend", msgHTML(m));
          box.scrollTop = box.scrollHeight;
        } else {
          naoLidas.add(m.de);
          renderAmigosBar();
          showToast(`💬 Mensagem de ${nomeDe(m.de)}`);
        }
      })
    .on("postgres_changes",
      { event: "*", schema: "public", table: "amizades" },
      async (payload) => {
        await carregarConexoes();
        if (!$("conexoes-overlay").classList.contains("hidden")) renderConexoes();
        if (payload.eventType === "INSERT" && payload.new.para === user.id) {
          showToast("👥 Novo pedido de amizade!");
        }
      })
    .subscribe();
}
function stopRealtime() {
  if (channel) { sb.removeChannel(channel); channel = null; }
}

// ---------- dados (Supabase) ----------
async function fetchItems() {
  const { data, error } = await sb
    .from("obras")
    .select("*")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false });
  if (error) { showToast("Erro ao carregar a estante."); return; }
  items = data || [];
}

// ---------- fila de sincronizacao offline ----------
// Quando nao ha internet, as escritas ficam guardadas no aparelho
// e sao enviadas sozinhas assim que a conexao volta.
const FILA_KEY = "sync:fila";
let sincronizando = false;

function estaOffline() {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

function erroDeRede(e) {
  const m = String((e && e.message) || e || "");
  return /fetch|network|Load failed|timeout|conexão|offline/i.test(m);
}

function filaLer() {
  try { return JSON.parse(localStorage.getItem(FILA_KEY) || "[]"); } catch (e) { return []; }
}

function filaGravar(f) {
  try { localStorage.setItem(FILA_KEY, JSON.stringify(f)); } catch (e) {}
  atualizarBadgeFila();
}

// Adiciona uma operacao, resolvendo conflitos entre elas:
// - update de obra ainda nao criada -> funde no proprio insert pendente
// - updates repetidos da mesma obra -> viram um so (evita 50 ops de +1)
// - delete -> cancela insert/updates pendentes daquela obra
function filaAdd(op) {
  let f = filaLer();

  if (op.t === "update") {
    const ins = f.find((x) => x.t === "insert" && x.tmp === op.id);
    if (ins) { Object.assign(ins.obra, op.fields); filaGravar(f); return; }
    const ja = f.find((x) => x.t === "update" && x.id === op.id);
    if (ja) { Object.assign(ja.fields, op.fields); filaGravar(f); return; }
  }

  if (op.t === "delete") {
    const eraNova = f.some((x) => x.t === "insert" && x.tmp === op.id);
    f = f.filter((x) => !(x.t === "insert" && x.tmp === op.id) && !(x.t === "update" && x.id === op.id));
    if (eraNova) { filaGravar(f); return; } // nunca existiu no banco: some da fila
  }

  f.push(op);
  filaGravar(f);
}

function atualizarBadgeFila() {
  const b = $("fila-badge");
  if (!b) return;
  const n = filaLer().length;
  b.textContent = n === 1 ? "1 pendente" : n + " pendentes";
  b.classList.toggle("hidden", n === 0);
}

// Envia tudo o que esta na fila, na ordem. O que falhar continua guardado.
async function flushFila() {
  if (sincronizando || estaOffline() || !user || readOnly) return;
  const f = filaLer();
  if (!f.length) return;

  sincronizando = true;
  const mapa = {};      // id temporario -> id real vindo do banco
  const restantes = [];
  let enviados = 0;

  for (const op of f) {
    const alvo = mapa[op.id] || op.id;
    try {
      if (op.t === "insert") {
        const { data, error } = await sb.from("obras").insert(op.obra).select().single();
        if (error) throw error;
        mapa[op.tmp] = data.id;
        const local = items.find((x) => x.id === op.tmp);
        if (local) Object.assign(local, data);   // troca o id temporario pelo real
        enviados++;
      } else if (op.t === "update") {
        if (String(alvo).startsWith("tmp_")) { restantes.push(op); continue; }
        const { error } = await sb.from("obras").update(op.fields).eq("id", alvo);
        if (error) throw error;
        enviados++;
      } else if (op.t === "delete") {
        if (String(alvo).startsWith("tmp_")) { enviados++; continue; }
        const { error } = await sb.from("obras").delete().eq("id", alvo);
        if (error) throw error;
        enviados++;
      }
    } catch (e) {
      restantes.push(op);   // guarda pra proxima tentativa
    }
  }

  filaGravar(restantes);
  sincronizando = false;

  if (enviados) {
    render();
    renderTagbar();
    showToast(enviados === 1 ? "Sincronizado: 1 alteração enviada." : `Sincronizado: ${enviados} alterações enviadas.`);
  }
}

function guardarInsertLocal(obra) {
  const tmp = "tmp_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
  filaAdd({ t: "insert", tmp, obra });
  const agora = new Date().toISOString();
  return { ...obra, id: tmp, created_at: agora, updated_at: agora };
}

async function dbInsert(obra) {
  if (estaOffline()) {
    showToast("Sem conexão — salvo no aparelho, envio quando voltar.");
    return guardarInsertLocal(obra);
  }
  try {
    const { data, error } = await sb.from("obras").insert(obra).select().single();
    if (error) throw error;
    return data;
  } catch (e) {
    if (erroDeRede(e)) {
      showToast("Sem conexão — salvo no aparelho, envio quando voltar.");
      return guardarInsertLocal(obra);
    }
    showToast("Não foi possível salvar: " + ((e && e.message) || e));
    return null;
  }
}

async function dbUpdate(id, fields) {
  fields.updated_at = new Date().toISOString();
  // obra ainda nao enviada (id temporario) ou sem internet: vai pra fila
  if (estaOffline() || String(id).startsWith("tmp_")) {
    filaAdd({ t: "update", id, fields });
    return true;
  }
  try {
    const { error } = await sb.from("obras").update(fields).eq("id", id);
    if (error) throw error;
    return true;
  } catch (e) {
    if (erroDeRede(e)) {
      filaAdd({ t: "update", id, fields });
      showToast("Sem conexão — alteração guardada no aparelho.");
      return true;
    }
    showToast("Não foi possível salvar: " + ((e && e.message) || e));
    await fetchItems(); render(); renderTagbar();
    return false;
  }
}

async function dbDelete(id) {
  if (estaOffline() || String(id).startsWith("tmp_")) {
    filaAdd({ t: "delete", id });
    return true;
  }
  try {
    const { error } = await sb.from("obras").delete().eq("id", id);
    if (error) throw error;
    return true;
  } catch (e) {
    if (erroDeRede(e)) {
      filaAdd({ t: "delete", id });
      showToast("Sem conexão — exclusão guardada no aparelho.");
      return true;
    }
    showToast("Não foi possível excluir: " + ((e && e.message) || e));
    return false;
  }
}

// ---- salvamento de capítulo com debounce: vários toques = 1 requisição ----
const capPend = {}; // id -> { base, timer }

function agendarSalvarCap(id, valorAnterior) {
  if (!capPend[id]) capPend[id] = { base: valorAnterior, timer: null };
  clearTimeout(capPend[id].timer);
  capPend[id].timer = setTimeout(() => flushCap(id), 450);
}

function aplicarCapitulo(it, novo) {
  const piso = Number(it.first_chapter) || 0;
  novo = Math.min(99999, Math.max(piso, novo));
  const last = it.last_chapter !== null && it.last_chapter !== undefined ? Number(it.last_chapter) : null;
  if (last !== null && novo > last) {
    if (it.pub_status === "lancamento" || !it.pub_status) it.last_chapter = novo; // estende
    else novo = last; // finalizada/pausada: trava no final
  }
  it.chapter = novo;
  if (it.pub_status === "finalizada" && it.last_chapter !== null && novo >= Number(it.last_chapter)
      && it.status !== "finalizado") {
    it.status = "finalizado";
    showToast(`🏁 "${it.name}" chegou ao fim — movida para Finalizados!`);
  }
  it.updated_at = new Date().toISOString();
  return novo;
}

function flushCap(id) {
  const p = capPend[id];
  if (!p) return;
  clearTimeout(p.timer);
  delete capPend[id];
  const it = items.find((x) => x.id === id);
  if (!it) return;
  const atual = Number(it.chapter);
  dbUpdate(id, { chapter: atual, last_chapter: it.last_chapter ?? null, status: it.status });
  if (atual !== p.base) logLeitura(id, atual - p.base);
}

function cancelarCapPend(id) {
  if (capPend[id]) { clearTimeout(capPend[id].timer); delete capPend[id]; }
}

// garante o envio se a pessoa fechar/trocar de aba no meio de uma rajada
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") for (const id of Object.keys(capPend)) flushCap(id);
});

// registra capítulos lidos para o gráfico (falha em silêncio)
function logLeitura(obraId, delta) {
  if (!delta || readOnly || !user) return;
  sb.from("leituras").insert({ obra_id: obraId, delta }).then(({ error }) => {
    if (error) console.warn("leituras:", error.message);
  });
  // conta pra meta semanal (só incrementos positivos)
  if (delta > 0) {
    registrarMeta(delta);
    const h = new Date().getHours();
    if (h >= 0 && h < 5) localStorage.setItem("achv:coruja", "1");
  }
}

// ---------- Meta semanal (localStorage) ----------
function semanaAtual() {
  // identifica a semana pelo ano + número da semana (segunda a domingo)
  const d = new Date();
  const dia = (d.getDay() + 6) % 7; // 0 = segunda
  d.setDate(d.getDate() - dia);
  return d.toISOString().slice(0, 10); // data da segunda-feira
}

function lerMeta() {
  const alvo = parseInt(localStorage.getItem("meta:alvo") || "30", 10);
  const semana = semanaAtual();
  let dados = {};
  try { dados = JSON.parse(localStorage.getItem("meta:progresso") || "{}"); } catch (e) {}
  const lidos = dados.semana === semana ? (dados.lidos || 0) : 0;
  return { alvo, lidos, semana };
}

function registrarMeta(qtd) {
  const { alvo, lidos, semana } = lerMeta();
  const novo = lidos + qtd;
  localStorage.setItem("meta:progresso", JSON.stringify({ semana, lidos: novo }));
  atualizarMetaUI();
  atualizarBadgeFila();
  flushFila();
}

function atualizarMetaUI() {
  const bar = $("meta-bar");
  if (!bar) return;
  const { alvo, lidos } = lerMeta();
  const pct = alvo > 0 ? Math.min(100, Math.round((lidos / alvo) * 100)) : 0;
  $("meta-progresso").textContent = `${lidos} / ${alvo}`;
  const fill = $("meta-fill");
  fill.style.width = pct + "%";
  fill.classList.toggle("completa", lidos >= alvo);
}

// ---------- UI: abas / chips ----------
function aplicarNavSecao() {
  const ehCelular = window.matchMedia("(max-width: 559px)").matches;
  document.querySelectorAll("#tabs .tab").forEach((btn) => {
    const t = TABS.find((x) => x.id === btn.dataset.tab);
    const ehSocial = (t && t.group === "social");
    if (!ehCelular) {
      // no PC as abas sociais ficam SÓ na fileira #tabs-social, então escondemos as duplicadas do #tabs
      btn.style.display = ehSocial ? "none" : "";
      return;
    }
    // no celular alternamos por seção (a fileira #tabs-social fica escondida por CSS)
    const grupo = ehSocial ? "social" : "lib";
    btn.style.display = grupo === navSecao ? "" : "none";
  });
  // marca o item ativo na bottom nav
  document.querySelectorAll(".bnav-item").forEach((b) =>
    b.classList.toggle("ativo", b.dataset.nav === navSecao));
}

function trocarNavSecao(secao) {
  if (secao === "perfil") { $("btn-profile").click(); return; }
  navSecao = secao;
  // ao trocar de seção, vai pra primeira aba dela
  const primeira = TABS.find((t) => (secao === "social" ? t.group === "social" : t.group !== "social"));
  if (primeira) {
    tab = primeira.id;
    activeSerie = null;
    if (activeAmigo) { activeAmigo = null; carregarMinhasCurtidas().then(() => {}); }
    localStorage.setItem("estante:tab", tab);
  }
  aplicarNavSecao();
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function buildTabs() {
  const tabBtn = (t) =>
    `<button class="tab${t.group === "social" ? " tab-social" : ""}" role="tab" data-tab="${t.id}">${t.label} <span class="count mono">0</span>${
      t.id === "amigos" ? '<span class="con-badge"></span>' : ""
    }</button>`;
  const lib = TABS.filter((t) => t.group !== "social").map(tabBtn).join("");
  const social = TABS.filter((t) => t.group === "social").map(tabBtn).join("");
  $("tabs").innerHTML = lib + social; // no celular alternamos a visibilidade por grupo
  $("tabs-social").innerHTML = '<span class="tabs-social-label">Social</span>' + social;
  aplicarNavSecao();
  const onTabClick = (e) => {
    const btn = e.target.closest(".tab");
    if (!btn) return;
    tab = btn.dataset.tab;
    activeSerie = null;
    if (activeAmigo) { activeAmigo = null; carregarMinhasCurtidas().then(() => {}); }
    const t = TABS.find((x) => x.id === tab);
    navSecao = (t && t.group === "social") ? "social" : "lib";
    aplicarNavSecao();
    try { btn.scrollIntoView({ inline: "start", block: "nearest", behavior: "smooth" }); } catch {}
    localStorage.setItem("estante:tab", tab);
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  $("tabs").addEventListener("click", onTabClick);
  $("tabs-social").addEventListener("click", onTabClick);
}

function buildTipoChips() {
  $("f-tipo").innerHTML = Object.entries(TIPOS).map(([k, v]) =>
    `<button type="button" class="chip chip-tipo" data-tipo="${k}">${v.icone || v.emoji} ${v.label}</button>`
  ).join("");
  $("f-tipo").addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    formTipo = btn.dataset.tipo;
    refreshFormChips();
    aplicarVocabularioTipo();
  });
}

// adapta os textos do formulário ao tipo escolhido
function aplicarVocabularioTipo() {
  const t = TIPOS[formTipo] || TIPOS.manga;
  $("lbl-chap").textContent = t.minutos ? "Minuto que parou" : t.unidadeLonga + " atual";
  const ph = { manga: "Ex.: 142", serie: "Ex.: 8", dorama: "Ex.: 12", anime: "Ex.: 24", filme: "Ex.: 47", livro: "Ex.: 210" };
  $("f-chap").placeholder = ph[formTipo] || "Ex.: 1";
  const lblFinal = document.querySelector('label[for="f-last"]');
  const lblInicial = document.querySelector('label[for="f-first"]');
  if (lblFinal) lblFinal.textContent = t.minutos ? "Duração total (min)" : t.unidadeLonga + " final";
  if (lblInicial) lblInicial.textContent = t.minutos ? "Início (min)" : t.unidadeLonga + " inicial";
  // temporada só para série/anime/dorama
  $("temporada-field").style.display = t.temporadas ? "" : "none";
  // chip "Lendo/Vendo" acompanha o tipo
  const chipLendo = document.querySelector('#f-status .chip[data-status="lendo"]');
  if (chipLendo) chipLendo.textContent = t.verbo || "Lendo";
}

function buildStatusChips() {
  $("f-status").innerHTML = Object.entries(STATUS).map(([k, v]) =>
    `<button type="button" class="chip c-${k}" data-status="${k}">${v.label}</button>`
  ).join("");
  $("f-status").addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    formStatus = btn.dataset.status;
    refreshFormChips();
  });
  $("f-fav").addEventListener("click", () => {
    formFav = !formFav;
    refreshFormChips();
  });
  $("f-pub").addEventListener("click", (e) => {
    const b = e.target.closest(".chip");
    if (!b) return;
    formPub = b.dataset.pub;
    refreshFormChips();
  });
}

function buildRatingChips() {
  // 5 estrelas, cada metade = 1 ponto (escala 1–10). Clicar na esquerda = meia, direita = cheia.
  $("f-rating").innerHTML =
    Array.from({ length: 5 }, (_, i) => {
      const base = i * 2;
      return `<span class="star" data-star="${i}">
        <button type="button" class="star-half l" data-r="${base + 1}" aria-label="Nota ${base + 1}"></button>
        <button type="button" class="star-half r" data-r="${base + 2}" aria-label="Nota ${base + 2}"></button>
        <span class="star-ico">★</span>
      </span>`;
    }).join("") +
    `<button type="button" class="rating-limpar" id="rating-limpar" title="Limpar nota">✕</button>
     <span class="rating-num mono" id="rating-num"></span>`;
  $("f-rating").addEventListener("click", (e) => {
    if (e.target.closest("#rating-limpar")) { formRating = null; refreshFormChips(); return; }
    const btn = e.target.closest(".star-half");
    if (!btn) return;
    const r = Number(btn.dataset.r);
    formRating = formRating === r ? null : r;
    refreshFormChips();
  });
}

function refreshFormChips() {
  document.querySelectorAll("#f-status .chip").forEach((c) =>
    c.classList.toggle("on", c.dataset.status === formStatus));
  const fav = $("f-fav");
  fav.classList.toggle("on", formFav);
  fav.textContent = formFav ? "★ Favorito" : "☆ Favoritar";
  document.querySelectorAll("#f-pub .chip").forEach((c) => {
    c.classList.toggle("on", c.dataset.pub === formPub);
    c.classList.toggle("c-lendo", c.dataset.pub === formPub && formPub === "lancamento");
    c.classList.toggle("c-finalizado", c.dataset.pub === formPub && formPub === "finalizada");
    c.classList.toggle("c-comecar", c.dataset.pub === formPub && formPub === "pausada");
  });
  const nota = formRating || 0;
  document.querySelectorAll("#f-rating .star").forEach((s) => {
    const idx = Number(s.dataset.star);
    const preenchido = nota - idx * 2; // 2 = cheia, 1 = metade, <=0 = vazia
    s.classList.toggle("cheia", preenchido >= 2);
    s.classList.toggle("meia", preenchido === 1);
  });
  const numEl = $("rating-num");
  if (numEl) numEl.textContent = formRating ? `${formRating}/10` : "";
  const limparEl = $("rating-limpar");
  if (limparEl) limparEl.style.display = formRating ? "" : "none";
  document.querySelectorAll("#f-tipo .chip").forEach((c) =>
    c.classList.toggle("on", c.dataset.tipo === formTipo));
}

// ---------- UI: tags ----------
const ABAS_BIBLIOTECA = ["todos", "lendo", "comecar", "finalizado", "favoritos"];
let tagsAbertas = localStorage.getItem("estante:tags-abertas") === "1";

function renderTagbar() {
  const bar = $("tagbar");
  const mostraNestaAba = ABAS_BIBLIOTECA.includes(tab) && !activeAmigo;
  const all = new Set();
  for (const it of items) (it.tags || []).forEach((t) => all.add(t));
  if (activeTag && !all.has(activeTag)) activeTag = null;

  if (!mostraNestaAba || all.size === 0) { bar.classList.add("hidden"); bar.innerHTML = ""; return; }
  bar.classList.remove("hidden");

  const toggle = `<button type="button" class="tagchip tagchip-toggle" id="tag-toggle">${
    tagsAbertas ? "▴ Ocultar tags" : `🏷️ Tags (${all.size})`
  }</button>`;

  if (!tagsAbertas) {
    bar.innerHTML = toggle + (activeTag
      ? `<button class="tagchip on" data-tag="${esc(activeTag)}">#${esc(activeTag)}</button>
         <button class="tagchip" data-tag="">✕ limpar</button>`
      : "");
    return;
  }

  bar.innerHTML = toggle + [...all].sort().map((t) =>
    `<button class="tagchip ${activeTag === t ? "on" : ""}" data-tag="${esc(t)}">#${esc(t)}</button>`
  ).join("") + (activeTag ? `<button class="tagchip" data-tag="">✕ limpar</button>` : "");
}

// ---------- UI: render ----------
function render() {
  // contadores
  const counts = { todos: items.length, lendo: 0, comecar: 0, finalizado: 0, favoritos: 0, amigos: amigosAceitos().length, grupos: grupos.length, trilha: trilhaCache.dados.length };
  for (const it of items) {
    if (counts[it.status] !== undefined) counts[it.status]++;
    if (it.favorite) counts.favoritos++;
  }
  document.querySelectorAll("#tabs .tab, #tabs-social .tab").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tab);
    btn.setAttribute("aria-selected", btn.dataset.tab === tab);
    btn.querySelector(".count").textContent = counts[btn.dataset.tab];
  });
  renderTagbar();
  atualizarBadgeConvites();

  // estatísticas
  const totalCaps = items.reduce((s, it) => s + Number(it.chapter || 0), 0);
  $("stats").textContent = items.length === 0
    ? ""
    : `${items.length} ${items.length === 1 ? "obra" : "obras"} · ${totalCaps} cap. lidos`;

  const root0 = $("list");

  // ---- aba Amigos: lista de perfis para alternar ----
  if (tab === "amigos" && !activeAmigo) {
    const amigos = amigosAceitos();
    if (!amigos.length) {
      root0.innerHTML = `<div class="empty"><div class="kao">(o´▽\`o)</div>
        <div class="big display">Nenhum amigo ainda</div>
        <p>Adicione alguém pelo @nick — depois é só alternar entre as estantes pela barra lateral.</p>
        <p style="margin-top:14px;"><button class="btn-ghost" data-af2="gerenciar">+ Adicionar amigo <span class="con-badge"></span></button></p></div>`;
      return;
    }
    carregarAtividadeAmigos().then((mudou) => {
      if (mudou && tab === "amigos" && !activeAmigo) render();
    });
    root0.innerHTML = `
      <div class="amigos-switcher">${amigos.map((a) => {
        const uid = outroLado(a); const nome = nomeDe(uid);
        return `<button class="side-item" data-af="estante" data-uid="${uid}">
          <span class="side-ini">${esc((nome.trim()[0] || "?").toUpperCase())}</span>
          <span class="side-nome">${esc(nome)}</span>
          ${naoLidas.has(uid) ? '<span class="side-dot"></span>' : ""}
        </button>`;
      }).join("")}<button class="side-add" data-af2="gerenciar">+ Amigo</button></div>
      <div class="cards">${amigos.map((a) => cardPerfilAmigoHTML(outroLado(a))).join("")}</div>`;
    return;
  }

  // ---- aba Grupos 🫂 ----
  if (tab === "grupos") {
    renderGrupos(root0);
    return;
  }

  // ---- vista da estante de um amigo (somente leitura + curtidas) ----
  if (activeAmigo) {
    const q3 = query.trim().toLowerCase();
    let vis = q3 ? amigoObras.filter((it) => combinaBusca(it, q3)) : amigoObras;
    const secoes = [
      ["lendo", "Lendo"], ["comecar", "Começar"], ["finalizado", "Finalizados"],
    ].map(([st, titulo]) => {
      const grupo = vis.filter((it) => it.status === st)
        .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
      if (!grupo.length) return "";
      return `<p class="con-sec" style="margin-top:18px;">${titulo} · ${grupo.length}</p>
        <div class="cards">${grupo.map((it) => cardAmigoHTML(it)).join("")}</div>`;
    }).join("");
    root0.innerHTML = `
      <div class="pasta-header">
        <button class="btn-voltar" data-action="voltar-amigo">← ${tab === "amigos" ? "Amigos" : "Minha estante"}</button>
        <span class="pasta-title display">📚 Estante de ${esc(activeAmigo.nome)}</span>
        <span class="pasta-count mono">${amigoObras.length} obras</span>
      </div>` +
      `<div class="amigos-switcher">` +
        amigosAceitos().map((a) => {
          const uid = outroLado(a); const nome = nomeDe(uid);
          return `<button class="side-item ${uid === activeAmigo.id ? "ativo" : ""}" data-af="estante" data-uid="${uid}">
            <span class="side-ini">${esc((nome.trim()[0] || "?").toUpperCase())}</span>
            <span class="side-nome">${esc(nome)}</span>
            ${naoLidas.has(uid) ? '<span class="side-dot"></span>' : ""}</button>`;
        }).join("") +
        `<button class="side-add" data-af2="gerenciar">+ Amigo</button></div>` +
      (secoes || `<div class="empty"><div class="kao">(・_・;)</div><div class="big display">Estante vazia</div><p>${esc(activeAmigo.nome)} ainda não adicionou obras.</p></div>`);
    return;
  }

  // ---- aba trilha 🛤 ----
  if (tab === "trilha") {
    renderTrilha(root0);
    return;
  }

  // ---- vista de pasta aberta: todas as obras da série, em ordem alfabética ----
  if (activeSerie) {
    let membros = items.filter((it) => it.serie === activeSerie);
    if (!membros.length) {
      activeSerie = null; // pasta esvaziou
    } else {
      const q2 = query.trim().toLowerCase();
      let vis = q2 ? membros.filter((it) => combinaBusca(it, q2)) : membros;
      vis = [...vis].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
      const header = `
        <div class="pasta-header">
          <button class="btn-voltar" data-action="voltar-pasta">← Voltar</button>
          <span class="pasta-title display">📁 ${esc(activeSerie)}</span>
          <span class="pasta-count mono">${membros.length} ${membros.length === 1 ? "obra" : "obras"} · A–Z</span>
        </div>`;
      root0.innerHTML = header + (vis.length
        ? '<div class="cards">' + vis.map(cardHTML).join("") + "</div>"
        : `<div class="empty"><div class="kao">(¬_¬ )</div><div class="big display">Nada encontrado</div><p>Nenhuma obra da pasta bate com a busca.</p></div>`);
      return;
    }
  }

  // lista filtrada
  const q = query.trim().toLowerCase();
  let list = items.filter((it) =>
    tab === "todos" ? true : (tab === "favoritos" ? it.favorite : it.status === tab));
  if (activeTag) list = list.filter((it) => (it.tags || []).includes(activeTag));
  if (filtroTipo) list = list.filter((it) => (it.tipo || "manga") === filtroTipo);
  if (q) list = list.filter((it) => combinaBusca(it, q));
  if (sortMode === "az") list.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  else if (sortMode === "chapter") list.sort((a, b) => Number(b.chapter) - Number(a.chapter));
  else if (sortMode === "rating") list.sort((a, b) => (Number(b.rating) || -1) - (Number(a.rating) || -1));
  else if (sortMode === "behind") list.sort((a, b) => {
    const atraso = (x) => x.last_chapter !== null && x.last_chapter !== undefined
      ? Number(x.last_chapter) - Number(x.chapter || 0) : -Infinity;
    return atraso(b) - atraso(a);
  });
  else list.sort((a, b) =>
    new Date(b.updated_at || b.created_at || 0) - new Date(a.updated_at || a.created_at || 0));

  const root = $("list");
  if (list.length === 0) {
    const [big, sub, kao] = q || activeTag
      ? ["Nada encontrado", "Nenhuma obra com esse filtro nesta aba.", "(¬_¬ )"]
      : EMPTY_COPY[tab];
    root.innerHTML = `<div class="empty"><div class="kao">${kao}</div><div class="big display">${big}</div><p>${sub}</p></div>`;
    return;
  }

  // ---- agrupa obras da mesma pasta ----
  const gruposPasta = {};
  for (const it of list) if (it.serie) (gruposPasta[it.serie] = gruposPasta[it.serie] || []).push(it);
  const vistos = new Set();
  const entradas = [];
  for (const it of list) {
    if (it.serie && gruposPasta[it.serie].length >= 2) {
      if (vistos.has(it.serie)) continue;
      vistos.add(it.serie);
      entradas.push({ tipo: "pasta", serie: it.serie, membros: gruposPasta[it.serie] });
    } else {
      entradas.push({ tipo: "obra", it });
    }
  }

  if (viewMode === "grade" && !readOnly) {
    root.innerHTML = '<div class="grade">' + entradas.map((e) =>
      e.tipo === "pasta" ? pastaTileHTML(e.serie, e.membros) : tileHTML(e.it)
    ).join("") + "</div>";
    return;
  }

  if (viewMode === "compacto" && !readOnly) {
    root.innerHTML = '<div class="lista-compacta">' + entradas.map((e) =>
      e.tipo === "pasta" ? "" : linhaCompactaHTML(e.it)
    ).join("") + "</div>";
    return;
  }

  // (linhaCompactaHTML definida abaixo)
  root.innerHTML = '<div class="cards">' + entradas.map((e) =>
    e.tipo === "pasta" ? pastaHTML(e.serie, e.membros) : cardHTML(e.it)
  ).join("") + "</div>";
}

function tileHTML(it) {
  const initial = ((it.name || "?").trim()[0] || "?").toUpperCase();
  const capa = it.cover_url
    ? `<img class="tile-cover" src="${esc(it.cover_url)}" alt="" loading="lazy" decoding="async" onerror="this.classList.add('quebrada')" />`
    : `<div class="tile-cover tile-ph display">${esc(initial)}</div>`;
  let prog = "";
  if (it.last_chapter) {
    const ini = Number(it.first_chapter) || 0;
    const span = Number(it.last_chapter) - ini;
    const pct = span > 0 ? Math.max(0, Math.min(100, ((Number(it.chapter || 0) - ini) / span) * 100)) : 0;
    prog = `<div class="tile-prog"><div style="width:${pct}%" class="${pct >= 100 ? "done" : ""}"></div></div>`;
  }
  return `
    <article class="tile st-${esc(it.status)}" data-action="tile" data-id="${esc(it.id)}" role="button" tabindex="0"
      aria-label="Editar ${esc(it.name)}">
      <div class="tile-capa-wrap">
        ${capa}
        <button class="tile-fav ${it.favorite ? "on" : ""}" data-action="fav"
          aria-pressed="${!!it.favorite}" title="Favoritar">${it.favorite ? "★" : "☆"}</button>
        ${prog}
      </div>
      <div class="tile-nome display" title="${esc(it.name)}">${esc(it.name)}</div>
      <div class="tile-cap mono">cap. ${fmtChap(it.chapter)}${it.last_chapter ? " / " + fmtChap(it.last_chapter) : ""}</div>
    </article>`;
}

function pastaTileHTML(serie, membros) {
  const m = membros[0];
  const capa = m.cover_url
    ? `<img class="tile-cover" src="${esc(m.cover_url)}" alt="" loading="lazy" decoding="async" onerror="this.classList.add('quebrada')" />`
    : `<div class="tile-cover tile-ph display">📁</div>`;
  return `
    <article class="tile tile-pasta" data-action="pasta" data-serie="${esc(serie)}" role="button" tabindex="0"
      aria-label="Abrir pasta ${esc(serie)}">
      <div class="tile-capa-wrap">
        ${capa}
        <span class="tile-badge">📁 ${membros.length}</span>
      </div>
      <div class="tile-nome display" title="${esc(serie)}">${esc(serie)}</div>
      <div class="tile-cap mono">${membros.length} obras</div>
    </article>`;
}

function curtidaChipHTML(obraId, interativo) {
  const c = curtidasMap[obraId];
  if (interativo) {
    const eu = c && c.eu;
    return `<button class="curtir-chip ${eu ? "eu" : ""}" data-action="curtir" data-obra="${obraId}"
      aria-pressed="${!!eu}" title="${eu ? "Descurtir" : "Curtir"}">${eu ? "❤" : "♡"} ${c ? c.n : 0}</button>`;
  }
  if (c && c.n > 0) return `<span class="curtir-chip static">❤ ${c.n}</span>`;
  return "";
}

const jaTenho = (nome) => items.some((i) => normalizar(i.name) === normalizar(nome));

async function importarObra(obraId) {
  const o = amigoObras.find((x) => x.id === obraId);
  if (!o || !activeAmigo) return;
  if (jaTenho(o.name)) { showToast(`Você já tem "${o.name}" na estante.`); return; }
  const nova = await dbInsert({
    name: o.name,
    link: o.link || "",
    cover_url: o.cover_url || null,
    tags: o.tags || [],
    serie: o.serie || null,
    first_chapter: o.first_chapter ?? null,
    last_chapter: o.last_chapter ?? null,
    chapter: Number(o.first_chapter) || 0,
    status: "comecar",
    favorite: false,
    rating: null,
    notes: null,
    compartilhada_de: activeAmigo.id,
  });
  if (nova) {
    if (!items.find((x) => x.id === nova.id)) items.unshift(nova);
    showToast(`"${o.name}" adicionada como compartilhada! 🔗`);
    render(); // atualiza o botão para "✓ Na estante"
  }
}

function cardAmigoHTML(it) {
  const initial = ((it.name || "?").trim()[0] || "?").toUpperCase();
  const cover = it.cover_url
    ? `<img class="cover" src="${esc(it.cover_url)}" alt="" loading="lazy" decoding="async" onerror="this.style.display='none'" />`
    : `<div class="cover cover-ph display" aria-hidden="true">${esc(initial)}</div>`;
  return `
    <article class="card st-${esc(it.status)}" data-id="${esc(it.id)}">
      <div class="card-top">
        <span class="status-static ${esc(it.status)}">${statusLabel(it, it.status)}</span>
        ${curtidaChipHTML(it.id, true)}
      </div>
      <div class="card-main">
        ${cover}
        <div class="card-content">
          <h3 class="card-title display">${esc(it.name)}</h3>
          ${badgesHTML(it)}
          <div class="card-meta">
            ${it.link ? `<a class="card-link" href="${esc(it.link)}" target="_blank" rel="noopener noreferrer">Ler ↗ <span class="host">${esc(hostOf(it.link))}</span></a>` : ""}
            <span class="card-updated mono">${tempoRel(it.updated_at)}</span>
          </div>
        </div>
      </div>
      <div class="card-bottom">
        <span class="cap-label">${it.temporada ? "T" + it.temporada + " · " : ""}${tipoDe(it).unidade.toUpperCase()}</span>
        <span class="cap-num-static display">${fmtChap(it.chapter)}</span>
        ${(it.last_chapter !== null && it.last_chapter !== undefined) ? `<span class="cap-total mono">/ ${fmtChap(it.last_chapter)}</span>` : ""}
        <span class="spacer"></span>
        ${jaTenho(it.name)
          ? `<span class="con-vazio">✓ Na estante</span>`
          : `<button class="con-btn" data-action="importar" data-obra="${esc(it.id)}">➕ Minha estante</button>`}
      </div>
    </article>`;
}

function pastaHTML(serie, membros) {
  const capas = membros.slice(0, 3).map((m) =>
    m.cover_url
      ? `<img class="mini-cover" src="${esc(m.cover_url)}" alt="" loading="lazy" decoding="async" onerror="this.style.visibility='hidden'" />`
      : `<div class="mini-cover display">${esc(((m.name || "?").trim()[0] || "?").toUpperCase())}</div>`
  ).join("");
  const caps = membros.reduce((s, m) => s + Number(m.chapter || 0), 0);
  return `
    <article class="pasta" data-action="pasta" data-serie="${esc(serie)}" role="button" tabindex="0"
      aria-label="Abrir pasta ${esc(serie)} com ${membros.length} obras">
      <div class="pasta-covers">${capas}</div>
      <div class="pasta-info">
        <span class="pasta-badge">📁 Pasta</span>
        <h3 class="card-title display">${esc(serie)}</h3>
        <div class="pasta-meta mono">${membros.length} obras · ${fmtChap(caps)} cap. · toque para abrir</div>
      </div>
    </article>`;
}

function badgesHTML(it) {
  const parts = [];
  if (it.tipo && it.tipo !== "manga")
    parts.push(`<span class="badge tipo">${tipoDe(it).icone || tipoDe(it).emoji} ${tipoDe(it).label}${it.temporada ? " · T" + it.temporada : ""}</span>`);
  if (it.rating !== null && it.rating !== undefined)
    parts.push(`<span class="badge rating">★ ${fmtChap(it.rating)}/10</span>`);
  if (it.last_chapter !== null && it.last_chapter !== undefined) {
    const diff = Number(it.last_chapter) - Number(it.chapter || 0);
    if (diff > 0) parts.push(`<span class="badge behind">Faltam ${fmtChap(diff)}</span>`);
    else parts.push(`<span class="badge uptodate">Em dia ✓</span>`);
  }
  (it.tags || []).forEach((t) =>
    parts.push(`<button class="tagchip" data-action="tag" data-tag="${esc(t)}">#${esc(t)}</button>`));
  if (it.pub_status === "pausada")
    parts.push(`<span class="badge pausada">⏸ Pausada</span>`);
  if (it.compartilhada_de && !readOnly && !activeAmigo)
    parts.push(`<span class="badge shared">🔗 ${esc(nomeDe(it.compartilhada_de) || "compartilhada")}</span>`);
  if (!activeAmigo && !readOnly) {
    const chip = curtidaChipHTML(it.id, false);
    if (chip) parts.push(chip);
  }
  return parts.length ? `<div class="badges">${parts.join("")}</div>` : "";
}

function linhaCompactaHTML(it) {
  const t = tipoDe(it);
  const total = (it.last_chapter !== null && it.last_chapter !== undefined)
    ? ` / ${it.last_chapter}` : "";
  const fav = it.favorite ? '<span class="lc-fav">★</span>' : "";
  return `<div class="lc-row" data-id="${it.id}">
    <span class="lc-status ${it.status}"></span>
    <span class="lc-nome">${fav}${esc(it.name)}</span>
    <span class="lc-tipo">${t.icone || t.emoji}</span>
    <span class="lc-cap">
      <button class="lc-btn" data-action="minus" aria-label="Diminuir">−</button>
      <span class="lc-num">${fmtChap(it.chapter)}${total}</span>
      <button class="lc-btn" data-action="plus" aria-label="Aumentar">+</button>
    </span>
  </div>`;
}

function cardHTML(it) {
  const initial = ((it.name || "?").trim()[0] || "?").toUpperCase();
  const cover = it.cover_url
    ? `<img class="cover" src="${esc(it.cover_url)}" alt="Capa de ${esc(it.name)}" loading="lazy" decoding="async" onerror="this.style.display='none'" />`
    : `<div class="cover cover-ph display" aria-hidden="true">${esc(initial)}</div>`;
  const meta = `
    <div class="card-meta">
      ${it.link ? `<a class="card-link" href="${esc(it.link)}" target="_blank" rel="noopener noreferrer">Ler ↗ <span class="host">${esc(hostOf(it.link))}</span></a>` : ""}
      <span class="card-updated mono">${tempoRel(it.updated_at)}</span>
    </div>`;
  const notes = it.notes
    ? `<button class="card-notes" data-action="notes" title="Toque para expandir">${esc(it.notes)}</button>`
    : "";
  const capTotal = (it.last_chapter !== null && it.last_chapter !== undefined)
    ? `<span class="cap-total mono">/ ${fmtChap(it.last_chapter)}</span>` : "";
  let progress = "";
  if (it.last_chapter) {
    const ini = Number(it.first_chapter) || 0;
    const fim = Number(it.last_chapter);
    const span = fim - ini;
    const pct = span > 0
      ? Math.max(0, Math.min(100, ((Number(it.chapter || 0) - ini) / span) * 100))
      : (Number(it.chapter || 0) >= fim ? 100 : 0);
    progress = `<div class="progress" role="progressbar" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100" title="${Math.round(pct)}% lido">${pct > 0 ? `<div class="progress-fill ${pct >= 100 ? "done" : ""}" style="width:${pct}%"></div>` : ""}</div>`;
  }

  if (readOnly) {
    return `
    <article class="card st-${esc(it.status)}" data-id="${esc(it.id)}">
      <div class="card-top">
        <span class="status-static ${esc(it.status)}">${statusLabel(it, it.status)}</span>
        ${it.favorite ? `<span class="fav-static" aria-label="Favorito">★</span>` : ""}
      </div>
      <div class="card-main">
        ${cover}
        <div class="card-content">
          <h3 class="card-title display">${esc(it.name)}</h3>
          ${badgesHTML(it)}
          ${meta}
        </div>
      </div>
      ${notes}
      <div class="card-bottom">
        <span class="cap-label">${it.temporada ? "T" + it.temporada + " · " : ""}${tipoDe(it).unidade.toUpperCase()}</span>
        <span class="cap-num-static display">${fmtChap(it.chapter)}</span>
        ${capTotal}
      </div>
    ${progress}
    </article>`;
  }

  return `
    <article class="card st-${esc(it.status)}" data-id="${esc(it.id)}">
      <div class="card-top">
        <span class="status-wrap">
          <select class="status-select ${esc(it.status)}" data-action="status" aria-label="Status de ${esc(it.name)}">
            ${Object.entries(STATUS).map(([k, v]) =>
              `<option value="${k}" ${it.status === k ? "selected" : ""}>${statusLabel(it, k)}</option>`).join("")}
          </select>
        </span>
        <button class="fav-btn ${it.favorite ? "on" : ""}" data-action="fav"
          aria-pressed="${!!it.favorite}" title="${it.favorite ? "Remover dos favoritos" : "Favoritar"}">
          ${it.favorite ? "★" : "☆"}
        </button>
      </div>
      <div class="card-main">
        ${cover}
        <div class="card-content">
          <h3 class="card-title display">${esc(it.name)}</h3>
          ${badgesHTML(it)}
          ${meta}
        </div>
      </div>
      ${notes}
      <div class="card-bottom">
        <span class="cap-controls">
          <span class="cap-label">${it.temporada ? "T" + it.temporada + " · " : ""}${tipoDe(it).unidade.toUpperCase()}</span>
          <button class="stepper" data-action="minus" aria-label="Diminuir capítulo">−</button>
          <button class="cap-num display" data-action="capedit" title="Toque para digitar o capítulo" aria-label="Editar capítulo de ${esc(it.name)}">${fmtChap(it.chapter)}</button>
          <button class="stepper" data-action="plus" aria-label="Aumentar capítulo">+</button>
          ${capTotal}
        </span>
        <span class="card-tools">
          <button class="icon-btn" data-action="edit" title="Editar" aria-label="Editar ${esc(it.name)}"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg></button>
          <button class="icon-btn danger ${confirmDeleteId === it.id ? "confirm" : ""}" data-action="delete"
            title="Excluir" aria-label="Excluir ${esc(it.name)}">
            ${confirmDeleteId === it.id ? "Confirmar?" : '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>'}
          </button>
        </span>
      </div>
    ${progress}
    </article>`;
}

// ---------- UI: ações ----------
function bindApp() {
  let searchTimer = null;
  $("search").addEventListener("input", (e) => {
    query = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(render, 260);
  });
  $("search").addEventListener("keydown", (e) => { if (e.key === "Enter") e.target.blur(); });
  $("sort").value = sortMode;
  $("sort").addEventListener("change", (e) => {
    sortMode = e.target.value;
    localStorage.setItem("estante:sort", sortMode);
    render();
  });
  $("filtro-tipo").value = filtroTipo;
  $("filtro-tipo").addEventListener("change", (e) => {
    filtroTipo = e.target.value;
    localStorage.setItem("estante:filtro-tipo", filtroTipo);
    render();
  });
  const btnTopo = $("btn-to-top");
  const masthead = document.querySelector(".masthead");
  let ultimoScroll = 0;
  const onScroll = () => {
    const y = window.scrollY;
    btnTopo.classList.toggle("show", y > 400);
    // cabeçalho dinâmico: recolhe ao descer, mostra ao subir (só no celular)
    if (masthead && window.matchMedia("(max-width: 559px)").matches) {
      if (y > 120 && y > ultimoScroll) masthead.classList.add("recolhido");
      else masthead.classList.remove("recolhido");
    } else if (masthead) {
      masthead.classList.remove("recolhido");
    }
    ultimoScroll = y;
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  // bottom navigation (celular)
  document.getElementById("bottom-nav").addEventListener("click", (e) => {
    const b = e.target.closest(".bnav-item");
    if (b) trocarNavSecao(b.dataset.nav);
  });
  // reaplica ao girar/redimensionar
  window.addEventListener("resize", aplicarNavSecao);
  btnTopo.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
  window.addEventListener("offline", () => {
    showToast("Sem conexão — suas alterações ficam salvas aqui e sobem depois.");
    atualizarBadgeFila();
  });
  // ao voltar a internet, envia o que ficou pendente
  window.addEventListener("online", () => { flushFila(); });
  // mostrar/ocultar senha (funciona pra qualquer .pass-eye)
  document.addEventListener("click", (e) => {
    const eye = e.target.closest(".pass-eye");
    if (!eye) return;
    const campo = document.getElementById(eye.dataset.eye);
    if (!campo) return;
    const mostrar = campo.type === "password";
    campo.type = mostrar ? "text" : "password";
    eye.classList.toggle("on", mostrar);
    campo.focus();
  });
  window.addEventListener("online", () => showToast("Conexão de volta!"));

  $("btn-add").addEventListener("click", () => openForm(null));
  $("btn-fab").addEventListener("click", () => openForm(null));
  $("btn-cancel").addEventListener("click", closeForm);
  $("btn-save").addEventListener("click", submitForm);
  fecharComCliqueFora($("overlay"), closeForm);
  $("overlay").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.tagName === "INPUT") {
      e.preventDefault();
      submitForm();
    }
  });

  const rotuloView = () => {
    // mostra o PRÓXIMO modo do ciclo (lista -> grade -> compacto -> lista)
    const proximo = { lista: "Grade", grade: "Compacto", compacto: "Lista" };
    const icone = { lista: "▦", grade: "≡", compacto: "☰" };
    $("btn-view").innerHTML = `${icone[viewMode]}<span class="btn-txt"> ${proximo[viewMode]}</span>`;
  };
  rotuloView();

  // meta semanal: inicializa e conecta o botão de editar
  atualizarMetaUI();
  $("meta-editar").addEventListener("click", () => {
    const { alvo } = lerMeta();
    const novo = prompt("Quantos capítulos você quer ler por semana?", alvo);
    if (novo === null) return;
    const n = parseInt(novo, 10);
    if (isNaN(n) || n < 1) { showToast("Digite um número válido."); return; }
    localStorage.setItem("meta:alvo", String(n));
    atualizarMetaUI();
    showToast(`Meta definida: ${n} capítulos por semana.`);
  });

  $("btn-view").addEventListener("click", () => {
    const ciclo = { lista: "grade", grade: "compacto", compacto: "lista" };
    viewMode = ciclo[viewMode] || "lista";
    localStorage.setItem("estante:view", viewMode);
    rotuloView();
    render();
  });
  $("list").addEventListener("click", (e) => {
    const novo = e.target.closest("[data-grupo-novo]");
    if (novo) { abrirModalGrupo(); return; }
    const gc = e.target.closest("[data-gchat]");
    if (gc) { abrirChatGrupo(gc.dataset.gchat); return; }
    const gconv = e.target.closest("[data-gconvidar]");
    if (gconv) { grupoParaConvidar = gconv.dataset.gconvidar; abrirConexoes(); return; }
    const gsair = e.target.closest("[data-gsair]");
    if (gsair) { sairDoGrupo(gsair.dataset.gsair); return; }
    const gsel = e.target.closest("[data-grupo]");
    if (gsel) {
      const el = document.querySelector(`.grupo-card[data-gid="${gsel.dataset.grupo}"]`);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    const g = e.target.closest("[data-af2]");
    if (g) { abrirConexoes(); return; }
    const b = e.target.closest("[data-af]");
    if (!b) return;
    if (b.dataset.af === "estante") abrirEstanteAmigo(b.dataset.uid);
    else abrirChat(b.dataset.uid);
  });
  $("btn-conexoes-close").addEventListener("click", () => { grupoParaConvidar = null; $("conexoes-overlay").classList.add("hidden"); if (tab === "grupos") render(); });
  fecharComCliqueFora($("conexoes-overlay"), () => { grupoParaConvidar = null; $("conexoes-overlay").classList.add("hidden"); if (tab === "grupos") render(); });
  $("btn-convidar").addEventListener("click", convidarAmigo);
  $("con-nick").addEventListener("input", (e) => { e.target.value = limparNick(e.target.value); });
  $("con-nick").addEventListener("keydown", (e) => { if (e.key === "Enter") convidarAmigo(); });
  $("conexoes-body").addEventListener("click", (e) => {
    const b = e.target.closest("[data-con]");
    if (b) acaoConexao(b.dataset.con, b.dataset.id, b.dataset.uid2);
  });
  $("btn-chat-close").addEventListener("click", () => { chatCom = null; $("chat-overlay").classList.add("hidden"); });
  // grupos
  $("btn-grupo-cancel").addEventListener("click", () => $("grupo-overlay").classList.add("hidden"));
  fecharComCliqueFora($("grupo-overlay"), () => $("grupo-overlay").classList.add("hidden"));
  $("btn-grupo-save").addEventListener("click", criarGrupo);
  $("g-amigos").addEventListener("click", (e) => {
    const c = e.target.closest(".chip");
    if (!c || !c.dataset.conv) return;
    c.classList.toggle("on");
    c.textContent = (c.classList.contains("on") ? "☑ " : "☐ ") + nomeDe(c.dataset.conv);
  });
  $("btn-gchat-close").addEventListener("click", () => { grupoChatAberto = null; $("gchat-overlay").classList.add("hidden"); });
  fecharComCliqueFora($("gchat-overlay"), () => { grupoChatAberto = null; $("gchat-overlay").classList.add("hidden"); });
  $("btn-gchat-send").addEventListener("click", enviarMsgGrupo);
  $("gchat-input").addEventListener("keydown", (e) => { if (e.key === "Enter") enviarMsgGrupo(); });
  fecharComCliqueFora($("chat-overlay"), () => { chatCom = null; $("chat-overlay").classList.add("hidden"); });
  $("btn-chat-send").addEventListener("click", enviarMensagem);
  $("chat-input").addEventListener("keydown", (e) => { if (e.key === "Enter") enviarMensagem(); });

  $("btn-form-more").addEventListener("click", () =>
    mostrarAvancado($("form-avancado").classList.contains("hidden")));
  $("btn-buscar-caps").addEventListener("click", buscarCapitulos);
  // tooltips de ajuda (ícone ⓘ)
  document.addEventListener("click", (e) => {
    const ico = e.target.closest(".info-ico");
    if (ico) {
      const tip = document.getElementById(ico.dataset.tip);
      if (tip) {
        const abrindo = !tip.classList.contains("aberto");
        // fecha outros tooltips abertos
        document.querySelectorAll(".info-tip.aberto").forEach((t) => t.classList.remove("aberto"));
        document.querySelectorAll(".info-ico.aberto").forEach((i) => i.classList.remove("aberto"));
        if (abrindo) { tip.classList.add("aberto"); ico.classList.add("aberto"); }
      }
      return;
    }
    // clicar fora fecha os tooltips
    if (!e.target.closest(".info-tip")) {
      document.querySelectorAll(".info-tip.aberto").forEach((t) => t.classList.remove("aberto"));
      document.querySelectorAll(".info-ico.aberto").forEach((i) => i.classList.remove("aberto"));
    }
  });
  // capa: escolher arquivo do dispositivo
  $("btn-capa-arquivo").addEventListener("click", () => $("f-cover-file").click());
  $("f-cover-file").addEventListener("change", enviarCapaArquivo);
  $("btn-capa-limpar").addEventListener("click", () => {
    $("f-cover").value = "";
    $("f-cover-file").value = "";
    atualizarPreviewCapa("");
  });
  // ao digitar/colar URL, atualiza o preview
  $("f-cover").addEventListener("input", () => atualizarPreviewCapa($("f-cover").value.trim()));
  $("f-temporada").addEventListener("input", (e) => { e.target.value = e.target.value.replace(/[^0-9]/g, "").slice(0, 2); });
  $("tip-close").addEventListener("click", () => {
    localStorage.setItem("estante:dicas-off", "1");
    $("tipbar").classList.add("hidden");
  });
  $("btn-guia").addEventListener("click", () => $("guia-overlay").classList.remove("hidden"));
  $("btn-guia-close").addEventListener("click", () => {
    localStorage.setItem("estante:guia-v1", "1");
    $("guia-overlay").classList.add("hidden");
  });
  fecharComCliqueFora($("guia-overlay"), () => {
    localStorage.setItem("estante:guia-v1", "1");
    $("guia-overlay").classList.add("hidden");
  });
  $("btn-roll").addEventListener("click", rolarObra);
  $("btn-roll-again").addEventListener("click", rolarObra);
  $("btn-roll-close").addEventListener("click", () => { clearInterval(rollTimer); $("roll-overlay").classList.add("hidden"); });
  fecharComCliqueFora($("roll-overlay"), () => { clearInterval(rollTimer); $("roll-overlay").classList.add("hidden"); });
  $("btn-stats").addEventListener("click", openStats);
  $("btn-stats-close").addEventListener("click", () => $("stats-overlay").classList.add("hidden"));
  $("btn-wrapped-close").addEventListener("click", () => $("wrapped-overlay").classList.add("hidden"));
  fecharComCliqueFora($("wrapped-overlay"), () => $("wrapped-overlay").classList.add("hidden"));
  fecharComCliqueFora($("stats-overlay"), () => $("stats-overlay").classList.add("hidden"));

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!$("overlay").classList.contains("hidden")) closeForm();
      $("profile-overlay").classList.add("hidden");
      $("stats-overlay").classList.add("hidden");
      clearInterval(rollTimer);
      $("roll-overlay").classList.add("hidden");
      $("guia-overlay").classList.add("hidden");
      $("conexoes-overlay").classList.add("hidden");
      chatCom = null;
      $("chat-overlay").classList.add("hidden");
      grupoChatAberto = null;
      $("gchat-overlay").classList.add("hidden");
      $("grupo-overlay").classList.add("hidden");
      $("wrapped-overlay").classList.add("hidden");
    }
  });

  // filtro por tag na barra
  $("tagbar").addEventListener("click", (e) => {
    if (e.target.closest("#tag-toggle")) {
      tagsAbertas = !tagsAbertas;
      localStorage.setItem("estante:tags-abertas", tagsAbertas ? "1" : "0");
      renderTagbar();
      return;
    }
    const chip = e.target.closest(".tagchip");
    if (!chip) return;
    const t = chip.dataset.tag;
    activeTag = (!t || activeTag === t) ? null : t;
    renderTagbar();
    render();
  });

  // delegação de eventos dos cards
  $("list").addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn || btn.dataset.action === "status") return;

    // no modo somente-leitura, só tags, anotações e pastas são interativas
    if (readOnly && !["tag", "notes", "pasta", "voltar-pasta"].includes(btn.dataset.action)) return;

    if (btn.dataset.action === "voltar-amigo") {
      activeAmigo = null;
      carregarMinhasCurtidas().then(render);
      render();
      return;
    }
    if (btn.dataset.action === "curtir") {
      curtirObra(btn.dataset.obra);
      return;
    }
    if (btn.dataset.action === "importar") {
      importarObra(btn.dataset.obra);
      return;
    }
    if (btn.dataset.action === "tile") {
      const alvo = items.find((x) => x.id === btn.dataset.id);
      if (alvo) openForm(alvo);
      return;
    }

    if (btn.dataset.action === "pasta") {
      activeSerie = btn.dataset.serie;
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (btn.dataset.action === "voltar-pasta") {
      activeSerie = null;
      render();
      return;
    }

    if (btn.dataset.action === "tag") {
      const t = btn.dataset.tag;
      activeSerie = null;
      activeTag = activeTag === t ? null : t;
      renderTagbar();
      render();
      return;
    }
    if (btn.dataset.action === "notes") {
      btn.classList.toggle("open");
      return;
    }

    if (activeAmigo && !["tag", "notes"].includes(btn.dataset.action)) return;
    const card = btn.closest("[data-id]");
    if (!card) return;
    const id = card.dataset.id;
    const it = items.find((x) => x.id === id);
    if (!it) return;

    switch (btn.dataset.action) {
      case "capedit": {
        const current = fmtChap(it.chapter);
        btn.outerHTML = `<input class="cap-input mono" data-role="capinput" type="text" inputmode="decimal" value="${current}" aria-label="Novo número do capítulo" />`;
        const input = card.querySelector('[data-role="capinput"]');
        input.focus();
        input.select();
        input.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") input.blur();
          if (ev.key === "Escape") { input.value = current; input.blur(); }
        });
        input.addEventListener("blur", () => {
          const prev = Number(it.chapter);
          const val = parseNum(input.value) ?? prev;
          if (val === prev) { render(); return; }
          aplicarCapitulo(it, val);
          render();
          agendarSalvarCap(id, prev);
        }, { once: true });
        break;
      }
      case "plus":
      case "minus": {
        const delta = btn.dataset.action === "plus" ? 1 : -1;
        const prev = Number(it.chapter);
        aplicarCapitulo(it, Math.round((prev + delta) * 10) / 10);
        render();
        // micro-interação: o número do capítulo "pula"
        const novoNum = document.querySelector(`.card[data-id="${id}"] .cap-num, .card[data-id="${id}"] .cap-num-static`);
        if (novoNum) { novoNum.classList.remove("pulo"); void novoNum.offsetWidth; novoNum.classList.add("pulo"); }
        agendarSalvarCap(id, prev);
        break;
      }
      case "fav": {
        it.favorite = !it.favorite;
        it.updated_at = new Date().toISOString();
        const virou = it.favorite;
        render();
        // micro-interação: a estrela pisca/gira ao favoritar
        const novaFav = document.querySelector(`.card[data-id="${id}"] .fav-btn`);
        if (novaFav && virou) { novaFav.classList.remove("brilho"); void novaFav.offsetWidth; novaFav.classList.add("brilho"); }
        await dbUpdate(id, { favorite: it.favorite });
        break;
      }
      case "edit":
        openForm(it);
        break;
      case "delete": {
        if (confirmDeleteId === id) {
          clearTimeout(confirmTimer);
          confirmDeleteId = null;
          cancelarCapPend(id);
          const obraRemovida = items.find((x) => x.id === id);
          items = items.filter((x) => x.id !== id);
          render();
          renderTagbar();
          // exclusão adiada: 5s para desfazer antes de apagar do banco
          let cancelado = false;
          showToastDesfazer(`"${obraRemovida ? obraRemovida.name : "Obra"}" excluída.`, () => {
            cancelado = true;
            if (obraRemovida) { items.unshift(obraRemovida); render(); renderTagbar(); }
            showToast("Exclusão desfeita. 👍");
          });
          setTimeout(async () => { if (!cancelado) await dbDelete(id); }, 5200);
        } else {
          confirmDeleteId = id;
          clearTimeout(confirmTimer);
          confirmTimer = setTimeout(() => { confirmDeleteId = null; render(); }, 3000);
          render();
        }
        break;
      }
    }
  });

  $("list").addEventListener("change", async (e) => {
    if (readOnly) return;
    const sel = e.target.closest('[data-action="status"]');
    if (!sel) return;
    const id = sel.closest(".card").dataset.id;
    const it = items.find((x) => x.id === id);
    if (!it) return;
    it.status = sel.value;
    it.updated_at = new Date().toISOString();
    render();
    await dbUpdate(id, { status: it.status });
  });
}

// ---------- conexões 👥 ----------
const normalizar = (s) =>
  String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const outroLado = (a) => (a.de === user.id ? a.para : a.de);
const nomeDe = (uid) => nomesConexoes[uid] || "Leitor";
const amigosAceitos = () => conexoes.filter((a) => a.status === "aceita");

async function garantirPerfil() {
  // garante a linha em perfis SEM apagar username, share_enabled ou share_id
  try {
    const { data: atual } = await sb.from("perfis").select("*").eq("user_id", user.id).maybeSingle();
    perfil = atual || null;

    const nickNovo = sessionStorage.getItem("estante:nick-novo");
    // se já existe perfil completo e não há nick novo pra gravar, não precisa reescrever nada
    const precisaGravarNick = nickNovo && !(atual && atual.username);
    if (atual && !precisaGravarNick) {
      // perfil já existe e nada a mudar — só limpa o nick pendente
      if (nickNovo) sessionStorage.removeItem("estante:nick-novo");
      return;
    }

    // mescla com o existente para não zerar outros campos
    const payload = { ...(atual || {}), user_id: user.id, display_name: displayName(user) };
    if (precisaGravarNick) payload.username = nickNovo;

    const { data: novo } = await sb.from("perfis")
      .upsert(payload, { onConflict: "user_id" }).select().maybeSingle();
    if (novo) perfil = novo;
    if (nickNovo) sessionStorage.removeItem("estante:nick-novo");
  } catch {}
}

async function carregarConexoes() {
  const { data, error } = await sb.from("amizades").select("*");
  if (error) { conexoes = []; return; }
  conexoes = data || [];
  const ids = [...new Set(conexoes.map(outroLado))];
  if (ids.length) {
    const { data: nomes } = await sb.from("perfis")
      .select("user_id,display_name").in("user_id", ids);
    (nomes || []).forEach((p) => { nomesConexoes[p.user_id] = p.display_name || "Leitor"; });
  }
  const pend = conexoes.filter((a) => a.status === "pendente" && a.para === user.id).length;
  atualizarBadgeConvites(pend);
  renderAmigosBar();
}

const pendentesRecebidos = () => conexoes.filter((a) => a.status === "pendente" && a.para === user.id).length;

function atualizarBadgeConvites(pend) {
  const n = pend ?? pendentesRecebidos();
  document.querySelectorAll(".con-badge").forEach((el) => { el.textContent = n ? String(n) : ""; });
}

// ---------- trilha 🛤 ----------
async function carregarTrilha() {
  if (trilhaCache.carregando) return;
  trilhaCache.carregando = true;
  try {
    const ids = amigosAceitos().map(outroLado);
    if (!ids.length) { trilhaCache = { dados: [], quando: Date.now(), carregando: false }; return; }
    const { data } = await sb.from("obras")
      .select("user_id,name,chapter,last_chapter,updated_at")
      .in("user_id", ids);
    const minhas = {};
    for (const it of items) minhas[normalizar(it.name)] = it;
    const gruposTrilha = {};
    (data || []).forEach((o) => {
      const k = normalizar(o.name);
      if (!minhas[k]) return; // só obras que EU também tenho
      (gruposTrilha[k] = gruposTrilha[k] || []).push(o);
    });
    trilhaCache.dados = Object.entries(gruposTrilha).map(([k, amigosNaObra]) => {
      const minha = minhas[k];
      const parts = [
        { nome: "Você", eu: true, cap: Number(minha.chapter) || 0, updated_at: minha.updated_at },
        ...amigosNaObra.map((o) => ({
          nome: nomeDe(o.user_id), eu: false, cap: Number(o.chapter) || 0, updated_at: o.updated_at,
        })),
      ].sort((a, b) => b.cap - a.cap);
      const final = Math.max(
        Number(minha.last_chapter) || 0,
        ...amigosNaObra.map((o) => Number(o.last_chapter) || 0)
      ) || null;
      return { obra: minha, parts, final };
    }).sort((a, b) => b.parts.length - a.parts.length);
    trilhaCache.quando = Date.now();
  } catch {}
  trilhaCache.carregando = false;
}

function renderTrilha(root) {
  if (!amigosAceitos().length) {
    root.innerHTML = `<div class="empty"><div class="kao">(o´▽\`o)</div>
      <div class="big display">Trilha vazia</div>
      <p>Adicione amigos em 👥 Conexões — a trilha compara o capítulo de cada um nas obras em comum.</p></div>`;
    return;
  }
  const velho = Date.now() - trilhaCache.quando > 60000;
  if ((velho || !trilhaCache.quando) && !trilhaCache.carregando) {
    carregarTrilha().then(render);
  }
  if (!trilhaCache.quando) {
    root.innerHTML = skeletonHTML(2);
    return;
  }
  const q = query.trim().toLowerCase();
  const dados = q
    ? trilhaCache.dados.filter((d) => d.obra.name.toLowerCase().includes(q))
    : trilhaCache.dados;
  if (!dados.length) {
    root.innerHTML = `<div class="empty"><div class="kao">(¬_¬ )</div>
      <div class="big display">Nenhuma obra em comum</div>
      <p>Quando você e um amigo tiverem a mesma obra (importe com ➕ na estante dele!), a corrida aparece aqui.</p></div>`;
    return;
  }
  root.innerHTML = '<div class="cards">' + dados.map((d) => {
    const it = d.obra;
    const initial = ((it.name || "?").trim()[0] || "?").toUpperCase();
    const cover = it.cover_url
      ? `<img class="cover" src="${esc(it.cover_url)}" alt="" loading="lazy" decoding="async" onerror="this.style.display='none'" />`
      : `<div class="cover cover-ph display" aria-hidden="true">${esc(initial)}</div>`;
    const trackMax = Math.max(d.final || 0, ...d.parts.map((p) => p.cap), 1);
    const linhas = d.parts.map((p, i) => `
      <div class="trilha-row">
        <span class="trilha-nome" title="${esc(p.nome)}">${i === 0 && p.cap > 0 ? "👑 " : ""}${esc(p.nome)}</span>
        <div class="trilha-bar"><div class="trilha-fill ${p.eu ? "eu" : ""}" style="width:${Math.min(100, (p.cap / trackMax) * 100)}%"></div></div>
        <span class="trilha-cap mono">cap. ${fmtChap(p.cap)}</span>
      </div>`).join("");
    return `
      <article class="card st-${esc(it.status)}">
        <div class="trilha-head">
          ${cover}
          <div style="min-width:0;">
            <h3 class="card-title display">${esc(it.name)}</h3>
            <div class="pasta-meta mono">${d.parts.length} na corrida${d.final ? ` · 🏁 cap. ${fmtChap(d.final)}` : ""}</div>
          </div>
        </div>
        <div class="trilha-rows">${linhas}</div>
      </article>`;
  }).join("") + "</div>";
}

let atividadeQuando = 0;
async function carregarAtividadeAmigos(forcar) {
  if (!forcar && Date.now() - atividadeQuando < 60000) return false;
  atividadeQuando = Date.now(); // marca antes do await: evita buscas paralelas
  const idsAmigos = amigosAceitos().map(outroLado);
  ultAtividade = {};
  if (idsAmigos.length) {
    const { data: ult } = await sb.from("obras")
      .select("user_id,name,chapter,status,updated_at")
      .in("user_id", idsAmigos)
      .order("updated_at", { ascending: false })
      .limit(80);
    (ult || []).forEach((o) => { if (!ultAtividade[o.user_id]) ultAtividade[o.user_id] = o; });
  }
  return true;
}

function cardPerfilAmigoHTML(uid) {
  const nome = nomeDe(uid);
  const u = ultAtividade[uid];
  const verbo = u ? ({ lendo: "📖 lendo", comecar: "🕐 na fila:", finalizado: "🏁 finalizou" }[u.status] || "✏️ mexeu em") : "";
  return `<article class="card con-perfil" data-uid="${uid}">
    <div class="card-top">
      <span class="user-badge" style="transform:none;">
        <span class="user-badge-label" style="background:var(--social);">Amigo</span>
        <span class="display" style="font-size:1.1rem;">${esc(nome)}</span>
      </span>
      <span class="chatbtn-solo ${naoLidas.has(uid) ? "dot" : ""}"></span>
    </div>
    ${u ? `<p class="con-ult" style="margin:10px 0 0;">${verbo} <b>${esc(u.name)}</b> · cap. ${fmtChap(u.chapter)} · ${tempoRel(u.updated_at)}</p>`
        : `<p class="con-ult" style="margin:10px 0 0;">sem atividade recente</p>`}
    <div class="card-bottom">
      <button class="con-btn" data-af="estante" data-uid="${uid}"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg> Ver estante</button>
      <button class="con-btn ${naoLidas.has(uid) ? "pulsa" : ""}" data-af="chat" data-uid="${uid}"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg> Chat${naoLidas.has(uid) ? " ●" : ""}</button>
    </div>
  </article>`;
}

// sidebar de troca rápida entre amigos
function sidebarAmigosHTML(uidAtivo) {
  const amigos = amigosAceitos();
  return `<div class="social-side">
    <h4>Trocar de amigo</h4>
    ${amigos.map((a) => {
      const uid = outroLado(a);
      const nome = nomeDe(uid);
      return `<button class="side-item ${uid === uidAtivo ? "ativo" : ""}" data-af="estante" data-uid="${uid}">
        <span class="side-ini">${esc((nome.trim()[0] || "?").toUpperCase())}</span>
        <span class="side-nome">${esc(nome)}</span>
        ${naoLidas.has(uid) ? '<span class="side-dot"></span>' : ""}
      </button>`;
    }).join("")}
    <button class="side-add" data-af2="gerenciar">+ Amigo</button>
  </div>`;
}

// ---------- grupos 🫂 ----------
async function carregarGrupos() {
  try {
    const { data: gm } = await sb.from("grupo_membros").select("grupo_id").eq("user_id", user.id);
    const ids = (gm || []).map((x) => x.grupo_id);
    if (!ids.length) { grupos = []; return; }
    const { data } = await sb.from("grupos").select("*").in("id", ids).order("created_at", { ascending: false });
    grupos = data || [];
    // membros de cada grupo
    const { data: todos } = await sb.from("grupo_membros").select("grupo_id,user_id").in("grupo_id", ids);
    const outrosIds = [...new Set((todos || []).map((m) => m.user_id))].filter((u) => !nomesConexoes[u] && u !== user.id);
    if (outrosIds.length) {
      const { data: nomes } = await sb.from("perfis").select("user_id,display_name").in("user_id", outrosIds);
      (nomes || []).forEach((p) => { nomesConexoes[p.user_id] = p.display_name || "Leitor"; });
    }
    membrosCache = {};
    (todos || []).forEach((m) => {
      (membrosCache[m.grupo_id] = membrosCache[m.grupo_id] || []).push(m.user_id);
    });
  } catch { grupos = []; }
}

const nomeMembro = (uid) => uid === user.id ? "Você" : (nomesConexoes[uid] || "Leitor");
const limparNick = (v) => String(v || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9_]/g, "").slice(0, 20);

function renderGrupos(root) {
  const temGrupos = grupos.length > 0;
  root.innerHTML = (temGrupos
    ? `<div class="amigos-switcher">${grupos.map((g) => `<button class="side-item" data-grupo="${g.id}">
        <span class="side-ini">${esc(g.emoji || "📚")}</span>
        <span class="side-nome">${esc(g.nome)}</span></button>`).join("")}<button class="side-add" data-grupo-novo="1">+ Grupo</button></div>`
    : "")
    + `<div>${gruposMainHTML()}</div>`;
}

function gruposMainHTML() {
  if (!grupos.length) {
    return `<div class="empty"><div class="kao">(=^･ω･^=)</div>
      <div class="big display">Nenhum grupo ainda</div>
      <p>Crie um grupo para dividir leituras e conversar com vários amigos de uma vez.</p>
      <p style="margin-top:14px;"><button class="btn-primary" data-grupo-novo="1" style="flex:none;padding:12px 20px;">🫂 Criar meu primeiro grupo</button></p></div>`;
  }
  return grupos.map((g) => {
    const mem = membrosCache[g.id] || [];
    const souDono = g.dono === user.id;
    const avatares = mem.slice(0, 5).map((uid) =>
      `<span class="grupo-av" title="${esc(nomeMembro(uid))}">${esc((nomeMembro(uid).trim()[0] || "?").toUpperCase())}</span>`).join("");
    return `<article class="grupo-card" data-gid="${g.id}">
      <div class="grupo-head">
        <span class="grupo-emoji">${esc(g.emoji || "📚")}</span>
        <div style="flex:1;min-width:0;">
          <h3 class="grupo-nome display">${esc(g.nome)}</h3>
          <div class="grupo-membros">${mem.length} ${mem.length === 1 ? "membro" : "membros"}${souDono ? " · você é o dono" : ""}</div>
        </div>
      </div>
      <div class="grupo-avatares">${avatares}${mem.length > 5 ? `<span class="grupo-av">+${mem.length - 5}</span>` : ""}</div>
      <div class="card-bottom" style="border-top:2px dashed rgba(var(--ink-rgb), 0.25);margin-top:12px;padding-top:11px;">
        <button class="con-btn" data-gchat="${g.id}"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg> Chat do grupo</button>
        ${souDono ? `<button class="con-btn" data-gconvidar="${g.id}">➕ Convidar</button>` : ""}
        <span class="spacer"></span>
        <button class="con-btn no" data-gsair="${g.id}">${souDono ? "🗑 Apagar" : "🚪 Sair"}</button>
      </div>
    </article>`;
  }).join("");
}

function abrirModalGrupo() {
  $("g-nome").value = "";
  $("g-emoji").value = "📚";
  const amigos = amigosAceitos();
  $("g-amigos").innerHTML = amigos.length
    ? amigos.map((a) => {
        const uid = outroLado(a);
        return `<button type="button" class="chip" data-conv="${uid}" style="justify-content:flex-start;">☐ ${esc(nomeDe(uid))}</button>`;
      }).join("")
    : `<span class="con-vazio">Você ainda não tem amigos para convidar — o grupo começa só com você.</span>`;
  $("grupo-overlay").classList.remove("hidden");
  $("g-nome").focus();
}

async function criarGrupo() {
  const nome = $("g-nome").value.trim();
  if (!nome) { showToast("Dê um nome ao grupo."); return; }
  const emoji = $("g-emoji").value.trim() || "📚";
  const convidados = [...document.querySelectorAll('#g-amigos .chip.on')].map((c) => c.dataset.conv);
  $("btn-grupo-save").disabled = true;
  try {
    const { data: g, error } = await sb.from("grupos").insert({ nome, emoji, dono: user.id }).select().single();
    if (error) throw error;
    // dono + convidados como membros
    const linhas = [{ grupo_id: g.id, user_id: user.id, papel: "dono" },
      ...convidados.map((uid) => ({ grupo_id: g.id, user_id: uid, papel: "membro" }))];
    await sb.from("grupo_membros").insert(linhas);
    $("grupo-overlay").classList.add("hidden");
    showToast(`Grupo "${nome}" criado! 🫂`);
    await carregarGrupos();
    if (tab === "grupos") render();
  } catch (e) {
    showToast("Não foi possível criar o grupo.");
  } finally { $("btn-grupo-save").disabled = false; }
}

async function sairDoGrupo(gid) {
  const g = grupos.find((x) => x.id === gid);
  if (!g) return;
  const souDono = g.dono === user.id;
  const msg = souDono ? `Apagar o grupo "${g.nome}"? Isso remove para todos.` : `Sair do grupo "${g.nome}"?`;
  if (!confirm(msg)) return;
  if (souDono) await sb.from("grupos").delete().eq("id", gid);
  else await sb.from("grupo_membros").delete().eq("grupo_id", gid).eq("user_id", user.id);
  await carregarGrupos();
  if (tab === "grupos") render();
  showToast(souDono ? "Grupo apagado." : "Você saiu do grupo.");
}

// chat do grupo
async function abrirChatGrupo(gid) {
  const g = grupos.find((x) => x.id === gid);
  if (!g) return;
  grupoChatAberto = gid;
  $("gchat-nome").textContent = (g.emoji || "🫂") + " " + g.nome;
  $("gchat-msgs").innerHTML = '<div class="loading mono">carregando…</div>';
  $("gchat-overlay").classList.remove("hidden");
  const { data } = await sb.from("grupo_mensagens").select("*")
    .eq("grupo_id", gid).order("created_at", { ascending: true }).limit(120);
  $("gchat-msgs").innerHTML = (data && data.length)
    ? data.map(gmsgHTML).join("")
    : '<p class="con-vazio">Nenhuma mensagem ainda — quebra o gelo! 👋</p>';
  $("gchat-msgs").scrollTop = $("gchat-msgs").scrollHeight;
  setTimeout(() => $("gchat-input").focus(), 50);
}

function gmsgHTML(m) {
  const d = new Date(m.created_at);
  const hora = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const minha = m.de === user.id;
  const autor = minha ? "" : `<span class="msg-autor">${esc(nomeMembro(m.de))}</span>`;
  return `<div class="msg-group ${minha ? "minha" : ""}">${autor}<div class="msg ${minha ? "minha" : ""}">${esc(m.texto)}<span class="hora mono">${hora}</span></div></div>`;
}

async function enviarMsgGrupo() {
  const texto = $("gchat-input").value.trim();
  if (!texto || !grupoChatAberto) return;
  $("gchat-input").value = "";
  const box = $("gchat-msgs");
  if (box.querySelector(".con-vazio")) box.innerHTML = "";
  box.insertAdjacentHTML("beforeend", gmsgHTML({ de: user.id, texto, created_at: new Date().toISOString() }));
  box.scrollTop = box.scrollHeight;
  const { error } = await sb.from("grupo_mensagens").insert({ grupo_id: grupoChatAberto, texto });
  if (error) showToast("A mensagem não foi enviada.");
}

function chipsAmigosHTML(uidAtivo) {
  return `<div class="amigosbar">` + amigosAceitos().map((a) => {
    const uid = outroLado(a);
    const nome = nomeDe(uid);
    return `<span class="amigo-chip ${uid === uidAtivo ? "ativo" : ""}">
      <button data-af="estante" data-uid="${uid}" title="Ver a estante de ${esc(nome)}">
        <span class="ini display">${esc((nome.trim()[0] || "?").toUpperCase())}</span>${esc(nome.split(" ")[0])}
      </button>
      <button class="chatbtn ${naoLidas.has(uid) ? "dot" : ""}" data-af="chat" data-uid="${uid}"
        title="Chat com ${esc(nome)}"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg></button>
    </span>`;
  }).join("") + `</div>`;
}

function renderAmigosBar() {
  // switcher agora vive na aba Amigos — só re-renderiza se ela estiver visível
  if (tab === "amigos" || activeAmigo) render();
}

async function abrirConexoes() {
  if (grupoParaConvidar) {
    const g = grupos.find((x) => x.id === grupoParaConvidar);
    const cab = document.querySelector("#conexoes-overlay h2");
    if (cab) cab.textContent = "➕ Convidar para " + ((g && g.nome) || "o grupo");
  } else {
    const cab = document.querySelector("#conexoes-overlay h2");
    if (cab) cab.textContent = "👥 Conexões";
  }
  $("conexoes-overlay").classList.remove("hidden");
  $("conexoes-body").innerHTML = '<div class="loading mono">carregando…</div>';
  await carregarConexoes();
  await carregarAtividadeAmigos(true);
  // visualizações da estante
  try {
    const { data } = await sb.from("visitas").select("total").maybeSingle();
    $("views-box").textContent = `👁 ${data ? data.total : 0} visualizações na sua estante`;
  } catch { $("views-box").textContent = "👁 0 visualizações na sua estante"; }
  renderConexoes();
}

function renderConexoes() {
  const recebidos = conexoes.filter((a) => a.status === "pendente" && a.para === user.id);
  const enviados = conexoes.filter((a) => a.status === "pendente" && a.de === user.id);
  const amigos = amigosAceitos();
  const item = (uid, botoes) =>
    `<div class="con-item" data-uid="${uid}"><span class="con-nome">${esc(nomeDe(uid))}</span>${botoes}</div>`;

  $("conexoes-body").innerHTML = `
    ${recebidos.length ? `<p class="con-sec">Pedidos recebidos</p>` +
      recebidos.map((a) => item(a.de,
        `<button class="con-btn ok" data-con="aceitar" data-id="${a.id}">Aceitar</button>
         <button class="con-btn no" data-con="recusar" data-id="${a.id}">Recusar</button>`)).join("") : ""}
    ${enviados.length ? `<p class="con-sec">Convites enviados</p>` +
      enviados.map((a) => item(a.para,
        `<span class="con-vazio">aguardando…</span>
         <button class="con-btn no" data-con="recusar" data-id="${a.id}">Cancelar</button>`)).join("") : ""}
    <p class="con-sec">Amigos · ${amigos.length}</p>
    ${amigos.length ? amigos.map((a) => { const uid = outroLado(a);
      const u = ultAtividade[uid];
      const verbo = u ? ({ lendo: "📖 lendo", comecar: "🕐 na fila:", finalizado: "🏁 finalizou" }[u.status] || "✏️ mexeu em") : "";
      const atv = u ? `<span class="con-ult">${verbo} <b>${esc(u.name)}</b> · cap. ${fmtChap(u.chapter)} · ${tempoRel(u.updated_at)}</span>` : "";
      return item(uid,
      `<button class="con-btn" data-con="estante" data-uid2="${uid}">📚 Estante</button>
       <button class="con-btn" data-con="chat" data-uid2="${uid}">💬 Chat</button>
       <button class="con-btn no" data-con="recusar" data-id="${a.id}" title="Desfazer amizade">✕</button>${atv}`); }).join("")
      : `<p class="con-vazio">Nenhum amigo ainda — adicione alguém pelo @nick acima!</p>`}
  `;
}

async function convidarAmigo() {
  const nick = limparNick($("con-nick").value);
  if (!nick) { showToast("Digite o @nick do seu amigo."); return; }
  if (nick.length < 3) { showToast("O @nick precisa ter ao menos 3 caracteres."); return; }
  $("btn-convidar").disabled = true;
  try {
    const { data, error } = await sb.rpc("buscar_por_nick", { nick });
    if (error) throw error;
    const achado = data && data[0];
    if (!achado) { showToast(`Ninguém com o @${nick}. Confira se digitou certo.`); return; }
    if (achado.user_id === user.id) { showToast("Esse é o seu próprio @nick 😅"); return; }

    // convite para GRUPO (veio do botão ➕ Convidar de um grupo)
    if (grupoParaConvidar) {
      const { error: eg } = await sb.from("grupo_membros")
        .insert({ grupo_id: grupoParaConvidar, user_id: achado.user_id, papel: "membro" });
      $("con-nick").value = "";
      if (eg) showToast(/duplicate|unique/i.test(eg.message) ? "Essa pessoa já está no grupo." : "Não foi possível adicionar.");
      else {
        nomesConexoes[achado.user_id] = achado.display_name;
        showToast(`${achado.display_name} entrou no grupo! 🫂`);
        await carregarGrupos();
      }
      return;
    }

    const { error: e2 } = await sb.from("amizades").insert({ de: user.id, para: achado.user_id });
    if (e2) {
      showToast(/duplicate|unique/i.test(e2.message) ? "Vocês já têm um convite ou amizade." : "Não foi possível convidar.");
      return;
    }
    nomesConexoes[achado.user_id] = achado.display_name;
    $("con-nick").value = "";
    showToast(`Convite enviado para @${nick}!`);
    await carregarConexoes();
    renderConexoes();
  } catch { showToast("Erro ao buscar o @nick."); }
  finally { $("btn-convidar").disabled = false; }
}

async function acaoConexao(acao, id, uid) {
  if (acao === "aceitar") {
    const { error } = await sb.from("amizades").update({ status: "aceita" }).eq("id", id);
    showToast(error ? "Não foi possível aceitar." : "Amizade aceita! 🎉");
  } else if (acao === "recusar") {
    const { error } = await sb.from("amizades").delete().eq("id", id);
    if (error) showToast("Não foi possível remover.");
  } else if (acao === "estante") {
    $("conexoes-overlay").classList.add("hidden");
    await abrirEstanteAmigo(uid);
    return;
  } else if (acao === "chat") {
    abrirChat(uid);
    return;
  }
  await carregarConexoes();
  renderConexoes();
}

async function abrirEstanteAmigo(uid) {
  if (activeAmigo && activeAmigo.id === uid) return;
  tab = "amigos";
  localStorage.setItem("estante:tab", tab);
  activeAmigo = { id: uid, nome: nomeDe(uid) };
  activeSerie = null;
  $("list").innerHTML = skeletonHTML(3);
  const { data: obras } = await sb.from("obras").select("*")
    .eq("user_id", uid).order("updated_at", { ascending: false });
  amigoObras = obras || [];
  curtidasMap = {};
  const ids = amigoObras.map((o) => o.id);
  const { data: likes } = ids.length
    ? await sb.from("curtidas").select("obra_id,user_id").in("obra_id", ids)
    : { data: [] };
  (likes || []).forEach((c) => {
    curtidasMap[c.obra_id] = curtidasMap[c.obra_id] || { n: 0, eu: false };
    curtidasMap[c.obra_id].n++;
    if (c.user_id === user.id) curtidasMap[c.obra_id].eu = true;
  });
  sb.rpc("registrar_visita", { dono_id: uid }).then(() => {}, () => {});
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function curtirObra(obraId) {
  const c = curtidasMap[obraId] || { n: 0, eu: false };
  if (c.eu) {
    c.n = Math.max(0, c.n - 1); c.eu = false;
    curtidasMap[obraId] = c; render();
    await sb.from("curtidas").delete().eq("obra_id", obraId).eq("user_id", user.id);
  } else {
    c.n++; c.eu = true;
    curtidasMap[obraId] = c; render();
    const { error } = await sb.from("curtidas").insert({ obra_id: obraId });
    if (error) { c.n = Math.max(0, c.n - 1); c.eu = false; render(); showToast("Não foi possível curtir."); }
  }
}

async function carregarMinhasCurtidas() {
  try {
    const ids = items.map((i) => i.id);
    if (!ids.length) { curtidasMap = {}; return; }
    const { data } = await sb.from("curtidas").select("obra_id").in("obra_id", ids);
    curtidasMap = {};
    (data || []).forEach((c) => {
      curtidasMap[c.obra_id] = curtidasMap[c.obra_id] || { n: 0, eu: false };
      curtidasMap[c.obra_id].n++;
    });
  } catch {}
}

// ---------- chat 💬 ----------
function abrirChat(uid) {
  naoLidas.delete(uid);
  renderAmigosBar();
  chatCom = { id: uid, nome: nomeDe(uid) };
  $("chat-nome").textContent = "💬 " + chatCom.nome;
  $("chat-msgs").innerHTML = '<div class="loading mono">carregando…</div>';
  $("chat-overlay").classList.remove("hidden");
  carregarChat();
  setTimeout(() => $("chat-input").focus(), 50);
}

async function carregarChat() {
  if (!chatCom) return;
  const f = chatCom.id;
  const { data, error } = await sb.from("mensagens")
    .select("*")
    .or(`and(de.eq.${user.id},para.eq.${f}),and(de.eq.${f},para.eq.${user.id})`)
    .order("created_at", { ascending: true })
    .limit(100);
  if (error) { $("chat-msgs").innerHTML = '<p class="con-vazio">Erro ao carregar o chat.</p>'; return; }
  $("chat-msgs").innerHTML = (data && data.length)
    ? data.map(msgHTML).join("")
    : '<p class="con-vazio">Nenhuma mensagem ainda — diga oi! 👋</p>';
  $("chat-msgs").scrollTop = $("chat-msgs").scrollHeight;
}

function msgHTML(m) {
  const d = new Date(m.created_at);
  const hora = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const minha = m.de === user.id;
  return `<div class="msg-group ${minha ? "minha" : ""}"><div class="msg ${minha ? "minha" : ""}">${esc(m.texto)}<span class="hora mono">${hora}</span></div></div>`;
}

async function enviarMensagem() {
  const texto = $("chat-input").value.trim();
  if (!texto || !chatCom) return;
  $("chat-input").value = "";
  const box = $("chat-msgs");
  if (box.querySelector(".con-vazio")) box.innerHTML = "";
  box.insertAdjacentHTML("beforeend", msgHTML({ de: user.id, texto, created_at: new Date().toISOString() }));
  box.scrollTop = box.scrollHeight;
  const { error } = await sb.from("mensagens").insert({ para: chatCom.id, texto });
  if (error) showToast("A mensagem não foi enviada — vocês precisam ser amigos.");
}

// ---------- dicas 💡 ----------
const DICAS = [
  'Toque no número do capítulo pra digitá-lo direto — sem apertar + várias vezes.',
  'Preencha o Cap. final e ganhe barra de progresso + aviso de quantos faltam.',
  'Dê o mesmo nome de Pasta a duas obras e elas viram uma pilha 📁.',
  'No formulário, o 🔎 busca quantos capítulos a obra já lançou.',
  'Na aba 🛤 Trilha você vê em que capítulo cada amigo está nas obras em comum.',
  'Na estante de um amigo, toque em ➕ pra importar a obra como compartilhada.',
  'Prefere ver capas? O botão ▦ Grade vira sua estante numa prateleira.',
  'Indeciso? O 🎲 Sortear escolhe sua próxima leitura da fila.',
  'Toque numa tag pra filtrar a estante por ela.',
  'Anotações ficam recolhidas no card — toque nelas pra expandir.',
  'No ⚙ Perfil você gera um link público da estante pra compartilhar.',
  'Abra o 📊 Stats pra ver o gráfico semanal e suas conquistas 🏆.',
  'Ordene por "Atrasados" pra ver o que mais acumulou capítulo.',
  'Enter em qualquer campo do formulário já salva a obra.',
  'Em 👥 Conexões você convida amigos, curte obras deles e conversa no chat.',
];

function mostrarDica() {
  if (localStorage.getItem("estante:dicas-off")) return;
  $("tip-text").textContent = DICAS[Math.floor(Math.random() * DICAS.length)];
  $("tipbar").classList.remove("hidden");
}

// ---------- roleta 🎲 ----------
let rollTimer = null;

function rolarObra() {
  const fila = items.filter((it) => it.status === "comecar");
  const pool = fila.length ? fila : items;
  if (!pool.length) { showToast("Adicione obras primeiro!"); return; }

  $("roll-overlay").classList.remove("hidden");
  const body = $("roll-body");
  const escolhida = pool[Math.floor(Math.random() * pool.length)];
  const origem = fila.length ? "Da sua fila de leitura" : "Da sua estante";

  const revelar = () => {
    const capa = escolhida.cover_url
      ? `<img class="roll-cover" src="${esc(escolhida.cover_url)}" alt="" onerror="this.style.display='none'" />`
      : `<div class="roll-cover roll-cover-ph display">${esc(((escolhida.name || "?").trim()[0] || "?").toUpperCase())}</div>`;
    body.innerHTML = `
      <p style="font-size:12px;font-weight:700;color:var(--muted);margin:0;">${origem}:</p>
      ${capa}
      <div class="roll-name display">${esc(escolhida.name)}</div>
      <div class="roll-meta">
        <span class="status-static ${esc(escolhida.status)}">${statusLabel(escolhida, escolhida.status)}</span>
        <span class="cap-total mono">CAP. ${fmtChap(escolhida.chapter)}</span>
        ${escolhida.link ? `<a class="card-link" href="${esc(escolhida.link)}" target="_blank" rel="noopener noreferrer">Ler agora ↗</a>` : ""}
      </div>`;
  };

  const reduzMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  clearInterval(rollTimer);
  if (reduzMotion || pool.length === 1) { revelar(); return; }

  // suspense: cicla nomes antes de revelar
  let voltas = 0;
  body.innerHTML = `<div class="roll-name display" style="color:var(--muted)">?</div>`;
  rollTimer = setInterval(() => {
    const aleatoria = pool[Math.floor(Math.random() * pool.length)];
    body.querySelector(".roll-name").textContent = aleatoria.name;
    voltas++;
    if (voltas >= 10) {
      clearInterval(rollTimer);
      revelar();
    }
  }, 90);
}

// ---------- buscar total de capítulos ----------
// AniList primeiro (libera acesso do navegador). Se não achar, tenta o
// MangaDex via proxy CORS (a API deles não libera chamada direta do site).
async function buscarViaAniList(nome) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8000);
  const res = await fetch("https://graphql.anilist.co", {
    method: "POST",
    signal: ctrl.signal,
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      query: `query ($q: String) { Media(search: $q, type: MANGA) { title { english romaji } chapters status coverImage { large } } }`,
      variables: { q: nome },
    }),
  }).finally(() => clearTimeout(t));
  if (!res.ok) throw new Error("anilist");
  const j = await res.json();
  const m = j && j.data && j.data.Media;
  if (!m) return null;
  const estado = ({ FINISHED: "finalizada", RELEASING: "lancamento", HIATUS: "pausada", CANCELLED: "pausada" })[m.status] || "lancamento";
  return {
    titulo: m.title.english || m.title.romaji || nome,
    total: m.chapters || 0,
    pub: estado,
    estadoTxt: ({ finalizada: "finalizada", lancamento: "em lançamento", pausada: "em hiato" })[estado],
    capa: (m.coverImage && m.coverImage.large) || null,
  };
}

// Preferimos a Edge Function 'buscar-mangadex' do Supabase, que chama o
// MangaDex direto do backend (sem CORS, sem depender de proxy de terceiro).
// Se ela ainda não foi implantada (ou falhar), caímos para os proxies
// públicos como reserva — assim o app continua funcionando mesmo antes do
// deploy da função. Veja supabase-edge-function/index.ts e o README.
const MANGADEX_BASE = "https://api.mangadex.org";
const PROXIES = [
  (u) => "https://api.codetabs.com/v1/proxy/?quest=" + encodeURIComponent(u),
  (u) => "https://api.allorigins.win/raw?url=" + encodeURIComponent(u),
  (u) => "https://corsproxy.org/?url=" + encodeURIComponent(u),
];
const fetchComTimeout = (url, ms = 8000) => {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  return fetch(url, { signal: ctrl.signal }).finally(() => clearTimeout(t));
};
const proxyFetch = async (url) => {
  let ultimoErro;
  for (const montar of PROXIES) {
    try {
      const r = await fetchComTimeout(montar(url));
      if (!r.ok) { ultimoErro = new Error("HTTP " + r.status); continue; }
      const txt = await r.text();
      try { return JSON.parse(txt); }
      catch { ultimoErro = new Error("resposta inválida"); continue; }
    } catch (e) { ultimoErro = e; }
  }
  throw ultimoErro || new Error("todos os proxies falharam");
};

// path = caminho + query string da API do MangaDex, ex: "/manga?title=..."
const mangadexFetch = async (path) => {
  if (sb) {
    try {
      const { data, error } = await sb.functions.invoke("buscar-mangadex", { body: { path } });
      if (!error && data) return data;
    } catch { /* Edge Function indisponível, cai para o proxy público */ }
  }
  return proxyFetch(MANGADEX_BASE + path);
};

async function buscarViaMangaDex(nome) {
  const path = "/manga?limit=5&order[relevance]=desc"
    + "&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica&contentRating[]=pornographic"
    + "&includes[]=cover_art"
    + "&title=" + encodeURIComponent(nome);
  const bj = await mangadexFetch(path);
  const lista = (bj && bj.data) || [];
  if (!lista.length) return null;
  const manga = lista.find((m) => m.attributes && m.attributes.lastChapter) || lista[0];
  const titulo = manga.attributes.title.en || Object.values(manga.attributes.title)[0] || nome;
  let total = manga.attributes.lastChapter ? parseFloat(manga.attributes.lastChapter) : 0;
  if (isNaN(total)) total = 0;

  // obra em lançamento: lastChapter vem vazio, então pegamos o maior capítulo já publicado
  if (!total) {
    try {
      const feedPath = `/manga/${manga.id}/feed?limit=1&order[chapter]=desc`
        + "&translatedLanguage[]=pt-br&translatedLanguage[]=en"
        + "&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica";
      const fj = await mangadexFetch(feedPath);
      const c = fj && fj.data && fj.data[0];
      if (c && c.attributes && c.attributes.chapter) total = parseFloat(c.attributes.chapter) || 0;
    } catch { /* sem feed, segue com 0 */ }
  }
  const estado = ({ completed: "finalizada", ongoing: "lancamento", hiatus: "pausada", cancelled: "pausada" })[manga.attributes.status] || "lancamento";
  // capa: o relationship cover_art traz o fileName; a URL segue o padrão do MangaDex
  let capa = null;
  try {
    const cov = (manga.relationships || []).find((r) => r.type === "cover_art");
    if (cov && cov.attributes && cov.attributes.fileName) {
      capa = `https://uploads.mangadex.org/covers/${manga.id}/${cov.attributes.fileName}.512.jpg`;
    }
  } catch { /* sem capa, segue */ }
  return {
    titulo,
    total: isNaN(total) ? 0 : total,
    aprox: !manga.attributes.lastChapter && total > 0, // veio do feed = "último publicado"
    pub: estado,
    estadoTxt: ({ finalizada: "finalizada", lancamento: "em lançamento", pausada: "em hiato" })[estado],
    capa,
  };
}

async function buscarCapitulos() {
  const nome = $("f-name").value.trim();
  if (!nome) { showToast("Digite o nome da obra primeiro."); return; }
  const btn = $("btn-buscar-caps");
  const rotulo = btn.dataset.rotulo || btn.textContent;
  btn.dataset.rotulo = rotulo;
  btn.disabled = true;
  btn.textContent = "🔎 buscando… (até ~15s)";
  try {
    let r = null;
    // MangaDex primeiro: acompanha as scans, então tem o número mais ATUAL.
    // AniList é reserva (só cataloga capítulos oficiais, costuma atrasar).
    for (const fn of [buscarViaMangaDex, buscarViaAniList]) {
      try {
        const parcial = await fn(nome);
        if (parcial && parcial.total > 0) { r = parcial; break; }
        if (parcial && !r) r = parcial; // guarda o título achado, segue tentando o total
      } catch { /* tenta o próximo provedor */ }
    }
    if (!r) { showToast("Não encontrei essa obra. Tente o nome em inglês."); return; }
    if (!r.total) {
      // achou a obra mas nenhum provedor tinha a contagem — deixa preencher na mão
      mostrarAvancado(true);
      formPub = r.pub;
      refreshFormChips();
      $("f-last").focus();
      showToast(`"${r.titulo}" (${r.estadoTxt}): contagem indisponível, preencha o final na mão.`);
      return;
    }

    mostrarAvancado(true);
    $("f-last").value = String(Math.min(99999, r.total));
    formPub = r.pub;
    refreshFormChips();
    // capa automática: preenche só se o usuário ainda não colocou uma
    let comCapa = "";
    if (r.capa && !$("f-cover").value.trim()) {
      $("f-cover").value = r.capa;
      atualizarPreviewCapa(r.capa);
      comCapa = " + capa";
    }
    showToast(`"${r.titulo}": ${r.aprox ? "~" : ""}${fmtChap(r.total)} caps${r.aprox ? " publicados" : ""}${comCapa} · ${r.estadoTxt}.`);
  } catch (e) {
    showToast("Sem resposta dos serviços de busca agora — preencha o final na mão ou tente mais tarde.");
  } finally {
    btn.disabled = false;
    btn.textContent = rotulo;
  }
}

// ---------- formulário de obra ----------
function mostrarAvancado(on) {
  $("form-avancado").classList.toggle("hidden", !on);
  $("btn-form-more").textContent = on
    ? "▴ Menos detalhes"
    : "▾ Mais detalhes (capa, nota, tags, pasta…)";
}

function atualizarPreviewCapa(url) {
  const p = $("capa-preview");
  if (url) {
    p.style.backgroundImage = `url("${url.replace(/"/g, '%22')}")`;
    p.classList.add("tem-img");
    p.textContent = "";
    $("btn-capa-limpar").style.display = "";
  } else {
    p.style.backgroundImage = "";
    p.classList.remove("tem-img");
    p.textContent = "🖼";
    $("btn-capa-limpar").style.display = "none";
  }
}

async function enviarCapaArquivo(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) { showToast("Escolha um arquivo de imagem."); return; }
  if (file.size > 5 * 1024 * 1024) { showToast("Imagem muito grande (máx. 5 MB)."); return; }

  const btn = $("btn-capa-arquivo");
  const rotulo = btn.textContent;
  btn.disabled = true;
  btn.textContent = "📤 enviando…";
  $("capa-hint").textContent = "Enviando a imagem…";
  try {
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    const caminho = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await sb.storage.from("capas").upload(caminho, file, {
      cacheControl: "3600", upsert: false, contentType: file.type,
    });
    if (error) throw error;
    const { data } = sb.storage.from("capas").getPublicUrl(caminho);
    const url = data.publicUrl;
    $("f-cover").value = url;
    atualizarPreviewCapa(url);
    $("capa-hint").textContent = "Imagem enviada! ✓";
    showToast("Capa enviada do dispositivo! 🖼");
  } catch (err) {
    const msg = /bucket.*not found|does not exist/i.test(err.message || "")
      ? "O armazenamento de capas ainda não foi ativado (rode o upgrade11 no Supabase)."
      : "Não foi possível enviar a imagem. Tente outra ou use uma URL.";
    showToast(msg);
    $("capa-hint").textContent = "Cole um link ou escolha uma imagem do seu aparelho.";
  } finally {
    btn.disabled = false;
    btn.textContent = rotulo;
    e.target.value = "";
  }
}

// ---------- validação inline dos campos do formulário ----------
function fieldError(id, msg) {
  const el = $("err-" + id);
  const input = $(id);
  if (!el) return;
  if (msg) {
    el.textContent = msg;
    el.classList.remove("hidden");
    if (input) input.classList.add("campo-invalido");
  } else {
    el.textContent = "";
    el.classList.add("hidden");
    if (input) input.classList.remove("campo-invalido");
  }
}
function limparErrosForm() {
  ["f-name", "f-link", "f-cover", "f-chapters"].forEach((id) => fieldError(id, null));
}
["f-name", "f-link", "f-cover", "f-first", "f-last"].forEach((id) => {
  const el = $(id);
  if (!el) return;
  el.addEventListener("input", () => {
    fieldError(id === "f-first" || id === "f-last" ? "f-chapters" : id, null);
  });
});
// Enter/Avançar do teclado mobile move para o próximo campo do formulário
const FORM_ENTER_ORDER = ["f-name", "f-link", "f-temporada", "f-chap", "f-cover", "f-first", "f-last", "f-tags", "f-serie"];
FORM_ENTER_ORDER.forEach((id, idx) => {
  const el = $(id);
  if (!el) return;
  el.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    for (let i = idx + 1; i < FORM_ENTER_ORDER.length; i++) {
      const prox = $(FORM_ENTER_ORDER[i]);
      if (prox && prox.offsetParent !== null) { prox.focus(); return; }
    }
    el.blur();
  });
});

function openForm(it) {
  if (!user || readOnly) return;
  limparErrosForm();
  if (it) flushCap(it.id); // envia qualquer capítulo pendente antes de editar
  editingId = it ? it.id : null;
  $("modal-title").textContent = it ? "Editar obra" : "Nova obra";
  $("btn-save").textContent = it ? "Salvar alterações" : "Adicionar";
  $("f-name").value = it ? it.name : "";
  $("f-link").value = it ? (it.link || "") : "";
  $("f-cover").value = it ? (it.cover_url || "") : "";
  $("f-cover-file").value = "";
  atualizarPreviewCapa(it ? (it.cover_url || "") : "");
  $("f-first").value = it && it.first_chapter !== null && it.first_chapter !== undefined ? fmtChap(it.first_chapter) : "";
  $("f-chap").value = it ? fmtChap(it.chapter) : "1";
  $("f-temporada").value = it && it.temporada ? String(it.temporada) : "";
  $("f-last").value = it && it.last_chapter !== null && it.last_chapter !== undefined ? fmtChap(it.last_chapter) : "";
  $("f-tags").value = it ? (it.tags || []).join(", ") : "";
  $("f-serie").value = it ? (it.serie || "") : (activeSerie || "");
  $("series-list").innerHTML = [...new Set(items.map((x) => x.serie).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "pt-BR"))
    .map((s) => `<option value="${esc(s)}"></option>`).join("");
  $("f-notes").value = it ? (it.notes || "") : "";
  formStatus = it ? it.status : (tab === "favoritos" || tab === "todos" ? "lendo" : tab);
  formFav = it ? !!it.favorite : tab === "favoritos";
  formRating = it && it.rating !== null && it.rating !== undefined ? Number(it.rating) : null;
  formPub = (it && it.pub_status) || "lancamento";
  formTipo = (it && it.tipo) || "manga";
  aplicarVocabularioTipo();
  refreshFormChips();
  const temAvancado = !!(it && (it.cover_url || it.rating !== null && it.rating !== undefined ||
    (it.tags || []).length || it.serie || it.notes ||
    it.first_chapter !== null && it.first_chapter !== undefined ||
    it.last_chapter !== null && it.last_chapter !== undefined));
  mostrarAvancado(temAvancado || (!it && !!activeSerie));
  $("overlay").classList.remove("hidden");
}

function closeForm() {
  $("overlay").classList.add("hidden");
  editingId = null;
}

async function submitForm() {
  limparErrosForm();
  const name = $("f-name").value.trim();
  if (!name) { fieldError("f-name", "Dê um nome para a obra."); $("f-name").focus(); return; }
  let chapter = parseNum($("f-chap").value) ?? 0;
  const link = normalizeLink($("f-link").value);
  if (link && !urlValida(link)) { fieldError("f-link", "Esse link não parece um endereço válido."); $("f-link").focus(); return; }
  const cover_url = normalizeLink($("f-cover").value) || null;
  if (cover_url && !urlValida(cover_url)) { fieldError("f-cover", "Essa URL de capa não parece válida."); $("f-cover").focus(); return; }
  let last_chapter = $("f-last").value.trim() === "" ? null : parseNum($("f-last").value);
  const first_chapter = $("f-first").value.trim() === "" ? null : parseNum($("f-first").value);
  if (first_chapter !== null && last_chapter !== null && first_chapter >= last_chapter) {
    fieldError("f-chapters", "O cap. inicial precisa ser menor que o final.");
    $("f-first").focus();
    return;
  }
  const capaDoStorage = cover_url && cover_url.includes("/storage/v1/object/public/capas/");
  if (cover_url && !capaDoStorage) {
    $("btn-save").disabled = true;
    const capa = await validarCapa(cover_url);
    $("btn-save").disabled = false;
    if (!capa.ok) { fieldError("f-cover", "Capa recusada: " + capa.motivo + "."); $("f-cover").focus(); return; }
  }
  // regras automáticas pela situação da obra
  if (last_chapter !== null && chapter > last_chapter) {
    if (formPub === "lancamento") last_chapter = chapter; // estende o final
    else { chapter = last_chapter; showToast("Capítulo ajustado ao final da obra."); }
  }
  if (formPub === "finalizada" && last_chapter !== null && chapter >= last_chapter && formStatus !== "finalizado") {
    formStatus = "finalizado";
    showToast(`🏁 "${name}" chegou ao fim — movida para Finalizados!`);
  }
  const tags = parseTags($("f-tags").value);
  const notes = $("f-notes").value.trim() || null;
  const serie = $("f-serie").value.trim() || null;

  const fields = {
    name, link, chapter, cover_url, last_chapter, first_chapter, tags, notes, serie,
    pub_status: formPub,
    tipo: formTipo,
    temporada: (TIPOS[formTipo] && TIPOS[formTipo].temporadas)
      ? (parseNum($("f-temporada").value) ? Math.min(99, Math.round(parseNum($("f-temporada").value))) : null)
      : null,
    rating: formRating,
    status: formStatus,
    favorite: formFav,
  };

  $("btn-save").disabled = true;
  if (editingId) {
    const id = editingId; // guarda antes do closeForm zerar
    const it = items.find((x) => x.id === id);
    if (!it) { $("btn-save").disabled = false; closeForm(); return; }
    const prev = Number(it.chapter);
    Object.assign(it, fields, { updated_at: new Date().toISOString() });
    render();
    renderTagbar();
    closeForm();
    const ok = await dbUpdate(id, fields);
    if (ok) showToast("Alterações salvas!");
    if (ok && chapter !== prev) logLeitura(id, chapter - prev);
  } else {
    const created = await dbInsert(fields);
    if (created) {
      if (!items.find((x) => x.id === created.id)) items.unshift(created);
      render();
      renderTagbar();
      closeForm();
      showToast(`"${created.name}" adicionada à estante!`);
      $("list").scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }
  $("btn-save").disabled = false;
}

// ---------- conquistas 🏆 ----------
const CONQUISTAS = [
  { emo: "📖", nome: "Primeira página", desc: "Adicione sua primeira obra", test: (s) => s.totalObras >= 1 },
  { emo: "📚", nome: "Colecionador", desc: "10 obras na estante", test: (s) => s.totalObras >= 10 },
  { emo: "💯", nome: "Centenário", desc: "100 capítulos lidos", test: (s) => s.totalCaps >= 100 },
  { emo: "🔥", nome: "Devorador", desc: "500 capítulos lidos", test: (s) => s.totalCaps >= 500 },
  { emo: "🐉", nome: "Lendário", desc: "1000 capítulos lidos", test: (s) => s.totalCaps >= 1000 },
  { emo: "🏁", nome: "Fim de jornada", desc: "Finalize uma obra", test: (s) => s.finalizadas >= 1 },
  { emo: "🏆", nome: "Maratonista", desc: "5 obras finalizadas", test: (s) => s.finalizadas >= 5 },
  { emo: "⭐", nome: "Coração dividido", desc: "3 favoritos marcados", test: (s) => s.favoritos >= 3 },
  { emo: "🎯", nome: "Crítico", desc: "Dê nota a 5 obras", test: (s) => s.notasDadas >= 5 },
  { emo: "👑", nome: "Obra-prima", desc: "Dê nota 10 a alguma obra", test: (s) => s.temNota10 },
  { emo: "⚡", nome: "Velocista", desc: "50 caps em uma semana", test: (s) => s.maxSemana >= 50 },
  { emo: "🏷️", nome: "Organizado", desc: "Use 5 tags diferentes", test: (s) => s.numTags >= 5 },

  // ---- acervo ----
  { emo: "🏛️", nome: "Biblioteca", desc: "25 obras na estante", test: (s) => s.totalObras >= 25 },
  { emo: "🌌", nome: "Imortal", desc: "2500 capítulos lidos", test: (s) => s.totalCaps >= 2500 },
  { emo: "🥇", nome: "Ponto final", desc: "10 obras finalizadas", test: (s) => s.finalizadas >= 10 },
  { emo: "💖", nome: "Apaixonado", desc: "10 favoritos marcados", test: (s) => s.favoritos >= 10 },
  { emo: "🗻", nome: "Escalada", desc: "Chegue ao capítulo 300 de uma obra", test: (s) => s.maiorObra >= 300 },

  // ---- variedade de mídia ----
  { emo: "🎪", nome: "Multimídia", desc: "Use 3 tipos de mídia diferentes", test: (s) => s.tiposUsados >= 3 },
  { emo: "🌈", nome: "Sem preferência", desc: "Tenha obras dos 6 tipos de mídia", test: (s) => s.tiposUsados >= 6 },
  { emo: "🎬", nome: "Cinéfilo", desc: "5 filmes na estante", test: (s) => s.filmes >= 5 },
  { emo: "📕", nome: "Rato de biblioteca", desc: "5 livros na estante", test: (s) => s.livros >= 5 },

  // ---- organização ----
  { emo: "🖼️", nome: "Estante ilustrada", desc: "5 obras com capa", test: (s) => s.comCapa >= 5 },
  { emo: "📝", nome: "Anotador", desc: "Deixe anotações em 3 obras", test: (s) => s.comNotas >= 3 },
  { emo: "📁", nome: "Arquivista", desc: "Monte 3 pastas de coleção", test: (s) => s.pastas >= 3 },
  { emo: "✅", nome: "Meta batida", desc: "Cumpra sua meta semanal", test: (s) => s.metaBatida },

  // ---- social ----
  { emo: "🤝", nome: "Sociável", desc: "Adicione seu primeiro amigo", test: (s) => s.amigos >= 1 },
  { emo: "🎉", nome: "Rede formada", desc: "5 amigos conectados", test: (s) => s.amigos >= 5 },
  { emo: "📥", nome: "Boa indicação", desc: "Importe uma obra da estante de um amigo", test: (s) => s.importadas >= 1 },

  // ---- ritmo de leitura ----
  { emo: "🌱", nome: "Fila cheia", desc: "5 obras esperando em Começar", test: (s) => s.naFila >= 5 },
  { emo: "🧭", nome: "Malabarista", desc: "10 obras em andamento ao mesmo tempo", test: (s) => s.lendoAgora >= 10 },
  { emo: "🧵", nome: "Saga sem fim", desc: "Chegue ao capítulo 1000 de uma obra", test: (s) => s.maiorObra >= 1000 },
  { emo: "🚀", nome: "Além do horizonte", desc: "5000 capítulos lidos", test: (s) => s.totalCaps >= 5000 },
  { emo: "🎞️", nome: "Segunda temporada", desc: "Acompanhe uma obra na temporada 2 ou além", test: (s) => s.maiorTemporada >= 2 },

  // ---- curadoria ----
  { emo: "🔗", nome: "Tudo à mão", desc: "Salve o link de 5 obras", test: (s) => s.comLink >= 5 },
  { emo: "🏅", nome: "Júri exigente", desc: "Dê nota a 10 obras", test: (s) => s.notasDadas >= 10 },
  { emo: "🌟", nome: "Padrão ouro", desc: "3 obras com nota 10", test: (s) => s.notas10 >= 3 },
  { emo: "🎨", nome: "Taxonomista", desc: "Use 15 tags diferentes", test: (s) => s.numTags >= 15 },

  // ---- comunidade ----
  { emo: "🫂", nome: "Em boa companhia", desc: "Participe de um grupo", test: (s) => s.numGrupos >= 1 },
  { emo: "🏟️", nome: "Comunidade", desc: "Participe de 3 grupos", test: (s) => s.numGrupos >= 3 },

  // ---- tempo de casa ----
  { emo: "⏳", nome: "Um mês de estante", desc: "30 dias desde sua primeira obra", test: (s) => s.diasEstante >= 30 },
  { emo: "🎂", nome: "Um ano juntos", desc: "365 dias desde sua primeira obra", test: (s) => s.diasEstante >= 365 },

  // ---- exploradores do app ----
  { emo: "💾", nome: "Precavido", desc: "Exporte um backup da sua estante", test: (s) => s.fezBackup },
  { emo: "📽️", nome: "Retrospectiva", desc: "Veja seu Wrapped pela primeira vez", test: (s) => s.viuWrapped },
  { emo: "🌙", nome: "Coruja", desc: "Registre uma leitura entre 0h e 5h", test: (s) => s.coruja },
];

function conquistasHTML(s) {
  const feitas = CONQUISTAS.filter((c) => c.test(s)).length;
  return `
    <p class="achv-title">Conquistas · ${feitas}/${CONQUISTAS.length}</p>
    <div class="achv-grid">
      ${CONQUISTAS.map((c) => {
        const ok = c.test(s);
        return `<div class="achv ${ok ? "" : "locked"}" title="${esc(c.desc)}">
          <span class="emo">${ok ? c.emo : "🔒"}</span>
          <span><span class="nm">${c.nome}</span><br><span class="ds">${c.desc}</span></span>
        </div>`;
      }).join("")}
    </div>`;
}

// ---------- estatísticas ----------
async function openStats() {
  $("stats-overlay").classList.remove("hidden");
  const body = $("stats-body");
  body.innerHTML = '<div class="loading mono">carregando…</div>';

  // totais gerais
  const totalObras = items.length;
  const totalCaps = items.reduce((s, it) => s + Number(it.chapter || 0), 0);
  const finalizadas = items.filter((it) => it.status === "finalizado").length;
  const notas = items.map((it) => Number(it.rating)).filter((n) => !isNaN(n) && n > 0);
  const media = notas.length ? (notas.reduce((a, b) => a + b, 0) / notas.length).toFixed(1) : "—";
  const todasTags = new Set();
  for (const it of items) (it.tags || []).forEach((t) => todasTags.add(t));

  // últimas 8 semanas de leitura
  const w0 = weekStart(new Date()).getTime();
  const WEEK = 7 * 864e5;
  const starts = Array.from({ length: 8 }, (_, i) => w0 - (7 - i) * WEEK);
  const vals = new Array(8).fill(0);

  const { data, error } = await sb
    .from("leituras")
    .select("delta,created_at")
    .gte("created_at", new Date(starts[0]).toISOString());

  if (!error && data) {
    for (const l of data) {
      const idx = Math.floor((weekStart(new Date(l.created_at)).getTime() - starts[0]) / WEEK);
      if (idx >= 0 && idx < 8) vals[idx] += Number(l.delta);
    }
  }
  const clean = vals.map((v) => Math.max(0, Math.round(v * 10) / 10));
  const max = Math.max(...clean, 1);
  const fmtDay = (t) => {
    const d = new Date(t);
    return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
  };

  body.innerHTML = `
    <div class="stat-grid">
      <div class="stat-box"><div class="stat-num display">${totalObras}</div><div class="stat-lab">Obras</div></div>
      <div class="stat-box"><div class="stat-num display">${fmtChap(totalCaps)}</div><div class="stat-lab">Cap. lidos</div></div>
      <div class="stat-box"><div class="stat-num display">${finalizadas}</div><div class="stat-lab">Finalizadas</div></div>
      <div class="stat-box"><div class="stat-num display">${media}</div><div class="stat-lab">Nota média</div></div>
    </div>
    <p class="chart-title">Capítulos lidos por semana</p>
    <div class="chart">
      ${clean.map((v, i) => `
        <div class="bar-col">
          <span class="bar-val mono">${v > 0 ? fmtChap(v) : ""}</span>
          <div class="bar ${i === 7 ? "now" : ""}" style="height:${v > 0 ? Math.max(6, (v / max) * 100) : 0}%"></div>
        </div>`).join("")}
    </div>
    <div class="chart-labels">
      ${starts.map((t) => `<span class="bar-label mono">${fmtDay(t)}</span>`).join("")}
    </div>
    ${error ? '<p style="font-size:12px;color:var(--red);font-weight:700;margin-top:10px;">Rode o upgrade.sql para ativar o histórico de leitura.</p>' : ""}
    ${conquistasHTML({
      totalObras,
      totalCaps,
      finalizadas,
      favoritos: items.filter((it) => it.favorite).length,
      notasDadas: notas.length,
      temNota10: notas.some((n) => n >= 10),
      maxSemana: Math.max(...clean, 0),
      numTags: todasTags.size,
      // dados extras para as conquistas novas
      tiposUsados: new Set(items.map((it) => it.tipo || "manga")).size,
      filmes: items.filter((it) => it.tipo === "filme").length,
      livros: items.filter((it) => it.tipo === "livro").length,
      comCapa: items.filter((it) => it.cover_url).length,
      comNotas: items.filter((it) => (it.notes || "").trim()).length,
      pastas: new Set(items.map((it) => it.serie).filter(Boolean)).size,
      importadas: items.filter((it) => it.compartilhada_de).length,
      amigos: (conexoes || []).filter((c) => c.status === "aceita").length,
      maiorObra: items.reduce((m, it) => Math.max(m, Number(it.chapter) || 0), 0),
      metaBatida: (() => { const m = lerMeta(); return m.alvo > 0 && m.lidos >= m.alvo; })(),
      naFila: items.filter((it) => it.status === "comecar").length,
      lendoAgora: items.filter((it) => it.status === "lendo").length,
      comLink: items.filter((it) => (it.link || "").trim()).length,
      maiorTemporada: items.reduce((m, it) => Math.max(m, Number(it.temporada) || 0), 0),
      notas10: notas.filter((n) => n >= 10).length,
      numGrupos: (grupos || []).length,
      diasEstante: (() => {
        const datas = items.map((it) => new Date(it.created_at).getTime()).filter((t) => !isNaN(t));
        if (!datas.length) return 0;
        return Math.floor((Date.now() - Math.min(...datas)) / 86400000);
      })(),
      fezBackup: localStorage.getItem("achv:backup") === "1",
      viuWrapped: localStorage.getItem("achv:wrapped") === "1",
      coruja: localStorage.getItem("achv:coruja") === "1",
    })}
    <button class="btn-wrapped" id="btn-wrapped">✨ Ver minha retrospectiva</button>
  `;
  const bw = $("btn-wrapped");
  if (bw) bw.addEventListener("click", () => gerarWrapped({ totalObras, totalCaps, finalizadas, media, notas }));
}

// ---------- Estante Wrapped (retrospectiva) ----------
function gerarWrapped(base) {
  // obra mais avançada (mais capítulos)
  const maisLida = [...items].sort((a, b) => (b.chapter || 0) - (a.chapter || 0))[0];
  // gênero/tag favorito (mais frequente)
  const contTags = {};
  for (const it of items) (it.tags || []).forEach((t) => { contTags[t] = (contTags[t] || 0) + 1; });
  const topTag = Object.entries(contTags).sort((a, b) => b[1] - a[1])[0];
  // tipo de mídia dominante
  const contTipos = {};
  for (const it of items) { const tp = it.tipo || "manga"; contTipos[tp] = (contTipos[tp] || 0) + 1; }
  const topTipo = Object.entries(contTipos).sort((a, b) => b[1] - a[1])[0];
  // melhor avaliada
  const melhorNota = [...items].filter((it) => it.rating).sort((a, b) => b.rating - a.rating)[0];

  const slides = [
    { emoji: "📚", num: base.totalObras, txt: "obras na sua estante" },
    { emoji: "🔥", num: fmtChap(base.totalCaps), txt: "capítulos/episódios acompanhados" },
    { emoji: "🏁", num: base.finalizadas, txt: "obras finalizadas" },
    maisLida ? { emoji: "👑", num: "", txt: `Sua obra mais avançada:<br><strong>${esc(maisLida.name)}</strong><br><small>${fmtChap(maisLida.chapter)} ${tipoDe(maisLida).unidade}</small>` } : null,
    topTipo ? { emoji: tipoDe({ tipo: topTipo[0] }).emoji, num: "", txt: `Seu formato favorito:<br><strong>${tipoDe({ tipo: topTipo[0] }).label}</strong><br><small>${topTipo[1]} obras</small>` } : null,
    topTag ? { emoji: "🏷️", num: "", txt: `Seu gênero mais presente:<br><strong>#${esc(topTag[0])}</strong><br><small>${topTag[1]} obras</small>` } : null,
    melhorNota ? { emoji: "⭐", num: "", txt: `Sua nota mais alta:<br><strong>${esc(melhorNota.name)}</strong><br><small>${melhorNota.rating}/10</small>` } : null,
    { emoji: "✨", num: "", txt: `Nota média geral: <strong>${base.media}</strong><br><small>Continue enchendo essa estante!</small>` },
  ].filter(Boolean);

  const cards = slides.map((s) => `
    <div class="wrapped-card">
      <div class="wrapped-emoji">${s.emoji}</div>
      ${s.num !== "" ? `<div class="wrapped-num display">${s.num}</div>` : ""}
      <div class="wrapped-txt">${s.txt}</div>
    </div>`).join("");

  localStorage.setItem("achv:wrapped", "1");
  $("wrapped-body").innerHTML = cards;
  $("wrapped-overlay").classList.remove("hidden");
}