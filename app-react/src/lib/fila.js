// ---------- Fila de sincronização offline ----------
// Guarda as escritas feitas sem internet e resolve os conflitos entre
// elas. Tudo aqui é função pura sobre o localStorage — por isso dá
// para testar sem banco, sem tela e sem rede.

import { escreverJson, lerJson, remover } from "./armazenamento";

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

// ---------- cada operação ganha um número ----------
// Sem ele não dá para saber, no fim de um envio, QUAIS entradas da fila
// guardada eram as que acabaram de sair — e o envio regravava a fila com
// o que sobrou, apagando o que tivesse sido enfileirado durante o voo.
// Medido: capítulo lido no meio de uma sincronização sumia sem deixar
// rastro.
//
// O número é gravado junto e sobrevive ao recarregamento, então continua
// de onde parou em vez de recomeçar do zero e colidir com o que já
// estava na fila.
let contador = 0;
const proximoNumero = (f) => {
  if (!contador) contador = f.reduce((m, o) => Math.max(m, o.n || 0), 0);
  return ++contador;
};

// Enquanto um envio está no ar, as entradas dele ficam aqui. `filaAdd`
// consulta este conjunto para não FUNDIR nada numa operação que já saiu
// do aparelho: a fusão altera o objeto no lugar, e o que fosse escrito
// depois do envio ter lido a fila iria embora junto quando ela fosse
// regravada.
const noAr = new Set();

