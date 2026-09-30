// ---------- Apagar a conta: as regras da tela ----------
// Função pura, testável sem tela e sem banco — o mesmo desenho do
// `lib/filtros.js` e do `lib/backup.js`. O plano inteiro está em
// `supabase/EXCLUSAO-DE-CONTA.md`.

// O que a pessoa vê antes de confirmar, na ordem em que ela pensa: o que
// ela escreveu primeiro, o que é dela, e por último o que envolve outras
// pessoas.
//
// As chaves são as do `lib/exportacao.js`. Contar a partir da MESMA
// consulta que a exportação já faz não é economia de código: é a
// garantia de que o relatório não promete apagar uma coisa e a
// exportação leva outra.
const LINHAS = [
  { chave: "obras", um: "obra", varios: "obras" },
  { chave: "anotacoes", um: "anotação", varios: "anotações" },
  { chave: "sessoes_de_leitura", um: "marcação de capítulo", varios: "marcações de capítulo" },
  { chave: "colecoes", um: "coleção", varios: "coleções" },
  { chave: "amizades", um: "amizade", varios: "amizades" },
  { chave: "seguidores", um: "seguidor", varios: "seguidores" },
  { chave: "mensagens", um: "mensagem", varios: "mensagens" },
  { chave: "grupos_mensagens", um: "mensagem em grupo", varios: "mensagens em grupo" },
  { chave: "publicacoes", um: "publicação", varios: "publicações" },
  { chave: "comentarios", um: "comentário", varios: "comentários" },
];

/**
 * O relatório do passo 2: contado, não estimado.
 *
 * O que está em zero não aparece. Uma lista com "0 coleções" no meio
 * gasta a atenção de quem está tomando uma decisão irreversível com uma
 * linha que não diz nada — e faz a lista parecer maior do que é.
 *
 * @param {Record<string, unknown[]>} dados o que o `reunirTodosOsDados` devolveu
 * @returns {{ rotulo: string, n: number }[]}
 */
export function contarParaApagar(dados) {
  const d = dados || {};
  return LINHAS.map(({ chave, um, varios }) => {
    const n = Array.isArray(d[chave]) ? d[chave].length : 0;
    return { rotulo: n === 1 ? um : varios, n };
  }).filter((l) => l.n > 0);
}

// ---------- digitar o @nick, e não "tem certeza?" ----------
// Um segundo clique é reflexo; escrever o próprio nome é uma frase que a
// pessoa lê. Está na seção 2, passo 5, do plano.
//
// O `@` é opcional e os espaços das pontas não contam: quem digita
// "@fulano" e quem digita "fulano " quiseram a mesma coisa, e recusar
// por causa disso é castigar acerto. O MEIO da palavra não é tolerado —
// aí já é outro nome.
//
// Maiúsculas contam? Não: o nick é único sem diferenciar caixa (ver o
// `limparNick`), então exigir a caixa exata seria inventar uma regra que
// o resto do app não tem.
export function nickConfere(digitado, nick) {
  const limpo = (s) =>
    String(s || "")
      .trim()
      .replace(/^@/, "")
      .toLowerCase();
  const alvo = limpo(nick);
  if (!alvo) return false;
  return limpo(digitado) === alvo;
}

// ---------- os passos, e por que a ordem é essa ----------
// Espelha a seção 2 do documento. Existe aqui para a tela não inventar
// uma ordem própria e para o teste poder cobrar a que foi decidida.
export const PASSOS = ["relatorio", "backup", "senha", "nick", "apagando"];

/** O passo seguinte, ou `null` quando não há mais. */
export function proximoPasso(atual) {
  const i = PASSOS.indexOf(atual);
  return i < 0 || i === PASSOS.length - 1 ? null : PASSOS[i + 1];
}

// ---------- repetir resolve, ou não? ----------
// A tela dizia sempre "entre de novo e repita — cada tentativa encontra
// menos coisa". Para `storage` e `capas_anuladas` isso é verdade: são
// passos idempotentes que falham por rede ou por um arquivo travado, e a
// segunda passagem encontra menos coisa mesmo.
//
// Para `denuncias_anonimizadas` era FALSO, e o conselho virava um laço:
// o passo escreve `null` em `denuncias.denunciante_id`, e a coluna era
// `not null`. Toda tentativa falhava exatamente igual — e, como ele é
// ESSENCIAL (ver `plano.ts`), o Auth nunca era apagado. Quem tentasse de
// novo digitava a senha e o @nick outra vez, esperava, e lia a mesma
// frase.
//
// ---------- 15/09/2026: o conjunto está VAZIO, e isso é o certo ----------
// O `denuncias-denunciante-anulavel.sql` foi rodado em produção, e as
// duas colunas aceitam nulo (medido no painel). O passo escreve apenas
// nulo, roda no servidor com a chave de administrador — RLS não o
// alcança — e é idempotente: a segunda passagem não encontra linha para
// atualizar, o que é sucesso.
// Se ele falhar agora, é rede ou tempo esgotado, e repetir adianta.
//
// Manter a frase antiga seria pior que nunca tê-la escrito: ela mandaria
// procurar o suporte justamente quando tentar de novo resolve.
//
// O CONJUNTO fica, vazio. Ele é o lugar onde uma falha permanente futura
// se registra, e apagá-lo faria a próxima ter de redescobrir a regra.
//
// Exportado para o teste poder provar que o mecanismo está VIVO: com o
// conjunto vazio, nenhuma entrada exercita o ramo do suporte, e um teste
// que só afirmasse "hoje manda repetir" passaria igual se o `some` tivesse
// sido apagado por engano.
export const SO_O_SERVIDOR_CONSERTA = new Set([]);

export const repetirResolve = (faltou) =>
  Array.isArray(faltou) && faltou.length > 0 && !faltou.some((p) => SO_O_SERVIDOR_CONSERTA.has(p));

// ---------- "repita" sem saída é outro laço ----------
// Com o conjunto vazio, todo passo que falha manda repetir. Isso é
// verdade para os que existem hoje — e é uma armadilha se um dia algum
// deles falhar por um motivo que ninguém previu: a pessoa repetiria para
// sempre sem outro caminho.
//
// Por isso a frase de "repita" também aponta o suporte, como segunda
// tentativa e não como primeira. As duas informações cabem numa frase, e
// a ordem diz qual tentar primeiro.
export function mensagemDoQueFaltou(faltou) {
  const lista = Array.isArray(faltou) ? faltou : [];
  const inicio = `A conta NÃO foi apagada por inteiro. Ficou pendente: ${lista.join(", ")}.`;
  // "a sua conta continua inteira" vale nos DOIS ramos: quem lê "repita"
  // precisa da mesma garantia de que nada foi destruído pela metade.
  if (repetirResolve(lista))
    return `${inicio} A sua conta continua inteira. Entre de novo e repita — cada tentativa encontra menos coisa. Se continuar falhando, escreva para o suporte.`;
  // Sem "tente de novo": repetir não muda nada, e mandar repetir é o que
  // transforma uma falha numa armadilha.
  return `${inicio} Isto é um problema do nosso lado, e repetir não vai resolver. Escreva para o suporte pedindo a exclusão — a sua conta continua inteira até lá.`;
}
