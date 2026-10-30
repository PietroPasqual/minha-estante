// ---------- Fila de sincronização offline ----------
// Guarda as escritas feitas sem internet e resolve os conflitos entre
// elas. Tudo aqui é função pura sobre o localStorage — por isso dá
// para testar sem banco, sem tela e sem rede.

import { escreverJson, lerJson, remover } from "./armazenamento";

// ---------- a fila é DE UMA CONTA, não do aparelho ----------
// Ela era uma chave só, `sync:fila`, e nada nela dizia de quem era. Só
// `sairComSeguranca` a esvaziava — o caminho deliberado de sair. Sessão
// expirada, token que não renova e login de outra aba passam por
// `setUser`, que limpa dezoito chaves de estado e não tocava nesta.
//
// O resultado é o pior tipo de defeito que este app pode ter: a conta B
// enviando, com as credenciais dela, o que a conta A escreveu sem rede.
// Como `obras.user_id` tem `default auth.uid()`, a obra de A nasceria
// dentro da estante de B.
//
// Agora cada conta tem a sua gaveta, e a operação carrega o dono. As
// duas coisas, e não uma: a chave separa, e o `userId` de cada operação
// é o que permite RECUSAR o que estiver na gaveta errada em vez de
// confiar no nome dela.
const PREFIXO = "sync:fila";

// A chave de antes desta versão. Fica aqui só para a migração de uma vez
// — ver `adotarFilaAntiga`.
const CHAVE_ANTIGA = PREFIXO;

const chaveDe = (dono) => `${PREFIXO}:${dono}`;

// ---------- quem é a conta ativa ----------
// Estado de módulo, como o `contador`, o `noAr` e o `emVoo` logo abaixo:
// existe UMA sessão por vez, e a fila é dela. Quem diz é o `setUser` do
// authSlice, que é o único lugar do app onde a sessão muda.
//
// Nasce nulo de propósito. Sem conta não se lê fila nenhuma (devolve
// vazio) e não se ENFILEIRA: perder uma escrita porque ninguém disse de
// quem ela é seria trocar o defeito de misturar pelo de sumir. Por isso
// `filaAdd` recusa alto, com erro, em vez de engolir.
let conta = null;
let versaoDaConta = 0;

export function filaConta(dono) {
  const proxima = dono || null;
  if (proxima !== conta) versaoDaConta++;
  conta = proxima;
  return conta;
}

export const filaContaAtual = () => conta;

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
export const idOperacao = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
};

export const idTemporario = () => "tmp_" + idOperacao();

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

// ---------- que tipo de falha foi esta ----------
// Antes havia uma pergunta só — `erroDeRede` — e todo o resto caía num
// `catch` que devolvia a operação para a fila sem olhar. Uma falha de
// validação, de RLS ou de coluna inexistente voltava para a fila e
// reaparecia a cada abertura do app, para sempre, sem ninguém saber.
//
// A classe importa porque as curas são opostas: rede se resolve
// esperando; RLS e validação não se resolvem nunca sozinhas. Só quem
// distingue as duas pode parar de tentar sem descartar.
//
// Os códigos são os do PostgREST/Postgres, e estão aqui em vez de
// espalhados por `if`s: 42501 é RLS/permissão, 23503 é chave estrangeira,
// 23514 é CHECK, 22P02 é tipo inválido, 42703/42P01 são coluna e tabela
// que não existem, PGRST20x é a API não achar a função ou a tabela.
export function classeDoErro(e) {
  if (!e) return "desconhecido";
  const codigo = String(e.code || "");
  const msg = String(e.message || e || "");

  if (/timeout|timed out|ETIMEDOUT|57014/i.test(codigo + " " + msg)) return "timeout";
  if (erroDeRede(e)) return "rede";
  if (codigo === "42501" || /row-level security|permission denied/i.test(msg)) return "rls";
  if (codigo === "23503") return "fk";
  if (codigo === "23514" || codigo === "22P02" || codigo === "23502") return "validacao";
  if (codigo === "42703" || codigo === "42P01" || /^PGRST2/.test(codigo)) return "ausente";
  return "desconhecido";
}

// ---------- isto vai se resolver esperando? ----------
// Rede e timeout, sim. RLS, validação e chave estrangeira, não: elas
// dependem de o banco ou o dado mudarem, e nenhuma quantidade de
// tentativas muda qualquer um dos dois.
//
// "Coluna/tabela ausente" é o caso interessante e fica de fora dos
// permanentes de propósito: quem não rodou o `.sql` ainda vai rodar, e
// aí a operação passa. Ela não fica tentando à toa porque o backoff a
// espaça, e o teto de tentativas acaba mandando-a para a quarentena.
const PERMANENTES = new Set(["rls", "validacao", "fk"]);

