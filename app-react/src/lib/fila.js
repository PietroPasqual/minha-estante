import { escreverJson, lerJson, remover } from "./armazenamento";
// ---------- Fila de sincronização offline ----------
// Guarda as escritas feitas sem internet e resolve os conflitos entre
// elas. Tudo aqui é função pura sobre o localStorage — por isso dá
// para testar sem banco, sem tela e sem rede.

const CHAVE = "sync:fila";

export const estaOffline = () => typeof navigator !== "undefined" && navigator.onLine === false;

export const erroDeRede = (e) =>
  /fetch|network|Load failed|timeout|offline/i.test(String((e && e.message) || e || ""));

// ---------- Por que o id nasce AQUI ----------
// A obra criada offline ganha um uuid de verdade antes de sair do
// aparelho, e é esse uuid que vai como `id` no insert. Assim, se a
// gravação chegar ao banco mas a RESPOSTA se perder (rede caindo no
// milissegundo errado), a fila reenvia e o banco recusa por chave
// duplicada — em vez de criar uma segunda cópia da mesma obra.
//
// O prefixo "tmp_" continua marcando "ainda não confirmada pelo banco",
// que é o que o resto do app usa para não mandar update de uma linha
// que talvez ainda não exista.
const uuid = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
};

export const idTemporario = () => "tmp_" + uuid();

export const ehTemporario = (id) => String(id).startsWith("tmp_");

// O uuid dentro do id temporário. Fila gravada por uma versão ANTIGA do
// app tem "tmp_<data>_<aleatório>", que não é uuid — mandar isso como
// `id` faria o Postgres recusar a linha inteira. Nesse caso devolve
// null e o insert sai sem id, como era antes.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function idRealDe(tmp) {
  const s = String(tmp || "").replace(/^tmp_/, "");
  return UUID.test(s) ? s : null;
}

// "já existe" do Postgres (23505). É sucesso disfarçado de erro: quer
// dizer que a tentativa anterior chegou.
export const ehDuplicata = (e) =>
  String((e && e.code) || "") === "23505" ||
  /duplicate key|already exists/i.test(String((e && e.message) || ""));

export function filaLer() {
  const f = lerJson(CHAVE, []);
  // lista é o contrato: um valor guardado que não seja array (chave
  // sobrescrita à mão, formato antigo) derrubaria todo mundo que itera
  return Array.isArray(f) ? f : [];
}

export function filaGravar(f) {
  escreverJson(CHAVE, f);
  return f;
}

export const filaTamanho = () => filaLer().length;

export function filaLimpar() {
  remover(CHAVE);
}

// Adiciona uma operação resolvendo conflitos:
// - update de obra ainda não criada → funde no próprio insert pendente
// - updates repetidos da mesma obra → viram um só (50 cliques no + = 1 envio)
// - delete → cancela insert/updates pendentes daquela obra
export function filaAdd(op) {
  let f = filaLer();

  if (op.t === "update") {
    const ins = f.find((x) => x.t === "insert" && x.tmp === op.id);
    if (ins) {
      Object.assign(ins.obra, op.fields);
      return filaGravar(f);
    }

    const ja = f.find((x) => x.t === "update" && x.id === op.id);
    if (ja) {
      Object.assign(ja.fields, op.fields);
      return filaGravar(f);
    }
  }

  if (op.t === "delete") {
    const eraNova = f.some((x) => x.t === "insert" && x.tmp === op.id);
    f = f.filter(
      (x) =>
        !(x.t === "insert" && x.tmp === op.id) &&
        !(x.t === "update" && x.id === op.id) &&
        // leitura de obra que está sendo apagada não tem para onde ir:
        // a FK de `leituras` é `on delete cascade`, então o banco a
        // apagaria em seguida — e enviar seria gastar uma requisição
        // para criar uma linha condenada.
        !(x.t === "leitura" && x.id === op.id) &&
        // idem para o feed: `atividades.obra_id` também é `on delete
        // cascade`. E aqui há um segundo motivo, mais forte que
        // economia: publicar "finalizou" uma obra que a pessoa acabou
        // de apagar é anunciar o que ela mandou sumir.
        !(x.t === "atividade" && x.obra_id === op.id)
    );
    if (eraNova) return filaGravar(f); // nunca existiu no banco: some da fila
  }

  // `leitura` NÃO se funde com outra igual, ao contrário do `update`.
  // Duas leituras da mesma obra são dois momentos diferentes — somar os
  // deltas juntaria a leitura de terça com a de quinta num carimbo só, e
  // é justamente o "quando" que esta operação existe para preservar.
  // Cliques rápidos no + já foram agrupados antes, pelo `agendarSalvarCap`.

  f.push(op);
  return filaGravar(f);
}

