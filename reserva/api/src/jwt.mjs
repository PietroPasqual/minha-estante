// JWT HS256 sem dependência. É o mesmo formato que o PostgREST valida
// (`jwt-secret`) e que o supabase-js decodifica no navegador.
import { createHmac, timingSafeEqual } from "node:crypto";

const b64 = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");

export function assinar(claims, segredo, { expiraEm } = {}) {
  const agora = Math.floor(Date.now() / 1000);
  const corpo = { iat: agora, ...claims };
  if (expiraEm) corpo.exp = agora + expiraEm;
  const cabecalho = b64({ alg: "HS256", typ: "JWT" });
  const dados = `${cabecalho}.${b64(corpo)}`;
  const sig = createHmac("sha256", segredo).update(dados).digest("base64url");
  return `${dados}.${sig}`;
}

// Devolve os claims, ou `null` se a assinatura não bate, o formato está
// errado ou o token expirou. Nunca lança: quem chama só decide 401.
export function verificar(token, segredo) {
  if (typeof token !== "string") return null;
  const partes = token.split(".");
  if (partes.length !== 3) return null;
  try {
    const cab = JSON.parse(Buffer.from(partes[0], "base64url").toString());
    if (cab.alg !== "HS256") return null; // fecha o "alg: none"
    const esperado = createHmac("sha256", segredo).update(`${partes[0]}.${partes[1]}`).digest();
    const dado = Buffer.from(partes[2], "base64url");
    if (dado.length !== esperado.length || !timingSafeEqual(dado, esperado)) return null;
    const claims = JSON.parse(Buffer.from(partes[1], "base64url").toString());
    if (claims.exp && claims.exp < Math.floor(Date.now() / 1000)) return null;
    return claims;
  } catch {
    return null;
  }
}

// As duas chaves do front/servidor, no formato do Supabase. Dez anos: são
// chaves de projeto, não de sessão.
export function chavesDoProjeto(segredo) {
  const dezAnos = 10 * 365 * 24 * 3600;
  return {
    anon: assinar({ iss: "estanty", role: "anon" }, segredo, { expiraEm: dezAnos }),
    service_role: assinar({ iss: "estanty", role: "service_role" }, segredo, { expiraEm: dezAnos }),
  };
}

export function tokenDaRequisicao(headers) {
  const auth = headers["authorization"] || "";
  const m = /^Bearer\s+(.+)$/i.exec(auth);
  return (m && m[1]) || headers["apikey"] || null;
}