// ---------- quantas vezes, e de quanto em quanto ----------
// Sete tentativas com dobra a partir de 30s dão pouco mais de 32 minutos
// até a última — tempo de sobra para uma rede instável se resolver, e
// pouco o bastante para a pessoa ainda associar o aviso ao que fez.
//
// O teto de 30 minutos entre tentativas existe para o app que fica
// semanas aberto no computador não chegar a intervalos de dias.
const TENTATIVAS_MAX = 7;
const ESPERA_BASE = 30_000;
const ESPERA_TETO = 30 * 60_000;

const proximaEspera = (tentativas) =>
  Math.min(ESPERA_BASE * 2 ** Math.max(0, tentativas - 1), ESPERA_TETO);

// ---------- a operação que não vai mais sozinha ----------
// Ela NÃO é descartada. Fica na fila com `quarentena`, fora do ciclo de
// repetição, esperando alguém decidir — é alteração de gente, e o brief
// deste bloco é explícito: nunca apagar sem consentimento.
//
// Duas portas levam aqui: erro permanente (RLS, validação, chave
// estrangeira), que não se resolve esperando, e o teto de tentativas,
// que é para tudo o mais.
const emQuarentena = (op) => !!op.quarentena;

const marcarFalha = (op, erro, agora) => {
  const classe = classeDoErro(erro);
  const tentativas = (op.tentativas || 0) + 1;
  const desistir = PERMANENTES.has(classe) || tentativas >= TENTATIVAS_MAX;
  return {
    ...op,
    tentativas,
    classe,
    // A mensagem, e não o objeto: o erro do Supabase carrega `details` e
    // `hint` que podem trazer conteúdo da linha, e isto vai para o
    // localStorage. Cortada, porque o campo é para diagnóstico e não
    // para depósito.
    ultimoErro: String((erro && erro.message) || erro || "").slice(0, 300),
    ultimaTentativa: agora,
    proximaTentativa: desistir ? null : agora + proximaEspera(tentativas),
    ...(desistir ? { quarentena: true } : {}),
  };
};

// "já existe" do Postgres (23505). É sucesso disfarçado de erro: quer
// dizer que a tentativa anterior chegou.
export const ehDuplicata = (e) =>
  String((e && e.code) || "") === "23505" ||
  /duplicate key|already exists/i.test(String((e && e.message) || ""));

// ---------- a fila que já estava no aparelho ----------
// Quem atualizar o app com escritas pendentes tem elas na chave antiga,
// sem dono. Apagá-las seria perder alteração de gente; deixá-las seria
// mantê-las globais para sempre.
//
// Então elas são ADOTADAS uma vez, pela primeira conta que abrir o app
// depois da atualização, e ganham o `userId` dela. O app nunca enfileira
// deslogado, então essas operações são de alguém que usou ESTE aparelho.
//
// A janela em que isso erra é estreita e vale dizer qual é: A escreve
// sem rede, não sincroniza, e B entra antes de A voltar. Aí B adota o
// que era de A — exatamente o que este arquivo existe para impedir. É o
// preço de uma migração que não descarta, e ela acontece UMA vez; a
// partir da segunda abertura cada conta já tem a sua gaveta.
function adotarFilaAntiga(dono) {
  const antiga = lerJson(CHAVE_ANTIGA, null);
  if (!Array.isArray(antiga) || !antiga.length) {
    if (antiga != null) remover(CHAVE_ANTIGA);
    return null;
  }
  const minha = lerJson(chaveDe(dono), []);
  const juntas = [
    ...(Array.isArray(minha) ? minha : []),
    ...antiga.map((o) => ({ ...o, userId: dono })),
  ];
  escreverJson(chaveDe(dono), juntas);
  remover(CHAVE_ANTIGA);
  return juntas;
}

export function filaLer(dono = conta) {
  if (!dono) return [];
  const adotada = adotarFilaAntiga(dono);
  if (adotada) return adotada;
  const f = lerJson(chaveDe(dono), []);
  // lista é o contrato: um valor guardado que não seja array (chave
  // sobrescrita à mão, formato antigo) derrubaria todo mundo que itera
  return Array.isArray(f) ? f : [];
}

