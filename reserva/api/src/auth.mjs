// ============================================================
//  Auth próprio — fala o protocolo do GoTrue que o supabase-js usa.
//
//  O que cobre (é o que o app chama): signUp, signInWithPassword,
//  refreshSession, getUser, updateUser, resetPasswordForEmail, resend,
//  signOut e o link de e-mail (/verify). Mais o DELETE de usuário do
//  painel admin, que a Edge Function `apagar-conta` usa.
//
//  Senhas: bcrypt. Os hashes de `auth.users.encrypted_password` do
//  Supabase também são bcrypt ($2a$10$…), então quem já tem conta entra
//  com a MESMA senha, sem redefinir nada.
//
//  Tokens:
//   - acesso:  JWT de 1 h, com `sub`, `role: authenticated` — é ele que
//              o PostgREST lê para a RLS (`auth.uid()`).
//   - refresh: JWT de 60 dias, sem estado no banco. Amarrado a uma
//              impressão do hash da senha (`pwv`): trocar a senha
//              invalida todos os refresh tokens antigos.
//   - e-mail:  JWT de curta duração (24 h confirmação / 1 h recuperação).
//
//  Limite assumido: sem tabela de sessões, "sair" apaga o token só no
//  aparelho; um refresh token roubado vale até expirar ou até a senha
//  mudar. Para 75 contas é um trade-off aceitável; ver README.
// ============================================================
import { createHash, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { assinar, verificar } from "./jwt.mjs";
import { json, lerJson, ipDe } from "./http.mjs";

const HORA = 3600;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Hash de mentira para gastar o mesmo tempo quando o e-mail não existe.
const HASH_FALSO = bcrypt.hashSync("nao-existe", 10);

const erro = (res, status, error_code, msg) =>
  json(res, status, { code: status, error_code, msg });

const impressaoDaSenha = (hash) =>
  createHash("sha256").update(String(hash || "")).digest("hex").slice(0, 12);

export function usuarioPublico(u) {
  return {
    id: u.id,
    aud: "authenticated",
    role: "authenticated",
    email: u.email,
    email_confirmed_at: u.email_confirmed_at ?? null,
    phone: "",
    confirmed_at: u.email_confirmed_at ?? null,
    last_sign_in_at: u.last_sign_in_at ?? null,
    app_metadata: { provider: "email", providers: ["email"], ...(u.raw_app_meta_data || {}) },
    user_metadata: u.raw_user_meta_data || {},
    identities: [],
    created_at: u.created_at,
    updated_at: u.updated_at ?? u.created_at,
  };
}

export function criarAuth({ repo, cfg, enviarEmail, limite = () => true }) {
  const { segredo } = cfg;

  function sessao(u) {
    const agora = Math.floor(Date.now() / 1000);
    const access_token = assinar(
      {
        aud: "authenticated",
        sub: u.id,
        email: u.email,
        phone: "",
        app_metadata: { provider: "email", providers: ["email"] },
        user_metadata: u.raw_user_meta_data || {},
        role: "authenticated",
        aal: "aal1",
        amr: [{ method: "password", timestamp: agora }],
        session_id: randomUUID(),
      },
      segredo,
      { expiraEm: HORA },
    );
    const refresh_token = assinar(
      { typ: "refresh", sub: u.id, pwv: impressaoDaSenha(u.encrypted_password), jti: randomUUID() },
      segredo,
      { expiraEm: 60 * 24 * HORA },
    );
    return {
      access_token,
      token_type: "bearer",
      expires_in: HORA,
      expires_at: agora + HORA,
      refresh_token,
      user: usuarioPublico(u),
    };
  }

  // O redirecionamento do link só vai para endereços do próprio site.
  function destinoSeguro(candidato) {
    try {
      const u = new URL(candidato);
      if (cfg.siteUrls.some((s) => new URL(s).origin === u.origin)) return u.toString();
    } catch { /* cai no padrão */ }
    return cfg.siteUrls[0];
  }

  async function mandarLink(u, tipo, redirectTo, novoEmail) {
    const token = assinar(
      { typ: tipo, sub: u.id, pwv: impressaoDaSenha(u.encrypted_password), ...(novoEmail ? { novo: novoEmail } : {}) },
      segredo,
      { expiraEm: tipo === "recovery" ? HORA : 24 * HORA },
    );
    const link =
      `${cfg.apiUrlPublica}/auth/v1/verify?token=${encodeURIComponent(token)}` +
      `&type=${tipo}&redirect_to=${encodeURIComponent(destinoSeguro(redirectTo))}`;
    const textos = {
      signup: ["Confirme seu e-mail no Estanty", `Confirme seu e-mail para entrar no Estanty:\n${link}`],
      recovery: ["Redefinir sua senha no Estanty", `Para escolher uma nova senha no Estanty, abra o link (vale por 1 hora):\n${link}`],
      email_change: ["Confirme o novo e-mail do Estanty", `Confirme que este é o seu novo e-mail no Estanty:\n${link}`],
    };
    await enviarEmail({
      para: novoEmail || u.email,
      assunto: textos[tipo][0],
      texto: `Olá!\n\n${textos[tipo][1]}\n\nSe não foi você, ignore esta mensagem.`,
    });
  }

  const senhaFraca = (s) => typeof s !== "string" || s.length < 6;

  async function cadastrar(req, res, url) {
    const { email: bruto, password, data } = await lerJson(req);
    const email = String(bruto || "").trim().toLowerCase();
    if (!EMAIL_RE.test(email)) return erro(res, 400, "validation_failed", "Unable to validate email address: invalid format");
    if (senhaFraca(password)) return erro(res, 422, "weak_password", "Password should be at least 6 characters.");
    if (await repo.acharPorEmail(email)) return erro(res, 422, "user_already_exists", "User already registered");

    const hash = await bcrypt.hash(password, 10);
    const u = await repo.criar({
      email,
      hash,
      meta: data && typeof data === "object" ? data : {},
      confirmado: !cfg.confirmarEmail,
    });
    if (u.email_confirmed_at) return json(res, 200, sessao(u));
    await mandarLink(u, "signup", url.searchParams.get("redirect_to") || "");
    return json(res, 200, usuarioPublico(u));
  }

  async function token(req, res, url) {
    const tipo = url.searchParams.get("grant_type");
    const corpo = await lerJson(req);

    if (tipo === "password") {
      const email = String(corpo.email || "").trim().toLowerCase();
      const u = await repo.acharPorEmail(email);
      const ok = await bcrypt.compare(String(corpo.password || ""), u?.encrypted_password || HASH_FALSO);
      if (!u || !ok) return erro(res, 400, "invalid_credentials", "Invalid login credentials");
      if (!u.email_confirmed_at) return erro(res, 400, "email_not_confirmed", "Email not confirmed");
      const agora = new Date().toISOString();
      await repo.atualizar(u.id, { last_sign_in_at: agora });
      return json(res, 200, sessao({ ...u, last_sign_in_at: agora }));
    }

    if (tipo === "refresh_token") {
      const c = verificar(corpo.refresh_token, segredo);
      const u = c?.typ === "refresh" ? await repo.acharPorId(c.sub) : null;
      if (!u || c.pwv !== impressaoDaSenha(u.encrypted_password)) {
        return erro(res, 400, "refresh_token_not_found", "Invalid Refresh Token: Refresh Token Not Found");
      }
      return json(res, 200, sessao(u));
    }

    return erro(res, 400, "validation_failed", "unsupported_grant_type");
  }

  async function usuarioDoToken(req) {
    const m = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || "");
    const c = m && verificar(m[1], segredo);
    if (!c || c.role !== "authenticated" || !c.sub) return null;
    return repo.acharPorId(c.sub);
  }

  async function verificarLink(req, res, url) {
    const c = verificar(url.searchParams.get("token"), segredo);
    const destino = destinoSeguro(url.searchParams.get("redirect_to") || "");
    const falhou = () => {
      res.writeHead(303, {
        location: `${destino}#error=access_denied&error_code=otp_expired&error_description=${encodeURIComponent("Email link is invalid or has expired")}`,
      });
      res.end();
    };
    if (!c || !["signup", "recovery", "email_change"].includes(c.typ)) return falhou();
    const u = await repo.acharPorId(c.sub);
    // Link de recuperação só vale uma vez: usá-lo e trocar a senha muda a impressão.
    if (!u || c.pwv !== impressaoDaSenha(u.encrypted_password)) return falhou();
    const agora = new Date().toISOString();
    const campos = { last_sign_in_at: agora };
    if (!u.email_confirmed_at) campos.email_confirmed_at = agora;
    if (c.typ === "email_change") {
      const dono = await repo.acharPorEmail(c.novo);
      if (dono && dono.id !== u.id) return falhou();
      campos.email = c.novo;
    }
    await repo.atualizar(u.id, campos);
    const s = sessao({ ...u, ...campos });
    const hash = new URLSearchParams({
      access_token: s.access_token,
      expires_in: String(s.expires_in),
      expires_at: String(s.expires_at),
      refresh_token: s.refresh_token,
      token_type: "bearer",
      type: c.typ,
    });
    res.writeHead(303, { location: `${destino}#${hash}` });
    res.end();
  }

  async function tratar(req, res, url) {
    const rota = url.pathname.replace(/^\/auth\/v1/, "") || "/";
    const metodo = req.method;
    const sensivel = ["/signup", "/token", "/recover", "/resend"].includes(rota);
    if (sensivel && !limite(`${ipDe(req)}:${rota}`)) {
      return erro(res, 429, "over_request_rate_limit", "Too many requests");
    }

    if (metodo === "POST" && rota === "/signup") return cadastrar(req, res, url);
    if (metodo === "POST" && rota === "/token") return token(req, res, url);
    if (metodo === "POST" && rota === "/logout") { res.writeHead(204); return res.end(); }
    if (metodo === "GET" && rota === "/verify") return verificarLink(req, res, url);

    if (metodo === "POST" && rota === "/recover") {
      const { email } = await lerJson(req);
      const u = await repo.acharPorEmail(String(email || "").trim().toLowerCase());
      // Resposta idêntica exista a conta ou não: não revela quem tem cadastro.
      if (u) await mandarLink(u, "recovery", url.searchParams.get("redirect_to") || "");
      return json(res, 200, {});
    }

    if (metodo === "POST" && rota === "/resend") {
      const { email } = await lerJson(req);
      const u = await repo.acharPorEmail(String(email || "").trim().toLowerCase());
      if (u && !u.email_confirmed_at) await mandarLink(u, "signup", url.searchParams.get("redirect_to") || "");
      return json(res, 200, {});
    }

    if (rota === "/user") {
      const u = await usuarioDoToken(req);
      if (!u) return erro(res, 401, "bad_jwt", "invalid JWT: unable to parse or verify signature");
      if (metodo === "GET") return json(res, 200, usuarioPublico(u));
      if (metodo === "PUT") {
        const corpo = await lerJson(req);
        const campos = {};
        if (corpo.password !== undefined) {
          if (senhaFraca(corpo.password)) return erro(res, 422, "weak_password", "Password should be at least 6 characters.");
          campos.encrypted_password = await bcrypt.hash(corpo.password, 10);
        }
        if (corpo.data && typeof corpo.data === "object") {
          campos.raw_user_meta_data = { ...(u.raw_user_meta_data || {}), ...corpo.data };
        }
        const novoEmail = String(corpo.email || "").trim().toLowerCase();
        let pendente = null;
        if (novoEmail && novoEmail !== u.email) {
          if (!EMAIL_RE.test(novoEmail)) return erro(res, 400, "validation_failed", "Unable to validate email address: invalid format");
          if (await repo.acharPorEmail(novoEmail)) return erro(res, 422, "email_exists", "A user with this email address has already been registered");
          pendente = novoEmail;
        }
        const novo = (await repo.atualizar(u.id, campos)) || { ...u, ...campos };
        // A conta só passa a usar o endereço novo quando o link for aberto.
        if (pendente) await mandarLink(novo, "email_change", url.searchParams.get("redirect_to") || "", pendente);
        return json(res, 200, { ...usuarioPublico(novo), ...(pendente ? { new_email: pendente } : {}) });
      }
    }

    const admin = /^\/admin\/users\/([0-9a-f-]{36})$/i.exec(rota);
    if (admin) {
      const m = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || "");
      const c = m && verificar(m[1], segredo);
      if (c?.role !== "service_role") return erro(res, 403, "not_admin", "User not allowed");
      if (metodo === "DELETE") {
        await repo.apagar(admin[1]);
        return json(res, 200, {});
      }
      if (metodo === "GET") {
        const u = await repo.acharPorId(admin[1]);
        return u ? json(res, 200, usuarioPublico(u)) : erro(res, 404, "user_not_found", "User not found");
      }
    }

    return erro(res, 404, "not_found", "Rota de auth desconhecida");
  }

  return { tratar, sessao };
}

