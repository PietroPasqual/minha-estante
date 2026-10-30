import { lerJson, escreverJson, remover } from "./armazenamento";

// ---------- o que a pessoa montou na demonstração não se perde ----------
// A demonstração deixa adicionar e até importar obras sem conta. Quem
// gastava três minutos ali e depois tocava em "Criar conta" caía numa
// estante VAZIA e refazia tudo. Agora as obras que a pessoa criou (as de
// exemplo, não — essas são do app) ficam guardadas neste aparelho e, no
// primeiro login, o app oferece trazê-las.
//
// localStorage e não sessionStorage: a confirmação de e-mail do cadastro
// costuma abrir o app numa ABA NOVA, e a sessão da aba antiga não
// atravessa. O prazo de uma semana é o que impede uma demonstração
// esquecida de reaparecer meses depois numa conta qualquer do aparelho.

export const CHAVE_DEMONSTRACAO = "estante:demo-obras";
const PRAZO_MS = 7 * 24 * 3600 * 1000;

// Só os campos que viram obra: o resto (id de demonstração, carimbos)
// não tem lugar na conta de verdade.
const CAMPOS = ["name", "tipo", "chapter", "last_chapter", "status", "rating", "favorite"];

export function guardarObrasDaDemonstracao(obras, agora = Date.now()) {
  const criadas = (obras || []).filter((o) => String(o.id || "").startsWith("demo-nova-"));
  if (!criadas.length) {
    remover(CHAVE_DEMONSTRACAO);
    return;
  }
  escreverJson(CHAVE_DEMONSTRACAO, {
    em: agora,
    obras: criadas.map((o) => Object.fromEntries(CAMPOS.map((c) => [c, o[c] ?? null]))),
  });
}

export function obrasDaDemonstracao(agora = Date.now()) {
  const guardado = lerJson(CHAVE_DEMONSTRACAO, null);
  if (!guardado || !Array.isArray(guardado.obras) || !guardado.obras.length) return [];
  if (!(agora - Number(guardado.em) < PRAZO_MS)) {
    remover(CHAVE_DEMONSTRACAO);
    return [];
  }
  return guardado.obras;
}

export const esquecerObrasDaDemonstracao = () => remover(CHAVE_DEMONSTRACAO);

// O status da estante na língua dos importadores (lib/importar.js), para
// a obra da demonstração passar pela MESMA prévia de duplicatas que uma
// lista do AniList — quem já tinha "Berserk" não ganha outro.
const STATUS_EXTERNO = {
  lendo: "CURRENT",
  comecar: "PLANNING",
  finalizado: "COMPLETED",
  em_pausa: "PAUSED",
  dropado: "DROPPED",
};

export const entradaDaDemonstracao = (o) => ({
  titulo: o.name,
  tipo: o.tipo || "manga",
  statusExterno: STATUS_EXTERNO[o.status] || "PLANNING",
  progresso: o.chapter || 0,
  total: o.last_chapter || 0,
  nota: o.rating ?? null,
});
