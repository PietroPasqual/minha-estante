import http from "node:http";
import { randomUUID } from "node:crypto";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { criarServidor } from "../src/servidor.mjs";
import { chavesDoProjeto } from "../src/jwt.mjs";

export const SEGREDO = "segredo-de-teste-com-mais-de-32-caracteres!!";
export const SITE = "https://estanty.test";

export function repoMemoria() {
  const m = new Map();
  return {
    m,
    acharPorEmail: async (e) => [...m.values()].find((u) => u.email === e) || null,
    acharPorId: async (id) => m.get(id) || null,
    criar: async ({ email, hash, meta, confirmado }) => {
      const agora = new Date().toISOString();
      const u = {
        id: randomUUID(), email, encrypted_password: hash,
        email_confirmed_at: confirmado ? agora : null,
        raw_user_meta_data: meta, raw_app_meta_data: {}, created_at: agora, updated_at: agora, last_sign_in_at: null,
      };
      m.set(u.id, u);
      return u;
    },
    atualizar: async (id, c) => Object.assign(m.get(id), c),
    apagar: async (id) => m.delete(id),
  };
}

// Fonte de mudanças falsa: guarda "tabelas" em memória e deixa o teste
// emitir avisos. A visibilidade imita a RLS do app (dono ou destinatário).
export function fonteMemoria() {
  const ouvintes = [];
  const tabelas = { obras: [], mensagens: [], grupo_mensagens: [] };
  return {
    tabelas,
    aoMudar: (cb) => ouvintes.push(cb),
    emitir: (m) => ouvintes.forEach((f) => f(m)),
    lerComoUsuario: async (t, id, claims) =>
      tabelas[t].find((r) => r.id === id && (r.user_id === claims.sub || r.para === claims.sub)) || null,
  };
}

export async function subir({ confirmarEmail = false, postgrestUrl = "http://127.0.0.1:1", funcoesUrl = "http://127.0.0.1:1" } = {}) {
  const repo = repoMemoria();
  const fonte = fonteMemoria();
  const emails = [];
  const arquivosDir = await mkdtemp(join(tmpdir(), "estanty-arq-"));
  const cfg = {
    segredo: SEGREDO, siteUrls: [SITE], origens: [SITE], apiUrlPublica: "", confirmarEmail,
    postgrestUrl, funcoesUrl, arquivosDir, tabelasRealtime: ["obras", "mensagens", "grupo_mensagens"],
  };
  const servidor = criarServidor({ cfg, repo, fonte, enviarEmail: async (e) => { emails.push(e); }, log: () => {} });
  await new Promise((r) => servidor.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${servidor.address().port}`;
  cfg.apiUrlPublica = url;
  const chaves = chavesDoProjeto(SEGREDO);
  const cliente = () =>
    createClient(url, chaves.anon, { auth: { persistSession: false, autoRefreshToken: false } });
  return {
    url, cfg, repo, fonte, emails, chaves, cliente, arquivosDir,
    parar: () => new Promise((r) => { servidor.closeAllConnections?.(); servidor.close(r); }),
  };
}

// Um servidor HTTP qualquer, para fazer de PostgREST / funções.
export async function servidorFalso(tratar) {
  const pedidos = [];
  const s = http.createServer(async (req, res) => {
    const partes = [];
    for await (const p of req) partes.push(p);
    const pedido = { metodo: req.method, caminho: req.url, cab: req.headers, corpo: Buffer.concat(partes).toString() };
    pedidos.push(pedido);
    tratar(pedido, res);
  });
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${s.address().port}`, pedidos, parar: () => new Promise((r) => { s.closeAllConnections?.(); s.close(r); }) };
}

export const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
export const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 2)]);