// ---------- devolve se PERSISTIU ----------
// `escrever` (armazenamento.js) já respondia isso desde sempre, e este
// arquivo jogava a resposta fora. Com a cota estourada ou o
// armazenamento bloqueado, a fila vive só no espelho de memória: a
// sessão segue normal e tudo some quando a aba fecha — com o app tendo
// dito "salvo offline".
//
// Quem grava passa a saber. Avisar é do syncSlice, que tem tela.
export function filaGravar(f, dono = conta) {
  if (!dono) return false;
  return escreverJson(chaveDe(dono), f);
}

export const filaTamanho = () => filaLer().length;

// Esvazia uma gaveta. Sem argumento, a da conta ATIVA — que é o que o
// `sairComSeguranca` faz depois de confirmar que não sobrou nada para
// enviar, e a pendência de quem não está logado não é assunto de quem
// está.
//
// ---------- por que ele passou a aceitar um dono ----------
// A exclusão de conta precisa descartar a fila ANTES de chamar a função
// que apaga (passo 6 do `supabase/EXCLUSAO-DE-CONTA.md`): se ela
// esvaziar depois, tenta gravar em nome de um usuário que já não
// existe.
//
// Só que `conta` é estado de módulo, posto pelo `setUser`. No fluxo da
// exclusão a sessão termina no passo 10, e qualquer coisa que zere a
// conta antes — token que não renova, logout de outra aba, uma
// reordenação futura dos passos — transforma esta função em NO-OP
// SILENCIOSO. A gaveta ficaria no aparelho para sempre, com as escritas
// de alguém que não existe mais.
//
// Nomear a conta tira essa dependência de ordem. Quem apaga sabe de quem
// é a conta que está apagando; não precisa perguntar ao estado de
// módulo no pior momento possível.
//
// Devolve se havia gaveta para limpar, para quem chama poder relatar em
// vez de adivinhar — o mesmo motivo do `filaGravar` devolver se
// persistiu.
//
// A chave antiga sem dono (`sync:fila`, de antes das gavetas por conta)
// NÃO precisa de tratamento aqui: o `adotarFilaAntiga` a absorve na
// primeira leitura da fila da conta ativa e a remove. Escrevi um ramo
// para ela e ele era código morto — removê-lo não derrubava teste
// nenhum, porque a adoção já tinha acontecido antes.
export function filaLimpar(dono) {
  const alvo = dono || conta;
  if (!alvo) return false;
  const havia = lerJson(chaveDe(alvo), null) != null;
  remover(chaveDe(alvo));
  return havia;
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
  // ---------- e agora há mais de uma gaveta ----------
  // Antes era `if (!contador)`: semeava uma vez e nunca mais. Com uma
  // fila por conta isso passou a poder repetir número — reabrir o app
  // com a conta B (gaveta vazia) semeia zero, e a primeira operação de B
  // nasce com o mesmo `n` que uma de A guardada ao lado.
  //
  // Hoje isso é inofensivo (as filas não se misturam, e `n` só é
  // comparado dentro de um envio), mas é o tipo de coincidência que
  // vira defeito quando alguém mexer no `noAr`. Tomar o máximo a cada
  // leitura custa nada e tira a coincidência do caminho.
  contador = Math.max(
    contador,
    f.reduce((m, o) => Math.max(m, o.n || 0), 0)
  );
  return ++contador;
};

// Enquanto um envio está no ar, as entradas dele ficam aqui. `filaAdd`
// consulta este conjunto para não FUNDIR nada numa operação que já saiu
// do aparelho: a fusão altera o objeto no lugar, e o que fosse escrito
// depois do envio ter lido a fila iria embora junto quando ela fosse
// regravada.
const noAr = new Set();
const chaveNoAr = (dono, numero) => JSON.stringify([dono, numero]);

// ---------- a chave de idempotência de `leitura` e `atividade` ----------
// `insert` de obra já é idempotente desde sempre: o id nasce aqui, viaja
// como `id` da linha, e um reenvio bate na chave primária — o 23505 é
// lido como "a tentativa anterior chegou". Ver `idRealDe` lá em cima.
//
// `leitura` e `atividade` não tinham nada disso: eram INSERTs de linha
// nova, com o id sorteado pelo BANCO. Duas abas enviando a mesma fila (o
// bloqueio era só de memória, dentro de uma aba) gravavam a leitura duas
// vezes — 3 capítulos viram 6 nas estatísticas e na meta da semana, e o
// feed do amigo ganha o evento repetido.
//
// A correção não precisa de tabela nem de constraint nova: `leituras` e
// `atividades` já têm PRIMARY KEY em `id` (leituras_pkey,
// atividades_pkey). Mandando um id gerado aqui, a própria chave primária
// vira a trava — e o caminho do 23505 já existe e já está testado.
const idDaLinha = (op) =>
  ["leitura", "atividade", "update"].includes(op.t) ? { opId: op.opId || idOperacao() } : {};

