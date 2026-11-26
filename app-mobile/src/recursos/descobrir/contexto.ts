import { obterCliente } from "@/dados/supabase";
import type { Ambiente } from "@/recursos/catalogo/buscar";
import { ambienteDoCatalogo } from "@/recursos/catalogo/contexto";
import type { FontesDoParaVoce } from "@/recursos/descobrir/paraVoce";
import {
  esperaDoAniList,
  idsDoAniList,
  parecidasCom,
  popularesPorGenero,
  popularesPorGeneroTmdb,
} from "@/recursos/descobrir/recomendar";
import type { FonteDaDescoberta, Resposta } from "@/recursos/descobrir/servico";

// O cliente de verdade atrás da `FonteDaDescoberta`. A sessão é a do
// cliente: as duas listas e a nota da comunidade exigem conta, e a RLS de
// `midias` é "leitura para quem tem conta".
export function fonteDaDescoberta(): FonteDaDescoberta {
  const cliente = obterCliente();
  return {
    rpc: async (nome, args) => (await cliente.rpc(nome, args)) as Resposta,
    midia: async (id, colunas) =>
      (await cliente.from("midias").select(colunas).eq("id", id).maybeSingle()) as Resposta,
    midias: async (ids, colunas) =>
      (await cliente
        .from("midias")
        .select(colunas)
        .in("id", [...ids])) as Resposta,
    invocar: async (nome, corpo) =>
      (await cliente.functions.invoke(nome, { body: corpo })) as Resposta,
  };
}

// ---------- as fontes do "Para você" (Passo 9g, ADR 0033) ----------
// O ambiente (com o cache do aparelho) só é montado na primeira pergunta, e
// uma vez: a seção sem estante nem pergunta nada.
export function fontesDoParaVoce(): FontesDoParaVoce {
  let ambiente: Promise<Ambiente> | null = null;
  const doCatalogo = () => (ambiente ??= ambienteDoCatalogo());
  return {
    idsDoAniList: (ids) => idsDoAniList(fonteDaDescoberta(), ids),
    parecidasCom: async (id, tipo, n, p) => parecidasCom(id, tipo, n, p, await doCatalogo()),
    popularesPorGenero: async (g, tipo, n, p) =>
      popularesPorGenero(g, tipo, n, p, await doCatalogo()),
    popularesPorGeneroTmdb: async (id, tipo, n, p) =>
      popularesPorGeneroTmdb(id, tipo, n, p, await doCatalogo()),
    espera: () => esperaDoAniList(),
  };
}
