// ---------- Fila de sincronização offline ----------
// Guarda as escritas feitas sem internet e resolve os conflitos entre
// elas. Tudo aqui é função pura sobre o localStorage — por isso dá
// para testar sem banco, sem tela e sem rede.

const CHAVE = "sync:fila";

export const estaOffline = () =>
  typeof navigator !== "undefined" && navigator.onLine === false;

export const erroDeRede = (e) =>
  /fetch|network|Load failed|timeout|offline/i.test(String((e && e.message) || e || ""));

export const idTemporario = () =>
  "tmp_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);

export const ehTemporario = (id) => String(id).startsWith("tmp_");

export function filaLer() {
  try { return JSON.parse(localStorage.getItem(CHAVE) || "[]"); } catch (e) { return []; }
}

export function filaGravar(f) {
  try { localStorage.setItem(CHAVE, JSON.stringify(f)); } catch (e) {}
  return f;
}

export const filaTamanho = () => filaLer().length;

export function filaLimpar() {
  localStorage.removeItem(CHAVE);
}

// Adiciona uma operação resolvendo conflitos:
// - update de obra ainda não criada → funde no próprio insert pendente
// - updates repetidos da mesma obra → viram um só (50 cliques no + = 1 envio)
// - delete → cancela insert/updates pendentes daquela obra
export function filaAdd(op) {
  let f = filaLer();

  if (op.t === "update") {
    const ins = f.find((x) => x.t === "insert" && x.tmp === op.id);
    if (ins) { Object.assign(ins.obra, op.fields); return filaGravar(f); }

    const ja = f.find((x) => x.t === "update" && x.id === op.id);
    if (ja) { Object.assign(ja.fields, op.fields); return filaGravar(f); }
  }

  if (op.t === "delete") {
    const eraNova = f.some((x) => x.t === "insert" && x.tmp === op.id);
    f = f.filter((x) => !(x.t === "insert" && x.tmp === op.id) && !(x.t === "update" && x.id === op.id));
    if (eraNova) return filaGravar(f);   // nunca existiu no banco: some da fila
  }

  f.push(op);
  return filaGravar(f);
}

// Envia a fila na ordem, usando as funções de banco recebidas.
// O que falhar continua guardado para a próxima tentativa.
// Devolve { enviados, remapeados } — remapeados liga id temporário → id real.
export async function filaEnviar({ criar, atualizar, remover }) {
  const f = filaLer();
  if (!f.length) return { enviados: 0, remapeados: {} };

  const remapeados = {};
  const restantes = [];
  let enviados = 0;

  for (const op of f) {
    const alvo = remapeados[op.id] || op.id;
    try {
      if (op.t === "insert") {
        const nova = await criar(op.obra);
        remapeados[op.tmp] = nova.id;
        enviados++;
      } else if (op.t === "update") {
        if (ehTemporario(alvo)) { restantes.push(op); continue; }
        await atualizar(alvo, op.fields);
        enviados++;
      } else if (op.t === "delete") {
        if (ehTemporario(alvo)) { enviados++; continue; }
        await remover(alvo);
        enviados++;
      }
    } catch (e) {
      restantes.push(op);
    }
  }

  filaGravar(restantes);
  return { enviados, remapeados };
}
