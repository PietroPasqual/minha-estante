#!/bin/bash
# A prévia do app no navegador (Passo 16b, ADR 0057). Monta, numa pasta de
# rascunho FORA do repositório, uma cópia do app-mobile com o
# react-native-web instalado sem salvar (--no-save) e as peças que falam
# com o servidor trocadas por versões de mentira. Nada aqui muda o app.
#
# Uso: docs/previa/montar.sh <pasta-de-rascunho>
#   depois: docs/previa/exportar.sh <pasta-de-rascunho>  (a cada mudança)
set -euo pipefail
RASCUNHO="${1:?diga a pasta de rascunho}"
APP="$(cd "$(dirname "$0")/../.." && pwd)"
DESTINO="$RASCUNHO/app"
mkdir -p "$DESTINO"
tar -C "$APP" --exclude=./node_modules --exclude=./dist --exclude=./.expo -cf - . | tar -C "$DESTINO" -xf -
cp "$APP/docs/previa/amostra.mjs" "$DESTINO/vitrine-amostraBase.tmp" 2>/dev/null || true
mkdir -p "$DESTINO/vitrine" && mv "$DESTINO/vitrine-amostraBase.tmp" "$DESTINO/vitrine/amostraBase.js"
mkdir -p "$DESTINO/$(dirname 'metro.config.js')"
cat > "$DESTINO/metro.config.js" <<'FIM_DO_ARQUIVO'
// PRÉVIA: troca as peças que falam com o servidor por versões de mentira.
const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");
const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push("wasm", "lzma");
const TROCAS = {
  "src/dados/supabase.ts": "vitrine/supabase.ts",
  "src/dados/useSessao.ts": "vitrine/useSessao.ts",
  "src/dados/useUserId.ts": "vitrine/useUserId.ts",
  "src/recursos/descobrir/contexto.ts": "vitrine/descobrir.ts",
  "src/sync/useSincronizacao.ts": "vitrine/useSincronizacao.ts",
  "src/recursos/novidades/useConferida.ts": "vitrine/useConferida.ts",
};
config.resolver.resolveRequest = (ctx, nome, plataforma) => {
  const r = ctx.resolveRequest(ctx, nome, plataforma);
  if (r && r.type === "sourceFile") {
    const rel = path.relative(__dirname, r.filePath).split(path.sep).join("/");
    const origem = path.relative(__dirname, ctx.originModulePath).split(path.sep).join("/");
    if (TROCAS[rel] && !origem.startsWith("vitrine/")) {
      return { type: "sourceFile", filePath: path.join(__dirname, TROCAS[rel]) };
    }
  }
  return r;
};
module.exports = config;
FIM_DO_ARQUIVO
mkdir -p "$DESTINO/$(dirname 'app/_layout.tsx')"
cat > "$DESTINO/app/_layout.tsx" <<'FIM_DO_ARQUIVO'
// @ts-nocheck
// PRÉVIA: a raiz do app sem login e sem sincronização, com o banco semeado.
import { Anton_400Regular } from "@expo-google-fonts/anton";
import { Archivo_400Regular } from "@expo-google-fonts/archivo/400Regular";
import { Archivo_600SemiBold } from "@expo-google-fonts/archivo/600SemiBold";
import { Archivo_700Bold } from "@expo-google-fonts/archivo/700Bold";
import { Archivo_800ExtraBold } from "@expo-google-fonts/archivo/800ExtraBold";
import { SpaceGrotesk_700Bold } from "@expo-google-fonts/space-grotesk/700Bold";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { useEffect, useState } from "react";
import { Appearance, Text, View } from "react-native";

if (!Appearance.setColorScheme) Appearance.setColorScheme = () => {};
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ProvedorDeTema, useTema } from "@/design/tema";
import { banco } from "@/dados/banco";
import { obterRepositorio } from "@/recursos/estante/contexto";
import { USER, obrasDoServidor } from "../vitrine/amostra";

async function semear() {
  const repo = await obterRepositorio();
  await repo.receberDoServidor(USER, obrasDoServidor(Date.now()));
  const eleceed = "00000000-0000-4000-8000-000000000100";
  for (let i = 0; i < 3; i++) await repo.avancar(USER, eleceed, 1);
  await repo.avancar(USER, "00000000-0000-4000-8000-000000000107", 1);
  await banco.executar("delete from fila");
}

function Raiz() {
  const { cor } = useTema();
  return (
    <View style={{ flex: 1, backgroundColor: cor.paper }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: cor.paper } }} />
    </View>
  );
}