// Adiciona uma operação resolvendo conflitos:
// - update de obra ainda não criada → funde no próprio insert pendente
// - updates repetidos da mesma obra → viram um só (50 cliques no + = 1 envio)
// - delete → cancela insert/updates pendentes daquela obra
//
// Nenhum desses três vale para operação que está no ar: ali a resposta
// certa é enfileirar uma nova, que no pior caso vira um envio a mais —
// e envio a mais de `update` é idempotente, enquanto fusão perdida é
// alteração perdida.
export function filaAdd(op, dono = conta) {
  // ---------- recusa, e não exceção ----------
  // Sem conta não há gaveta onde pôr isto, e guardar "para resolver
  // depois" deixaria a operação sem dono — o defeito que este arquivo
  // passou a impedir.
  //
  // A primeira versão lançava, para ser alto em vez de silencioso. Era
  // errado, e a suíte mostrou por quê: `publicarNoFeed` enfileira de
  // dentro de um `.catch()`, com contrato escrito de "nunca trava nada e
  // nunca avisa de erro". Um `throw` ali não fica alto — vira rejeição
  // solta, que não avisa ninguém E ainda pode derrubar o que veio depois.
  //
  // Então devolve `false`, e quem precisa que a pessoa saiba é o
  // `enfileirar` do syncSlice, que tem tela para isso. O feed, que pediu
  // silêncio, continua em silêncio.
  if (!dono) return false;
  let f = filaLer(dono);
  op = { ...op, userId: dono, n: proximoNumero(f), rev: idOperacao(), ...idDaLinha(op) };
  const parado = (x) => (!x.userId || x.userId === dono) && !noAr.has(chaveNoAr(dono, x.n));

  if (op.t === "update") {
    const ins = f.find((x) => x.t === "insert" && x.tmp === op.id && parado(x));
    if (ins) {
      Object.assign(ins.obra, op.fields);
      ins.rev = op.rev;
      // Se o insert já chegou e perdeu a resposta, só estas edições
      // posteriores devem ser repetidas, sem repor o snapshot antigo.
      ins.fieldsDepois = { ...ins.fieldsDepois, ...op.fields };
      return filaGravar(f, dono);
    }

    // Uma recusa permanente é diagnóstico, não parte da edição seguinte.
    // Mantê-la separada evita reenviar campos inválidos ou prender toda a obra.
    const ja = f.find((x) => x.t === "update" && x.id === op.id && parado(x) && !emQuarentena(x));
    if (ja) {
      Object.assign(ja.fields, op.fields);
      ja.rev = op.rev;
      if (op.opId) ja.opId = op.opId;
      ja.prontoEm = op.prontoEm;
      ja.opcional = ja.opcional || op.opcional;
      return filaGravar(f, dono);
    }
  }

  // Histórico/feed guardam a identidade da escrita que os originou. Uma
  // edição posterior válida não confirma o evento de uma edição recusada.
  if (op.t === "leitura" || op.t === "atividade") {
    const anteriores = f.filter(
      (x) =>
        (!x.userId || x.userId === dono) && escrita(x) && alvoDaOperacao(x) === alvoDaOperacao(op)
    );
    const ativas = anteriores.filter((x) => x.t !== "update" || !emQuarentena(x));
    op.dependeDe = (ativas.length ? ativas : anteriores.slice(-1)).map((x) => x.n);
  }

  if (op.t === "leitura" && op.opId) {
    const mesma = f.find((x) => x.t === "leitura" && x.opId === op.opId && parado(x));
    if (mesma) {
      Object.assign(mesma, {
        delta: op.delta,
        quando: op.quando,
        prontoEm: op.prontoEm,
        dependeDe: op.dependeDe,
        rev: op.rev,
      });
      return filaGravar(f, dono);
    }
  }

  if (op.t === "delete") {
    const criacao = f.find((x) => x.t === "insert" && x.tmp === op.id && parado(x));
    const eraNova = !!criacao;
    const podeExistir = criacao && (criacao.tentado || criacao.tentativas > 0);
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
    if (eraNova && !podeExistir) return filaGravar(f, dono);
    if (podeExistir && idRealDe(op.id)) op.id = idRealDe(op.id);
  }

  // `leitura` NÃO se funde com outra igual, ao contrário do `update`.
  // Duas leituras da mesma obra são dois momentos diferentes — somar os
  // deltas juntaria a leitura de terça com a de quinta num carimbo só, e
  // é justamente o "quando" que esta operação existe para preservar.
  // Cliques rápidos no + já foram agrupados antes, pelo `agendarSalvarCap`.

  f.push(op);
  return filaGravar(f, dono);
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

// ---------- e o bloqueio precisa atravessar a ABA ----------
// O `emVoo` acima resolve dois envios da mesma aba. Entre abas ele não
// vale nada: são dois módulos, duas memórias, e as duas leem o mesmo
// localStorage. Duas abas abertas — o caso comum de quem usa no
// computador — enviavam a fila inteira em paralelo.
//
// `update` aguenta (é idempotente) e `insert` também (o id nasce na
// fila). Quem sofria era `leitura` e `atividade`; agora eles carregam
// chave de idempotência, então a duplicata esbarra na chave primária.
// Este bloqueio é a defesa de cima: evita a ida à rede em vez de
// remediar o resultado dela.
//
// Web Locks é a ferramenta certa e é do navegador — nada de eleger uma
// aba líder à mão. Onde ela não existe (Safari antigo, WebView), o
// caminho antigo continua valendo: a idempotência segura o resultado, e
// o pior caso volta a ser o de hoje.
const comTrava = (nome, tarefa) => {
  const locks = globalThis.navigator?.locks;
  if (!locks?.request) return tarefa();
  return locks.request(nome, tarefa);
};

const alvoDaOperacao = (o) => {
  const id = o.t === "insert" ? o.tmp : o.t === "atividade" ? o.obra_id : o.id;
  return id ? idRealDe(id) || id : null;
};
const escrita = (o) => ["insert", "update", "delete"].includes(o.t);
const mesmaRevisao = (a, b) => a.n === b.n && a.rev === b.rev && a.userId === b.userId;
const dependeAntes = (op, todas, confirmadas = new Set()) => {
  const alvo = alvoDaOperacao(op);
  return (
    alvo &&
    todas.some(
      (o) =>
        o.n < op.n &&
        escrita(o) &&
        alvoDaOperacao(o) === alvo &&
        !confirmadas.has(o.n) &&
        (Array.isArray(op.dependeDe)
          ? op.dependeDe.includes(o.n)
          : !(escrita(op) && o.t === "update" && emQuarentena(o)))
    )
  );
};
const ordenarEnvio = (tarefa, dono, ativa) => {
  const rodar = () => comTrava(`sync:fila:${dono}`, () => tarefa(ativa));
  const meu = emVoo ? emVoo.then(rodar, rodar) : rodar();
  emVoo = meu;
  const soltar = () => {
    if (emVoo === meu) emVoo = null;
  };
  meu.then(soltar, soltar);
  return meu;
};

export function filaEnviar(fns) {
  const dono = conta;
  const versao = versaoDaConta;
  const ativa = () => conta === dono && versaoDaConta === versao;
  return ordenarEnvio(() => enviarAgora(fns, dono, ativa), dono, ativa);
}

// A primeira tentativa online usa o MESMO journal e a mesma trava dos
// reenvios. O resultado pertence a esta operação; quantidade enviada não
// é confirmação. Uma resposta antiga só remove a revisão que ela enviou.
export function filaExecutar(opId, enviar, dono = conta, volatil) {
  const versao = versaoDaConta;
  const ativa = () => conta === dono && versaoDaConta === versao;
  return ordenarEnvio(
    async () => {
      if (!dono || !ativa()) return "pendente";
      const todas = filaLer(dono).filter((o) => !o.userId || o.userId === dono);
      const op =
        todas.find((o) => o.opId === opId) ||
        (volatil
          ? {
              ...volatil,
              opId,
              userId: dono,
              n: proximoNumero(todas),
              rev: idOperacao(),
            }
          : null);
      if (!op) return "substituido";
      if (
        emQuarentena(op) ||
        op.proximaTentativa > Date.now() ||
        op.prontoEm > Date.now() ||
        dependeAntes(op, todas)
      )
        return "pendente";
      noAr.add(chaveNoAr(dono, op.n));
      try {
        const { resultado, erro } = await enviar(op);
        if (resultado === "confirmado") confirmarOperacao(op, dono);
        else if (resultado === "nota-nao-salva") {
          const { notes, notes_publica, ...fields } = op.fields;
          confirmarOperacao({ ...op, fields }, dono);
        }
        const restante = filaLer(dono).flatMap((atual) => {
          if (!mesmaRevisao(atual, op)) return [atual];
          return resultado === "pendente"
            ? [erro ? marcarFalha(atual, erro, Date.now()) : atual]
            : [];
        });
        filaGravar(restante, dono);
        return resultado;
      } finally {
        noAr.delete(chaveNoAr(dono, op.n));
      }
    },
    dono,
    ativa
  );
}

export function filaRemoverOperacao(opId, dono = conta) {
  return filaGravar(
    filaLer(dono).filter((o) => o.opId !== opId || noAr.has(chaveNoAr(dono, o.n))),
    dono
  );
}

// ---------- a saída visível da quarentena ----------
// A operação recusada de vez ia para a quarentena sem aviso nenhum, e a
// mudança sumia na recarga seguinte (item 42 do PENDENTE). Estas três são
// a porta que faltava: contar, devolver ao ciclo de envio, ou descartar —
// e descartar só a pedido de quem fez a alteração, que é o que o
// cabeçalho da quarentena exige.
export const filaPresas = (dono = conta) =>
  filaLer(dono).filter((o) => emQuarentena(o) && (!o.userId || o.userId === dono)).length;

export function filaLiberarPresas(dono = conta) {
  return filaGravar(
    filaLer(dono).map((o) =>
      emQuarentena(o) && (!o.userId || o.userId === dono)
        ? { ...o, quarentena: false, tentativas: 0, proximaTentativa: null }
        : o
    ),
    dono
  );
}

export function filaDescartarPresas(dono = conta) {
  return filaGravar(
    filaLer(dono).filter((o) => !(emQuarentena(o) && (!o.userId || o.userId === dono))),
    dono
  );
}

export function filaProximoEnvio(dono = conta) {
  const minhas = filaLer(dono).filter((o) => !o.userId || o.userId === dono);
  const datas = minhas
    .filter((o) => !emQuarentena(o) && !dependeAntes(o, minhas))
    .map((o) => Math.max(o.proximaTentativa || 0, o.prontoEm || 0));
  return datas.length ? Math.min(...datas) : null;
}

const observadores = new Set();
const confirmarOperacao = (op, dono) => {
  for (const o of observadores) if (o.dono === dono) o.operacoes.push(op);
};

// A consulta pode ter capturado um snapshot antigo ANTES de uma escrita
// confirmar e sair da fila. Captura só ACKs durante esta consulta; a
// assinatura termina no finally, sem histórico ilimitado nem cache fixo.
export function observarConfirmacoes(dono) {
  const observador = { dono, operacoes: [] };
  observadores.add(observador);
  return {
    aplicar: (obras) => aplicarOperacoes(obras, observador.operacoes, true),
    encerrar: () => observadores.delete(observador),
  };
}

function aplicarOperacoes(obras, operacoes, confirmadas = false) {
  let locais = obras;
  for (const op of operacoes) {
    if (op.t === "update")
      locais = locais.map((o) => (o.id === op.id ? { ...o, ...op.fields } : o));
    else if (op.t === "insert") {
      const local = { ...op.obra, id: confirmadas ? idRealDe(op.tmp) || op.obra.id : op.tmp };
      locais = [local, ...locais.filter((o) => o.id !== op.tmp && o.id !== idRealDe(op.tmp))];
    } else if (op.t === "delete")
      locais = locais.filter((o) => o.id !== op.id && idRealDe(o.id) !== op.id);
  }
  return locais;
}

export function filaAplicar(obras, dono = conta, ignorarOp) {
  return aplicarOperacoes(
    obras,
    filaLer(dono).filter(
      (o) =>
        (!o.userId || o.userId === dono) && !emQuarentena(o) && (!ignorarOp || o.opId !== ignorarOp)
    )
  );
}

// Envia a fila na ordem, usando as funções de banco recebidas.
// O que falhar continua guardado para a próxima tentativa.
// Devolve { enviados, remapeados } — remapeados liga id temporário → id real.
async function enviarAgora({ criar, atualizar, remover, leitura, atividade }, dono, ativa) {
  if (!dono || !ativa()) return { enviados: 0, remapeados: {}, emQuarentena: 0 };
  let todas = filaLer(dono);
  // Uma exclusão pedida durante um insert em voo aguardou sua resposta.
  // Se ela falhou, o insert agora parado pode estar em backoff/quarentena:
  // não o recria só para excluir, nem deixa o delete preso no tmp para sempre.
  const canceladas = new Map();
  for (const o of todas) {
    if (o.t !== "delete" || (o.userId && o.userId !== dono)) continue;
    const ins = todas.find(
      (x) => x.t === "insert" && x.tmp === o.id && (!x.userId || x.userId === dono)
    );
    if (ins && (ins.tentado || ins.tentativas > 0) && idRealDe(ins.tmp)) {
      canceladas.set(ins.tmp, idRealDe(ins.tmp));
    }
  }
  if (canceladas.size) {
    todas = todas
      .filter(
        (o) =>
          (o.userId && o.userId !== dono) ||
          (!(o.t === "insert" && canceladas.has(o.tmp)) &&
            !(["update", "leitura"].includes(o.t) && canceladas.has(o.id)) &&
            !(o.t === "atividade" && canceladas.has(o.obra_id)))
      )
      .map((o) =>
        o.t === "delete" && (!o.userId || o.userId === dono) && canceladas.has(o.id)
          ? { ...o, id: canceladas.get(o.id) }
          : o
      );
    if (!filaGravar(todas, dono)) return { enviados: 0, remapeados: {}, emQuarentena: 0 };
  }

  // ---------- a segunda tranca, e o motivo de ela existir ----------
  // A gaveta é por conta, então isto deveria estar sempre vazio. Deveria
  // não basta: se um dia uma chave for lida com o id errado, é este
  // filtro que impede a operação de subir assinada por quem não a fez.
  //
  // Ela não é enviada NEM apagada — fica na gaveta, esperando a conta
  // dona voltar. Descartar seria perder alteração de gente; enviar seria
  // o defeito original.
  const minhas = todas.filter((o) => !o.userId || o.userId === dono);
  const deOutraConta = todas.length - minhas.length;

  // ---------- o que não sai nesta rodada ----------
  // Quarentena não sai nunca sozinha. E o que falhou há pouco espera o
  // backoff: sem isso, uma operação que apanha a cada `online` faria o
  // app tentar de novo a cada piscada de rede, sempre com o mesmo
  // resultado.
  const agora = Date.now();
  const f = minhas.filter(
    (o) =>
      !emQuarentena(o) &&
      (!o.proximaTentativa || o.proximaTentativa <= agora) &&
      (!o.prontoEm || o.prontoEm <= agora)
  );
  const presas = minhas.filter(emQuarentena).length;
  if (!f.length) {
    return { enviados: 0, remapeados: {}, emQuarentena: deOutraConta, presas };
  }
  f.forEach((o) => noAr.add(chaveNoAr(dono, o.n)));
  try {
    const r = await despachar(
      f,
      { criar, atualizar, remover, leitura, atividade },
      dono,
      ativa,
      minhas
    );
    return { ...r, emQuarentena: deOutraConta, presas: presas + r.novasPresas };
  } finally {
    f.forEach((o) => noAr.delete(chaveNoAr(dono, o.n)));
  }
}

async function despachar(f, { criar, atualizar, remover, leitura, atividade }, dono, ativa, todas) {
  const confirmadas = new Set();
  const remapeados = {};
  const restantes = [];
  let enviados = 0;

  for (const op of f) {
    // A requisição que já saiu pode terminar; as seguintes esperam o dono voltar.
    if (!ativa()) {
      restantes.push(op);
      continue;
    }
    const alvo = remapeados[op.id] || op.id;
    if (dependeAntes(op, todas, confirmadas)) {
      restantes.push(op);
      continue;
    }
    try {
      if (op.t === "insert") {
        const id = idRealDe(op.tmp);
        // Persistir ANTES da rede: após recarga, excluir não pode assumir
        // que uma criação cuja resposta se perdeu nunca chegou.
        op.tentado = true;
        if (
          !filaGravar(
            filaLer(dono).map((o) => (o.n === op.n ? { ...o, tentado: true } : o)),
            dono
          )
        ) {
          throw new Error("Não foi possível guardar a tentativa de criação.");
        }
        try {
          const nova = await criar(id ? { ...op.obra, id } : op.obra);
          remapeados[op.tmp] = nova.id;
        } catch (e) {
          // chave duplicada = a tentativa anterior CHEGOU e só a
          // resposta se perdeu. Reenviar de novo criaria a cópia que
          // este id existe para impedir.
          if (!id || !ehDuplicata(e)) throw e;
          // A anotação é uma escrita separada; edições fundidas após o
          // insert também precisam chegar. Não reenvia o snapshot todo:
          // outro aparelho pode ter atualizado campos não editados aqui.
          const campos = {
            ...("notes" in op.obra
              ? { notes: op.obra.notes, notes_publica: op.obra.notes_publica }
              : {}),
            ...op.fieldsDepois,
          };
          if (Object.keys(campos).length) {
            if (!ativa()) {
              restantes.push(op);
              continue;
            }
            await atualizar(id, campos);
          }
          remapeados[op.tmp] = id;
        }
        confirmadas.add(op.n);
        confirmarOperacao(
          {
            ...op,
            ...(op.t === "insert"
              ? { obra: { ...op.obra, id: remapeados[op.tmp] } }
              : { id: alvo }),
          },
          dono
        );
        enviados++;
      } else if (op.t === "update") {
        if (ehTemporario(alvo)) {
          restantes.push(op);
          continue;
        }
        await atualizar(alvo, op.fields);
        confirmadas.add(op.n);
        confirmarOperacao(
          {
            ...op,
            ...(op.t === "insert"
              ? { obra: { ...op.obra, id: remapeados[op.tmp] } }
              : { id: alvo }),
          },
          dono
        );
        enviados++;
      } else if (op.t === "delete") {
        if (ehTemporario(alvo)) {
          enviados++;
          continue;
        }
        await remover(alvo);
        confirmadas.add(op.n);
        confirmarOperacao(
          {
            ...op,
            ...(op.t === "insert"
              ? { obra: { ...op.obra, id: remapeados[op.tmp] } }
              : { id: alvo }),
          },
          dono
        );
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
        // O `opId` vira o `id` da linha. Reenvio bate na chave primária,
        // e o 23505 quer dizer "a tentativa anterior chegou" — mesma
        // leitura que o `insert` de obra já faz.
        try {
          await leitura(alvo, op.delta, op.quando, op.opId);
        } catch (e) {
          if (!op.opId || !ehDuplicata(e)) throw e;
        }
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
        // Mesma trava do `leitura`: o `opId` vira o `id` da linha, e o
        // reenvio esbarra na chave primária em vez de virar um segundo
        // "terminou" no feed de quem te segue.
        try {
          await atividade({
            id: op.opId,
            tipo: op.tipo,
            obra_id: alvoObra,
            colecao: op.colecao || null,
            dados: op.dados,
            quando: op.quando,
          });
        } catch (e) {
          if (!op.opId || !ehDuplicata(e)) throw e;
        }
        enviados++;
      }
    } catch (e) {
      // ---------- a operação volta CONTANDO ----------
      // Antes ela voltava crua, e uma falha permanente reaparecia a cada
      // abertura do app, para sempre, sem ninguém saber. Agora ela volta
      // sabendo quantas vezes tentou, o que aconteceu, quando, quando
      // pode tentar de novo — e, se não fizer mais sentido tentar, com
      // `quarentena` em vez de sumir.
      restantes.push(marcarFalha(op, e, Date.now()));
    }
  }

  // ---------- regravar o que sobrou não pode apagar o que chegou ----------
  // A fila é relida AGORA, e não se reaproveita a cópia lida no começo:
  // entre uma coisa e outra a pessoa continuou usando o app. Sai só o
  // que ESTE envio despachou, identificado pelo número da operação; o
  // que falhou e o que entrou no meio ficam.
  // ---------- por NÚMERO, e não por referência ----------
  // `restantes` deixou de guardar o mesmo objeto: `marcarFalha` devolve
  // uma cópia com as contagens. Comparar por referência (o que este
  // trecho fazia) passaria a dizer que TODA operação foi despachada — e
  // a fila seria limpa inclusive do que falhou.
  const falharam = new Set(restantes.map((o) => o.n));
  const despachadas = new Set(f.filter((o) => !falharam.has(o.n)).map((o) => o.n));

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

  // As cópias marcadas por `marcarFalha` substituem as originais; o que
  // entrou na fila durante o voo passa intacto.
  const marcadas = new Map(restantes.map((o) => [o.n, o]));
  filaGravar(
    filaLer(dono)
      .filter((o) => !despachadas.has(o.n) || !f.some((x) => mesmaRevisao(o, x)))
      .map((o) => {
        const antiga = f.find((x) => mesmaRevisao(o, x));
        return antiga ? marcadas.get(o.n) || o : o;
      })
      .map(comIdReal),
    dono
  );
  return { enviados, remapeados, novasPresas: restantes.filter(emQuarentena).length };
}
