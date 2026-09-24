// ---------- A cor de destaque do perfil ----------
// Cada pessoa escolhe UMA cor, e ela pinta o perfil e a estante dela
// para quem visita — o anel do avatar, o selo do título, os detalhes da
// vitrine. É a ideia do AniList: a estante continua sendo o app de
// sempre, mas com a assinatura de quem a montou.
//
// ---------- por que uma lista fechada, e não um seletor de cor ----------
// Um seletor livre entrega, no primeiro dia, cinza sobre cinza e amarelo
// sobre branco — e o contraste deixa de ser algo que o app garante para
// virar algo que cada pessoa acerta por sorte. Com catorze opções medidas,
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
 * @property {{ cor: string, contorno: string }} [moldura]  só nas neutras:
 *   a cor pura da moldura nos dois temas, e o fio que a destaca do fundo
 * @property {true} [neutra]  Preto e Branco: a estante fica sem cor
 *   nenhuma, as abas e as obras também (ver `classeDeAcento`)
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
  // ---------- o preto e o branco ----------
  // As duas neutras seguem a mesma regra das outras — o dono escolhe
  // QUAL, o tema de quem olha escolhe a VARIAÇÃO —, e é aqui que a regra
  // mais aparece: preto de verdade some no tema escuro, e branco de
  // verdade some no claro. Então cada uma é pura no tema em que se lê e
  // vira cinza no outro:
  //
  //   Preto   a tinta do tema claro (#181410)   grafite no escuro
  //   Branco  cinza-escuro no claro             a tinta do tema escuro (#F1EADC)
  //
  // Nos dois temas o Preto é o mais escuro das duas e o Branco o mais
  // claro, e as duas passam no contraste de texto e de fundo como
  // qualquer cor da paleta (`paleta-do-perfil.test.js`).
  //
  // ---------- e os dois cinzas estão no LIMITE ----------
  // O dono pediu o grafite mais escuro e o cinza do Branco mais claro.
  // Os dois foram até o piso da paleta (4,6, ver o cabeçalho) contra o
  // fundo mais exigente de cada tema: 4,66 no `--surface` escuro e 4,63
  // no `--paper` claro. Um passo além (#8E867C, #787066) já cai para 4,55
  // — ainda acima do 4,5 do WCAG, mas sem a folga que toda cor daqui
  // tem, e a diferença na tela seria de um tom. É a cor virando texto
  // (o selo do título, os links) que segura esse limite.
  //
  // ---------- na MOLDURA, elas são puras ----------
  // O cinza é o preço de a cor virar texto e botão. A moldura não é
  // nem um nem outro: é um desenho em volta da foto, e lá o grafite do
  // tema escuro só parecia um preto desbotado — foi o que o dono viu.
  // Então a moldura usa a cor pura nos dois temas (`moldura.cor`), com um
  // fio fino da cor oposta (`moldura.contorno`) que só aparece onde faz
  // falta: o fio claro do Preto some no fundo claro e desenha a borda no
  // escuro; o do Branco, o contrário.
  {
    id: "preto",
    nome: "Preto",
    claro: "#181410",
    escuro: "#8F887D",
    neutra: true,
    moldura: { cor: "#0B0907", contorno: "#F1EADC" },
  },
  {
    id: "branco",
    nome: "Branco",
    claro: "#776F65",
    escuro: "#F1EADC",
    neutra: true,
    moldura: { cor: "#FFFFFF", contorno: "#181410" },
  },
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
const paraRgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)).join(", ");

// ---------- a cor da moldura, e por que `initial` nas outras ----------
// As molduras pintam com `var(--acento-moldura, var(--acento))`: a cor
// pura quando a cor tem uma (Preto e Branco), o acento de sempre quando
// não tem. Só que variável CSS é herdada, e o contêiner da página inteira
// também recebe este estilo (a cor de quem é dono dela): sem apagar a
// variável, o avatar de um amigo de Carmim, dentro da página de quem
// escolheu Preto, herdaria a moldura preta. `initial` apaga — e aí o
// `var()` cai no acento do próprio avatar.
/**
 * @param {string|null|undefined} id
 * @returns {Record<string, string>|undefined} o `style` do contêiner
 */
export function estiloDeAcento(id) {
  const cor = corDoPerfil(id);
  if (!cor) return undefined;
  const m = cor.moldura;
  return {
    "--acento-claro": cor.claro,
    "--acento-escuro": cor.escuro,
    "--acento-rgb-claro": paraRgb(cor.claro),
    "--acento-rgb-escuro": paraRgb(cor.escuro),
    "--acento-moldura": m ? m.cor : "initial",
    // o fio que destaca a moldura pura do fundo (ver `.moldura-arte`)
    "--moldura-halo": m
      ? `drop-shadow(0 0 0.6px ${m.contorno}) drop-shadow(0 0 1.4px ${m.contorno}99)`
      : "initial",
  };
}

// ---------- a estante em preto e branco ----------
// Pedido do dono: com a cor Preto ou Branco, a estante inteira fica sem
// cor — as abas de status e as obras também, e não só o que o acento já
// pintava. As cores de status (vermelho do "Lendo", verde do
// "Finalizado"...) não são o acento: são regras fixas no CSS, e trocá-las
// só nas neutras pede uma classe no contêiner, que é esta.
/**
 * A classe do contêiner que recebe o `estiloDeAcento`: `tem-acento`
 * quando há cor escolhida, e `acento-neutro` junto quando ela é o Preto
 * ou o Branco (ver `.acento-neutro` no index.css). Vazia sem cor.
 *
 * @param {string|null|undefined} id
 * @returns {string}
 */
export function classeDeAcento(id) {
  const cor = corDoPerfil(id);
  if (!cor) return "";
  return cor.neutra ? "tem-acento acento-neutro" : "tem-acento";
}