// Envia a fila na ordem, usando as funções de banco recebidas.
// O que falhar continua guardado para a próxima tentativa.
// Devolve { enviados, remapeados } — remapeados liga id temporário → id real.
export async function filaEnviar({ criar, atualizar, remover, leitura, atividade }) {
  const f = filaLer();
  if (!f.length) return { enviados: 0, remapeados: {} };

  const remapeados = {};
  const restantes = [];
  let enviados = 0;

  for (const op of f) {
    const alvo = remapeados[op.id] || op.id;
    try {
      if (op.t === "insert") {
        const id = idRealDe(op.tmp);
        try {
          const nova = await criar(id ? { ...op.obra, id } : op.obra);
          remapeados[op.tmp] = nova.id;
        } catch (e) {
          // chave duplicada = a tentativa anterior CHEGOU e só a
          // resposta se perdeu. Reenviar de novo criaria a cópia que
          // este id existe para impedir.
          if (!id || !ehDuplicata(e)) throw e;
          remapeados[op.tmp] = id;
        }
        enviados++;
      } else if (op.t === "update") {
        if (ehTemporario(alvo)) {
          restantes.push(op);
          continue;
        }
        await atualizar(alvo, op.fields);
        enviados++;
      } else if (op.t === "delete") {
        if (ehTemporario(alvo)) {
          enviados++;
          continue;
        }
        await remover(alvo);
        enviados++;
      } else if (op.t === "leitura") {
        // Sem `leitura` nas funções recebidas, a operação FICA na fila em
        // vez de sumir: quem chamou o envio sem ela não deve apagar
        // histórico por omissão.
        if (!leitura) {
          restantes.push(op);
          continue;
        }
        // id ainda temporário significa que o insert da obra não passou.
        // A leitura espera: `leituras.obra_id` tem FK, e mandar agora
        // seria erro de chave estrangeira garantido.
        if (ehTemporario(alvo)) {
          restantes.push(op);
          continue;
        }
        await leitura(alvo, op.delta, op.quando);
        enviados++;
      } else if (op.t === "atividade") {
        // Mesma regra do `leitura`: sem a função, fica guardada.
        if (!atividade) {
          restantes.push(op);
          continue;
        }
        // `atividades.obra_id` tem FK; o insert da obra vem primeiro.
        const alvoObra = op.obra_id ? remapeados[op.obra_id] || op.obra_id : null;
        if (alvoObra && ehTemporario(alvoObra)) {
          restantes.push(op);
          continue;
        }
        // Leva o carimbo do momento em que aconteceu. Sem ele, o que
        // você terminou na sexta sem rede apareceria no feed dos seus
        // amigos como se fosse de segunda — e no lugar errado da ordem.
        // `colecao` viaja junto: sem ela, uma lista publicada sem rede
        // chegava ao banco como `listou` sem assunto, e o CHECK
        // (tipo = 'listou') = (colecao is not null) recusava a linha —
        // a operação ficaria na fila para sempre, tentando e apanhando.
        await atividade({
          tipo: op.tipo,
          obra_id: alvoObra,
          colecao: op.colecao || null,
          dados: op.dados,
          quando: op.quando,
        });
        enviados++;
      }
    } catch (e) {
      restantes.push(op);
    }
  }

  filaGravar(restantes);
  return { enviados, remapeados };
}
