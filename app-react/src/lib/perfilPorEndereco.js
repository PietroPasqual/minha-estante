// @ts-check
// ---------- estanty.com.br/pietro ----------
// O endereço de um perfil é o @nick depois da barra. É o formato que todo
// mundo já conhece de outras redes, e cabe numa bio, num cartão, num
// comentário — ao contrário de "abra o app, vá em Social, procure o @".
//
// ---------- por que o caminho, e não `?perfil=` ----------
// O resto do app guarda a tela na query (`?secao=perfil`, ver
// lib/rota.js), e esse endereço continua sendo o de DENTRO do app. Este
// aqui é uma PORTA: ele é lido uma vez, abre o perfil e sai do endereço
// (ver hooks/usePerfilPorEndereco.js). Por isso não precisou mexer na
// gramática da rota, nem no Voltar.
//
// A hospedagem entrega o app para qualquer caminho que não seja arquivo,
// e o service worker cai na raiz quando está sem rede. Quem faz isso no
// ar é a `rotaDoApp` do `functions/_middleware.js`, e não o curinga do
// `public/_redirects`, que a Cloudflare ignora: confiar nele fez
// estanty.com.br/pietro abrir "Não encontrado" no primeiro dia.

// A mesma régua do cadastro (lib/perfilCadastro.js): o banco não guarda
// nick fora dela, então o que não casa aqui não é nick, é outra coisa.
const NICK = /^[a-z0-9_]{3,20}$/;

// ---------- os endereços que nunca são perfil ----------
// Um arquivo ou uma Function com o mesmo nome VENCE o curinga da SPA: o
// perfil de quem tivesse esse @nick ficaria inalcançável pelo link. E um
// endereço com cara de página do site ("/suporte", "/oficial") mostrando
// o perfil de uma pessoa qualquer é convite a se passar pelo Estanty.
//
// Por isso a lista tem os caminhos que existem (`previa` é a Function de
// `functions/previa.js`; `assets` é a pasta do build; `404` é a página
// que o Pages serve em `/404`) e os que o site pode querer um dia. Quem
// já tem um destes @nicks não perde nada — só não ganha o link curto. O
// cadastro e a troca de @nick passam a recusá-los.
//
// "onde-parei" e outros com hífen nem precisam estar aqui: o @nick não
// aceita hífen, então nenhum caminho com hífen chega a ser lido como
// perfil.
export const RESERVADOS = new Set([
  // o que existe hoje no site
  "404",
  "assets",
  "previa",
  "index",
  "sitemap",
  "robots",
  "manifest",
  "favicon",
  "icone",
  // as seções e camadas do app, se um dia virarem caminho
  "lib",
  "feed",
  "social",
  "alta",
  "perfil",
  "perfis",
  "estante",
  "lista",
  "listas",
  "share",
  "config",
  "configuracoes",
  "amigos",
  "trilha",
  "ranking",
  "busca",
  "buscar",
  "explorar",
  "novidades",
  "retrospectiva",
  // páginas que um site costuma ter
  "ajuda",
  "sobre",
  "contato",
  "privacidade",
  "termos",
  "seguranca",
  "blog",
  "api",
  "app",
  "apps",
  "download",
  "baixar",
  "extensao",
  "calendario",
  "temporada",
  "temporadas",
  // conta e acesso
  "entrar",
  "login",
  "logout",
  "sair",
  "cadastro",
  "cadastrar",
  "conta",
  "senha",
  "recuperar",
  "convite",
  "convites",
  // o que só a casa pode ser
  "estanty",
  "oficial",
  "suporte",
  "admin",
  "administrador",
  "moderacao",
  "moderador",
  "equipe",
  "staff",
  "root",
  "sistema",
  "www",
  "null",
  "undefined",
]);

/** @param {string} nick */
export const nickReservado = (nick) => RESERVADOS.has(String(nick || "").toLowerCase());

// O @nick que o caminho pede, ou null. Aceita `/pietro`, `/pietro/` e
// `/@pietro` (quem copia o @ junto do nome), em qualquer caixa — o banco
// compara sem caixa, e o nick é sempre minúsculo.
/** @param {string | null | undefined} caminho */
export function nickDoCaminho(caminho) {
  const m = /^\/@?([^/]+)\/?$/.exec(String(caminho || ""));
  if (!m) return null;
  const nick = m[1].toLowerCase();
  if (!NICK.test(nick) || RESERVADOS.has(nick)) return null;
  return nick;
}

// O link do perfil, para copiar e mandar. null quando o @nick não tem
// link (reservado, ou fora da régua): melhor não oferecer o botão do que
// oferecer um link que abre a estante de quem clicou.
/**
 * @param {string | null | undefined} nick
 * @param {string} [origem]
 */
export function enderecoDoPerfil(nick, origem = globalThis.location?.origin || "") {
  if (!nick || nickDoCaminho(`/${nick}`) !== String(nick).toLowerCase()) return null;
  return `${origem}/${String(nick).toLowerCase()}`;
}
