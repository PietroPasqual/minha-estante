export function lerConfig(env = process.env) {
  const exigir = (k) => {
    if (!env[k]) throw new Error(`Falta a variável ${k}`);
    return env[k];
  };
  const segredo = exigir("JWT_SECRET");
  if (segredo.length < 32) throw new Error("JWT_SECRET precisa ter 32+ caracteres");
  const lista = (v) => String(v || "").split(",").map((s) => s.trim()).filter(Boolean);
  const siteUrls = lista(exigir("SITE_URLS"));
  return {
    segredo,
    porta: Number(env.PORT || 8080),
    databaseUrl: exigir("DATABASE_URL"),
    postgrestUrl: env.POSTGREST_URL || "http://postgrest:3000",
    funcoesUrl: env.FUNCOES_URL || "http://funcoes:9000",
    arquivosDir: env.ARQUIVOS_DIR || "/dados/arquivos",
    apiUrlPublica: exigir("API_URL_PUBLICA").replace(/\/$/, ""),
    siteUrls,
    origens: lista(env.ORIGENS_PERMITIDAS).length ? lista(env.ORIGENS_PERMITIDAS) : siteUrls.map((s) => new URL(s).origin),
    confirmarEmail: env.CONFIRMAR_EMAIL === "true",
    resendKey: env.RESEND_API_KEY || "",
    emailDe: env.EMAIL_DE || "Estanty <nao-responda@estanty.com.br>",
    tabelasRealtime: lista(env.TABELAS_REALTIME).length ? lista(env.TABELAS_REALTIME) : ["obras", "mensagens", "grupo_mensagens"],
  };
}