export default function Layout() {
  const [fontes] = useFonts({ Anton_400Regular, Archivo_400Regular, Archivo_600SemiBold, Archivo_700Bold, Archivo_800ExtraBold, SpaceGrotesk_700Bold });
  const [semeado, setSemeado] = useState<string | null>(null);
  useEffect(() => {
    semear().then(() => setSemeado("ok")).catch((e) => { console.error("semear", e); setSemeado(String(e)); });
  }, []);
  if (!fontes || !semeado) return null;
  return (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 412, height: 915 }, insets: { top: 24, bottom: 48, left: 0, right: 0 } }}>
      <ProvedorDeTema
        // ?tema=claro na URL abre a prévia no tema claro (ADR 0062).
        escolhaInicial={
          typeof location !== "undefined" && location.search.includes("tema=claro")
            ? "claro"
            : "escuro"
        }
        gravar={async () => {}}
      >
        {semeado !== "ok" ? <Text style={{ color: "red" }}>{semeado}</Text> : null}
        <Raiz />
      </ProvedorDeTema>
    </SafeAreaProvider>
  );
}
FIM_DO_ARQUIVO
mkdir -p "$DESTINO/$(dirname 'vitrine/amostra.ts')"
cat > "$DESTINO/vitrine/amostra.ts" <<'FIM_DO_ARQUIVO'
// @ts-nocheck
import { OBRAS, capa } from "./amostraBase";
export const USER = "00000000-0000-4000-8000-000000000001";
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const dia = (agora: number, n: number) => new Date(agora - n * 864e5).toISOString();
const relida = (name: string, status: string) => name === "Bleach" && status === "finalizado";
export function obrasDoServidor(agora: number) {
  return OBRAS.map(([name, tipo, status, chapter, last, fav, comCapa, serie, temporada], i) => ({
    id: uuid(100 + i), name, chapter, lastChapter: last, status, tipo,
    coverUrl: comCapa ? capa(name, i) : null, favorite: fav, rating: status === "finalizado" ? 8 + (i % 3) * 0.5 : null, tags: [], serie,
    // Términos, uma releitura (o Bleach, lido duas vezes) e começos espalhados: o diário e os números do Perfil saem cheios.
    primeiroCapitulo: null, releituras: relida(name, status) ? [dia(agora, 34)] : [],
    finalizacoes: status === "finalizado" ? (relida(name, status) ? [dia(agora, 70), dia(agora, 6)] : [dia(agora, 9 + i * 7)]) : [],
    criadaEm: dia(agora, 45 + i * 8),
    resenha: null, resenhaSpoiler: false, nota: null, notaPublica: false, volumes: [], temporada,
    midiaId: null, pubStatus: null, link: null, atualizadaEm: agora - i * 3600e3 * 7,
  }));
}
export const POPULARES = [
  ["Frieren: Beyond Journey's End", "anime", 7, 28], ["Sword Art Online", "anime", 6, 25],
  ["Chainsaw Man", "anime", 5, 12], ["Solo Leveling", "manga", 5, 200], ["Jujutsu Kaisen", "manga", 4, 271],
].map(([titulo, tipo, n, total], i) => ({ midia_id: uuid(500 + i), titulo, capa_url: i === 2 ? null : capa(titulo, i + 3), tipo, n_pessoas: n, total }));
export const SUGESTOES = [
  ["Reacher", 2022, "Ação"], ["Sobrenatural", 2005, "Fantasia"], ["The Boys", 2019, "Ação"],
].map(([titulo, ano, g], i) => ({ id: `tmdb:${900 + i}`, titulo, total: 8, pub: "finalizada", capa: i === 0 ? null : capa(titulo, i + 5), ano, sinopse: "Uma sinopse de exemplo.", generos: [g], altTitles: [], adulto: false, ids: { tmdb: String(900 + i) }, nota: 8.1 }));
FIM_DO_ARQUIVO
mkdir -p "$DESTINO/$(dirname 'vitrine/supabase.ts')"
cat > "$DESTINO/vitrine/supabase.ts" <<'FIM_DO_ARQUIVO'
// @ts-nocheck
// PRÉVIA: o cliente de mentira. Sem rede: toda consulta devolve vazio, menos
// a linha de `perfis`, os totais do nível e as contagens de amigos e grupos,
// para a tela de Perfil sair cheia.
import { USER } from "./amostra";
export const CHAVE_DA_SESSAO = "estanty.sessao";
const memoria = new Map();
export const cofre = { ler: async (c) => memoria.get(c) ?? null, gravar: async (c, v) => void memoria.set(c, v), apagar: async (c) => void memoria.delete(c) };
export function armazenamentoNoCofre() { return { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} }; }
export function aplicarEstado() {}
export async function renovarSessao() { return null; }
const SESSAO = { user: { id: USER, email: "ana@exemplo.invalid", user_metadata: { display_name: "Ana" }, created_at: "2025-03-03T12:00:00Z", last_sign_in_at: "2026-10-07T13:42:00Z" }, access_token: "x" };
const PERFIL = { user_id: USER, display_name: "Ana", username: "ana_le", titulo: "Colecionador", insignias: ["colecionador", "fim-de-jornada", "multimidia"], mostrar_nivel: true };
const TOTAIS = [{ total_capitulos: 1256, total_episodios: 409, total_paginas: 0, total_minutos: 127 }];
function consulta(dado = null, contagem = 0) {
  let um = false;
  const resolver = () => Promise.resolve({ data: dado ?? (um ? null : []), error: null, count: contagem });
  const p = new Proxy(function () {}, { get(_, k) {
    if (k === "then") return (a, b) => resolver().then(a, b);
    if (k === "catch") return (b) => resolver().catch(b);
    if (k === "finally") return (f) => resolver().finally(f);
    return () => { if (k === "single" || k === "maybeSingle") um = true; return p; };
  } });
  return p;
}
const canal = new Proxy({}, { get: (_, k) => (k === "then" ? undefined : () => canal) });
const cliente = {
  from: (t) => consulta(t === "perfis" ? PERFIL : null, t === "amizades" ? 4 : t === "grupo_membros" ? 1 : 0), rpc: (n) => consulta(n === "estatisticas_publicas" ? TOTAIS : null), channel: () => canal, removeChannel: async () => {},
  functions: { invoke: async () => ({ data: null, error: null }) },
  auth: { getSession: async () => ({ data: { session: SESSAO }, error: null }), getUser: async () => ({ data: { user: SESSAO.user }, error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), startAutoRefresh() {}, stopAutoRefresh() {}, signOut: async () => ({ error: null }), refreshSession: async () => ({ data: { session: SESSAO }, error: null }) },
};
export function obterCliente() { return cliente; }
export function esquecerCliente() {}
FIM_DO_ARQUIVO
mkdir -p "$DESTINO/$(dirname 'vitrine/useSessao.ts')"
cat > "$DESTINO/vitrine/useSessao.ts" <<'FIM_DO_ARQUIVO'
import { USER } from "./amostra";
export type Sessao = { userId: string | null; email: string | null; pronto: boolean };
export function useSessao(): Sessao { return { userId: USER, email: "ana@exemplo.invalid", pronto: true }; }
FIM_DO_ARQUIVO
mkdir -p "$DESTINO/$(dirname 'vitrine/useUserId.ts')"
cat > "$DESTINO/vitrine/useUserId.ts" <<'FIM_DO_ARQUIVO'
import { USER } from "./amostra";
export function useUserId(): string | null { return USER; }
FIM_DO_ARQUIVO
mkdir -p "$DESTINO/$(dirname 'vitrine/useSincronizacao.ts')"
cat > "$DESTINO/vitrine/useSincronizacao.ts" <<'FIM_DO_ARQUIVO'
export type EstadoDaSync = { disparar: (gatilho: unknown) => void; pronto: boolean };
export function useSincronizacao(): EstadoDaSync { return { disparar: () => {}, pronto: true }; }
FIM_DO_ARQUIVO
mkdir -p "$DESTINO/$(dirname 'vitrine/useConferida.ts')"
cat > "$DESTINO/vitrine/useConferida.ts" <<'FIM_DO_ARQUIVO'
export function useConferida(_userId: string | null): void {}
FIM_DO_ARQUIVO
mkdir -p "$DESTINO/$(dirname 'vitrine/descobrir.ts')"
cat > "$DESTINO/vitrine/descobrir.ts" <<'FIM_DO_ARQUIVO'
// @ts-nocheck
import { POPULARES, SUGESTOES } from "./amostra";
export function fonteDaDescoberta() {
  return {
    rpc: async (nome) => ({ data: nome === "populares_de_sempre" ? POPULARES : [], error: null }),
    midia: async () => ({ data: null, error: null }),
    midias: async () => ({ data: [], error: null }),
    invocar: async () => ({ data: null, error: null }),
  };
}
export function fontesDoParaVoce() {
  return {
    idsDoAniList: async () => new Map(),
    parecidasCom: async () => SUGESTOES,
    popularesPorGenero: async () => SUGESTOES,
    popularesPorGeneroTmdb: async () => SUGESTOES,
    espera: async () => {},
  };
}
FIM_DO_ARQUIVO

cd "$DESTINO"
npm ci
npm install --no-save react-native-web@~0.21.0 react-dom@19.2.3 @expo/metro-runtime@~57.0.16
echo "pronto: $DESTINO"
