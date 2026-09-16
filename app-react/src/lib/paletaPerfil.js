// ---------- A cor de destaque do perfil ----------
// Cada pessoa escolhe UMA cor, e ela pinta o perfil e a estante dela
// para quem visita — o anel do avatar, o selo do título, os detalhes da
// vitrine. É a ideia do AniList: a estante continua sendo o app de
// sempre, mas com a assinatura de quem a montou.
//
// ---------- por que uma lista fechada, e não um seletor de cor ----------
// Um seletor livre entrega, no primeiro dia, cinza sobre cinza e amarelo
// sobre branco — e o contraste deixa de ser algo que o app garante para
// virar algo que cada pessoa acerta por sorte. Com doze opções medidas,
// qualquer escolha passa nos dois temas, e o `paleta-contraste.test.js`
// é quem cobra isso de toda cor nova que entrar aqui.
//
// ---------- o que vai para o banco é o `id` ----------
// Nunca o hex. Assim trocar um tom (ou a paleta inteira) é editar este
// arquivo, e não migrar dado de todo mundo. O CHECK de
// `supabase/aparencia-perfil.sql` aceita exatamente estes ids, e o
// `paleta-e-sql.test.js` compara as duas listas.
//
// ---------- e por que DOIS valores por cor ----------
// O dono escolhe QUAL cor; o tema de quem está olhando decide QUAL
// VARIAÇÃO dela aparece. Quem usa o tema escuro vê a variação escura da
// cor que o dono escolheu — a escolha é de um, o tema é do outro, e as
// duas coisas não se atropelam.
//
// Os valores não foram escolhidos no olho. Cada um é o tom mais saturado
// daquele matiz (com a saturação limitada a 72%, que é a faixa dos
// acentos do app) cuja razão de contraste com o fundo MAIS EXIGENTE do
// tema — `--surface`, que é #fff no claro e #241F19 no escuro — cai
// entre 4.6 e 7. Contra `--paper` sobra ainda mais folga. O mínimo de
// 4.5 vale para texto; o de 3, para elemento gráfico, passa com margem.

/**
 * @typedef {object} CorDePerfil
 * @property {string} id  o que vai para o banco — estável, sem acento
 * @property {string} nome  o que a pessoa lê na tela
 * @property {string} claro  o valor no tema claro
 * @property {string} escuro  o valor no tema escuro
 */

/** @type {CorDePerfil[]} */
export const PALETA_PERFIL = [
  { id: "carmim", nome: "Carmim", claro: "#AB2A1C", escuro: "#E25E50" },
  { id: "terracota", nome: "Terracota", claro: "#8C4617", escuro: "#D76B23" },
  { id: "ambar", nome: "Âmbar", claro: "#725913", escuro: "#AB851C" },
  { id: "oliva", nome: "Oliva", claro: "#466510", escuro: "#6A9A19" },
  { id: "floresta", nome: "Floresta", claro: "#116937", escuro: "#1A9E53" },
  { id: "jade", nome: "Jade", claro: "#10655A", escuro: "#199A88" },
  { id: "oceano", nome: "Oceano", claro: "#156384", escuro: "#2094C5" },
  { id: "anil", nome: "Anil", claro: "#214ECA", escuro: "#6184E5" },
  { id: "violeta", nome: "Violeta", claro: "#7028DC", escuro: "#A273E8" },
  { id: "ameixa", nome: "Ameixa", claro: "#991AA2", escuro: "#D84BE2" },
  { id: "orquidea", nome: "Orquídea", claro: "#A71B74", escuro: "#E250AD" },
  { id: "vinho", nome: "Vinho", claro: "#AF1D44", escuro: "#E4587E" },
];

/** Os ids, na ordem da paleta. É o que o CHECK do banco aceita. */
export const IDS_DA_PALETA = PALETA_PERFIL.map((c) => c.id);

/**
 * A cor de um id, ou `null`. Id desconhecido — de um banco à frente do
 * app, ou de alguém escrevendo direto na API — cai em `null`, e quem
 * chama trata isso como "sem cor escolhida", que é o padrão de hoje.
 *
 * @param {string|null|undefined} id
 * @returns {CorDePerfil|null}
 */
export const corDoPerfil = (id) => PALETA_PERFIL.find((c) => c.id === id) || null;

// ---------- as duas variações sobem juntas, e o CSS escolhe ----------
// A alternativa era o JavaScript ler o tema e mandar UM valor. Só que o
// tema muda no `<html>` (`aplicarTema`) sem avisar componente nenhum:
// quem tivesse um perfil alheio aberto continuaria com a variação
// antiga até redesenhar por outro motivo.
//
// Mandando as duas, a regra de `.tem-acento` no index.css troca de uma
// para a outra pelo mesmo seletor que todo o resto do tema usa — sem
// assinatura, sem efeito e sem chance de ficar para trás.

// ---------- por que o trio rgb também sobe ----------
// Cinco regras precisam do acento com opacidade — a chama da sequência
// e os quatro degraus do mapa de calor — e `rgba()` não aceita `#RRGGBB`
// dentro de si. É o mesmo motivo pelo qual o tema carrega `--red-rgb`
// ao lado de `--red`; sem o par, quem precisa de transparência escreve o
// número na mão e ele deixa de seguir a cor escolhida.
/**
 * `"#AB2A1C"` vira `"171, 42, 28"`. Sem validação: as entradas vêm da
 * PALETA_PERFIL logo acima, que é uma constante deste arquivo.
 *
 * @param {string} hex
 * @returns {string}
 */
const paraRgb = (hex) =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)).join(", ");

/**
 * @param {string|null|undefined} id
 * @returns {Record<string, string>|undefined} o `style` do contêiner
 */
export function estiloDeAcento(id) {
  const cor = corDoPerfil(id);
  if (!cor) return undefined;
  return {
    "--acento-claro": cor.claro,
    "--acento-escuro": cor.escuro,
    "--acento-rgb-claro": paraRgb(cor.claro),
    "--acento-rgb-escuro": paraRgb(cor.escuro),
  };
}
