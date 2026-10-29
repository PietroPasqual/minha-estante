#!/usr/bin/env node
// Gera o .env da reserva: segredos aleatórios + as duas chaves JWT (anon e
// service_role) assinadas com o JWT_SECRET. Não sobrescreve um .env existente.
//
//   node scripts/gerar-chaves.mjs [api.estanty.com.br]
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chavesDoProjeto } from "../api/src/jwt.mjs";

const aqui = dirname(fileURLToPath(import.meta.url));
const destino = join(aqui, "..", ".env");
const dominio = process.argv[2] || "api.estanty.com.br";

if (existsSync(destino)) {
  console.error(`Já existe ${destino}. Apague-o de propósito se quer chaves NOVAS (todas as sessões caem).`);
  process.exit(1);
}

const aleatorio = (n) => randomBytes(n).toString("base64url");
const jwtSecret = aleatorio(48);
const { anon, service_role } = chavesDoProjeto(jwtSecret);

const modelo = readFileSync(join(aqui, "..", ".env.example"), "utf8");
const valores = {
  API_DOMINIO: dominio,
  POSTGRES_PASSWORD: aleatorio(24),
  AUTHENTICATOR_SENHA: aleatorio(24),
  JWT_SECRET: jwtSecret,
  ANON_KEY: anon,
  SERVICE_ROLE_KEY: service_role,
  CRON_SECRET: aleatorio(24),
};
const texto = modelo
  .split("\n")
  .map((l) => {
    const m = /^([A-Z_]+)=(.*)$/.exec(l);
    return m && m[1] in valores ? `${m[1]}=${valores[m[1]]}` : l;
  })
  .join("\n");
writeFileSync(destino, texto, { mode: 0o600 });

console.log(`Escrito: ${destino} (permissão 600, fora do git)\n`);
console.log("No Cloudflare Pages (Settings → Variables and Secrets), Production E Preview:");
console.log(`  VITE_SUPABASE_URL      = https://${dominio}`);
console.log(`  VITE_SUPABASE_ANON_KEY = ${anon}`);
console.log("\nGuarde o .env num gerenciador de senhas: sem o JWT_SECRET não há como regerar as chaves.");
