// ---------- o @nick do cadastro (P0 da auditoria web × app) ----------
// As regras de `app-react/src/lib/perfilCadastro.js` e a lista de endereços
// reservados de `lib/perfilPorEndereco.js`. O teste `nick.test.ts` lê a lista
// da web e reprova se as duas divergirem.
import { recusaDeIdentidade } from "@/nucleo/auth/identidade";

const NICK = /^[a-z0-9_]{3,20}$/;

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

export const nickReservado = (nick: string | null | undefined): boolean =>
  RESERVADOS.has(String(nick ?? "").toLowerCase());

// Devolve a frase do problema, ou null quando o @nick serve. `nick` já vem
// limpo (minúsculas, sem acento): quem chama usa o `limparNick`.
export function problemaNoNick(nick: string): string | null {
  if (!nick) return "Escolha seu @nick para continuar.";
  if (nick.length < 3) return "O @nick precisa ter ao menos 3 caracteres.";
  if (!NICK.test(nick)) return "Use de 3 a 20 letras minúsculas, números ou _ no @nick.";
  if (nickReservado(nick)) return `O @${nick} é um endereço do site — escolha outro.`;
  return recusaDeIdentidade("O @nick", nick);
}