// Repositório em Postgres: a única parte que conhece SQL.
export function repoPg(pool) {
  const COLS =
    "id, email, encrypted_password, email_confirmed_at, raw_user_meta_data, raw_app_meta_data, created_at, updated_at, last_sign_in_at";
  const um = async (sql, p) => (await pool.query(sql, p)).rows[0] || null;
  return {
    acharPorEmail: (email) => um(`select ${COLS} from auth.users where lower(email) = $1`, [email]),
    acharPorId: (id) => um(`select ${COLS} from auth.users where id = $1`, [id]),
    criar: ({ email, hash, meta, confirmado }) =>
      um(
        `insert into auth.users (email, encrypted_password, raw_user_meta_data, email_confirmed_at, confirmed_at, updated_at)
         values ($1, $2, $3::jsonb, ${confirmado ? "now()" : "null"}, ${confirmado ? "now()" : "null"}, now())
         returning ${COLS}`,
        [email, hash, JSON.stringify(meta)],
      ),
    atualizar: async (id, campos) => {
      const chaves = Object.keys(campos);
      if (!chaves.length) return repoPg(pool).acharPorId(id);
      const permitidas = ["email", "encrypted_password", "raw_user_meta_data", "email_confirmed_at", "last_sign_in_at"];
      for (const k of chaves) if (!permitidas.includes(k)) throw new Error(`coluna não permitida: ${k}`);
      const sets = chaves.map((k, i) => `${k} = $${i + 2}${k === "raw_user_meta_data" ? "::jsonb" : ""}`);
      if (campos.email_confirmed_at) sets.push("confirmed_at = coalesce(confirmed_at, email_confirmed_at)");
      const vals = chaves.map((k) => (k === "raw_user_meta_data" ? JSON.stringify(campos[k]) : campos[k]));
      return um(`update auth.users set ${sets.join(", ")}, updated_at = now() where id = $1 returning ${COLS}`, [id, ...vals]);
    },
    apagar: (id) => pool.query("delete from auth.users where id = $1", [id]),
  };
}