// Adiciona uma operação resolvendo conflitos:
// - update de obra ainda não criada → funde no próprio insert pendente
// - updates repetidos da mesma obra → viram um só (50 cliques no + = 1 envio)
// - delete → cancela insert/updates pendentes daquela obra
//
// Nenhum desses três vale para operação que está no ar: ali a resposta
// certa é enfileirar uma nova, que no pior caso vira um envio a mais —
// e envio a mais de `update` é idempotente, enquanto fusão perdida é
// alteração perdida.
export function filaAdd(op) {
  let f = filaLer();
  op = { ...op, n: proximoNumero(f) };
  const parado = (x) => !noAr.has(x.n);

  if (op.t === "update") {
    const ins = f.find((x) => x.t === "insert" && x.tmp === op.id && parado(x));
    if (ins) {
      Object.assign(ins.obra, op.fields);
      return filaGravar(f);
    }

    const ja = f.find((x) => x.t === "update" && x.id === op.id && parado(x));
    if (ja) {
      Object.assign(ja.fields, op.fields);
      return filaGravar(f);
    }
  }

  if (op.t === "delete") {
    const eraNova = f.some((x) => x.t === "insert" && x.tmp === op.id && parado(x));
    f = f.filter(
      (x) =>
        !(x.t === "insert" && x.tmp === op.id && parado(x)) &&
        !(x.t === "update" && x.id === op.id && parado(x)) &&
        // leitura de obra que está sendo apagada não tem para onde ir:
        // a FK de `leituras` é `on delete cascade`, então o banco a
        // apagaria em seguida — e enviar seria gastar uma requisição
        // para criar uma linha condenada.
        !(x.t === "leitura" && x.id === op.id && parado(x)) &&
        // idem para o feed: `atividades.obra_id` também é `on delete
        // cascade`. E aqui há um segundo motivo, mais forte que
        // economia: publicar "finalizou" uma obra que a pessoa acabou
        // de apagar é anunciar o que ela mandou sumir.
        !(x.t === "atividade" && x.obra_id === op.id && parado(x))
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

// ---------- dois envios ao mesmo tempo mandavam tudo duas vezes ----------
// `sincronizar` é chamado ao abrir o app, a cada evento `online` e ao
// sair da conta. Numa rede instável o `online` pisca, e o segundo
// disparo entrava enquanto o primeiro ainda estava no `await`: os dois
// liam a MESMA fila (ela só é regravada no fim) e mandavam tudo de novo.
//
// `insert` aguenta, porque o id nasce aqui e o banco recusa a duplicata.
// `update` é idempotente. Mas `leitura` e `atividade` são INSERTs de
// linha nova: medido, uma leitura de 3 capítulos era enviada duas vezes
// e virava 6 nas estatísticas e na meta da semana — e o feed do amigo
// ganhava o mesmo evento repetido.
//
// A fila inteira passa a ser servida por uma ordem só. Um disparo que
// chegue durante outro não é descartado: ele espera e roda em seguida,
// e o `if (!f.length)` faz dele um retorno imediato quando não sobrou
// nada. Descartar perderia o que foi enfileirado no meio do envio.
// ---------- e a corrente precisa se soltar ----------
// Não é por memória. É porque um envio ocioso tem de COMEÇAR na hora:
// `enviarAgora` marca as operações como "no ar" antes do primeiro
// `await`, e é isso que impede o `filaAdd` seguinte de fundir alteração
// numa operação que já saiu. Se `emVoo` ficasse preso a uma promessa já
// resolvida, todo envio nasceria adiado por um microtask — e quem
// chamasse `filaEnviar` e mexesse na obra na linha seguinte encontraria
// o conjunto ainda vazio.
//
// Eu tinha apagado estas linhas por achá-las mortas: nenhum mutante as
// matava. Matava porque faltava o teste de fusão durante o voo; com ele,
// apagá-las manda o valor errado para o banco.
let emVoo = null;

export function filaEnviar(fns) {
  const rodar = () => enviarAgora(fns);
  const meu = emVoo ? emVoo.then(rodar, rodar) : rodar();
  emVoo = meu;
  const soltar = () => {
    if (emVoo === meu) emVoo = null;
  };
  meu.then(soltar, soltar);
  return meu;
}

// Envia a fila na ordem, usando as funções de banco recebidas.
// O que falhar continua guardado para a próxima tentativa.
// Devolve { enviados, remapeados } — remapeados liga id temporário → id real.
async function enviarAgora({ criar, atualizar, remover, leitura, atividade }) {
  const f = filaLer();
  if (!f.length) return { enviados: 0, remapeados: {} };
  f.forEach((o) => noAr.add(o.n));
  try {
    return await despachar(f, { criar, atualizar, remover, leitura, atividade });
  } finally {
    f.forEach((o) => noAr.delete(o.n));
  }
}

async function despachar(f, { criar, atualizar, remover, leitura, atividade }) {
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

  // ---------- regravar o que sobrou não pode apagar o que chegou ----------
  // A fila é relida AGORA, e não se reaproveita a cópia lida no começo:
  // entre uma coisa e outra a pessoa continuou usando o app. Sai só o
  // que ESTE envio despachou, identificado pelo número da operação; o
  // que falhou e o que entrou no meio ficam.
  const despachadas = new Set(f.filter((o) => !restantes.includes(o)).map((o) => o.n));

  // ---------- o id temporário precisa virar o real aqui ----------
  // `remapeados` só existe durante o envio. Uma operação que ficou na
  // fila apontando para um id temporário cujo insert JÁ passou nunca
  // mais sairia: todo envio seguinte começa com o remapeamento vazio, vê
  // o "tmp_" e devolve a operação para a fila. Ficaria tentando para
  // sempre, em silêncio.
  //
  // Antes isso não aparecia porque `filaAdd` fundia o update dentro do
  // insert pendente. Ele deixou de fundir quando o insert está no ar —
  // senão a alteração se perdia — e aí o caso ficou alcançável.
  const comIdReal = (o) => {
    const id = o.id && remapeados[o.id];
    const obra = o.obra_id && remapeados[o.obra_id];
    if (!id && !obra) return o;
    return { ...o, ...(id ? { id } : {}), ...(obra ? { obra_id: obra } : {}) };
  };

  filaGravar(
    filaLer()
      .filter((o) => !despachadas.has(o.n))
      .map(comIdReal)
  );
  return { enviados, remapeados };
}
