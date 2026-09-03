// ---------- o localStorage pode simplesmente não estar lá ----------
// No Chrome, com "bloquear todos os cookies e dados de sites", quem
// lança não é o `setItem`: é o ACESSO à propriedade `window.localStorage`,
// com um `SecurityError`. O mesmo acontece em WebView com armazenamento
// desligado e em alguns modos de navegação privada.
//
// Isso não era um risco teórico. O `criarUiSlice` lia seis chaves no
// corpo do objeto, e esse corpo roda quando o store é CRIADO, durante o
// import. Medido: com o acesso negado, `criarUiSlice` lançava
// `SecurityError` e o store não nascia — ou seja, tela branca, e nem o
// ErrorBoundary pegava, porque a falha acontece antes de existir árvore
// de componentes para ele proteger.
//
// ---------- por que memória e não só engolir o erro ----------
// Devolver `null` em tudo faria o app "funcionar" perdendo a aba, a
// ordenação, o tema e o modo de visualização A CADA TOQUE — a gravação
// falha, a leitura seguinte não acha nada, e a tela volta ao padrão
// sozinha. Com o Map, a sessão inteira se comporta normalmente; o que
// se perde é só a memória entre uma visita e outra, que é exatamente o
// que a pessoa pediu ao bloquear o armazenamento.
//
// ---------- e o JSON estragado ----------
// `lerJson` existe porque três lugares faziam
// `JSON.parse(localStorage.getItem(...) || "[]")`, e um valor truncado
// (a aba fechou no meio de uma gravação, a cota estourou) derruba o
// `JSON.parse`. Com o padrão de volta, o pior caso vira "esqueci", e
// não "quebrei".

const memoria = new Map();

// Descoberto uma vez e guardado: cada acesso negado custa uma exceção, e
// isto é chamado em caminho de digitação (busca, filtro, aba).
let real = null;

function deposito() {
  if (real !== null) return real;
  try {
    const ls = globalThis.localStorage;
    // não basta existir: o Safari em navegação privada antiga entregava
    // o objeto e recusava a gravação
    const sonda = "__estante_sonda__";
    ls.setItem(sonda, "1");
    ls.removeItem(sonda);
    real = ls;
  } catch {
    real = false;
  }
  return real;
}

const daMemoria = (chave) => (memoria.has(chave) ? memoria.get(chave) : null);

// ---------- as chaves cujo depósito recusou ----------
// O espelho guarda TUDO, e é isso que mantém a sessão coerente quando o
// depósito é revogado no meio dela. Mas para o caminho normal — depósito
// de pé, `getItem` devolvendo `null` — cair no espelho seria demais: o
// Map passaria a responder por chave que alguém apagou por fora, e um
// `localStorage.clear()` deixaria de significar alguma coisa.
//
// Então a leitura só consulta o espelho quando SABE que aquela chave não
// coube. É um conjunto pequeno: em uso normal ele fica vazio.
const naoCoube = new Set();

export function ler(chave) {
  const ls = deposito();
  if (!ls) return daMemoria(chave);
  try {
    const guardado = ls.getItem(chave);
    // ---------- o espelho também vale com o depósito de pé ----------
    // `escrever` sempre grava no Map antes de tentar o localStorage, e o
    // cabeçalho deste arquivo promete que "a sessão inteira se comporta
    // normalmente" quando a gravação falha. Isso só era verdade para o
    // depósito BLOQUEADO (o `if (!ls)` acima). Com a cota estourada — o
    // caso comum — o depósito existe, o `setItem` falha, e este `getItem`
    // devolvia `null`: o valor estava no Map e ninguém o lia.
    //
    // O efeito era pior do que "perde ao fechar a aba": a operação
    // enfileirada sumia na leitura SEGUINTE, ainda na mesma sessão.
    // Encontrado pelo teste da fila que cobrava justamente a promessa
    // acima.
    //
    // Só quando o depósito não tem nada: o que está gravado de verdade
    // continua mandando, e o Map nunca sobrepõe um valor real.
    if (guardado != null) return guardado;
    return naoCoube.has(chave) ? daMemoria(chave) : null;
  } catch {
    // O depósito foi descoberto uma vez e guardado, mas pode ser revogado
    // no meio da sessão: basta a pessoa trocar a permissão de cookies com
    // a aba aberta. Cair para a memória mantém a sessão coerente em vez
    // de fazer a tela voltar ao padrão no meio do uso.
    return daMemoria(chave);
  }
}

// Devolve se a gravação PERSISTIU. Quase ninguém precisa saber — mas o
// `gravarCache` precisa: quando falta espaço ele limpa o cache antigo,
// e engolir o erro aqui teria apagado esse comportamento em silêncio.
export function escrever(chave, valor) {
  const ls = deposito();
  const texto = String(valor);
  memoria.set(chave, texto); // espelho: se a gravação falhar, a sessão segue
  if (!ls) return false;
  try {
    ls.setItem(chave, texto);
    naoCoube.delete(chave);
    return true;
  } catch {
    // cota estourada é o caso comum aqui, e não há o que fazer além de
    // seguir com o valor em memória — que agora a leitura enxerga, porque
    // esta chave entra no conjunto acima
    naoCoube.add(chave);
    return false;
  }
}

export function remover(chave) {
  memoria.delete(chave);
  naoCoube.delete(chave);
  const ls = deposito();
  if (!ls) return;
  try {
    ls.removeItem(chave);
  } catch {
    /* nada a fazer */
  }
}

// Só para quem precisa varrer por prefixo (a limpeza do cache de busca).
export function chaves() {
  const ls = deposito();
  if (!ls) return [...memoria.keys()];
  try {
    return Object.keys(ls);
  } catch {
    return [];
  }
}

export function lerJson(chave, padrao) {
  const texto = ler(chave);
  if (texto == null) return padrao;
  try {
    const v = JSON.parse(texto);
    return v == null ? padrao : v;
  } catch {
    return padrao;
  }
}

export function escreverJson(chave, valor) {
  return escrever(chave, JSON.stringify(valor));
}

// só para os testes conseguirem redescobrir o depósito
export function _reiniciar() {
  real = null;
  memoria.clear();
  naoCoube.clear();
}
