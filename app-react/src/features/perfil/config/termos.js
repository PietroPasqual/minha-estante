import { normalizar } from "../../../lib/helpers";
import { tituloDoPainel } from "./categorias";

// ---------- O que a busca do índice encontra ----------
// Cada painel tem aqui a lista do que mora nele: o rótulo que aparece na
// tela, os sinônimos que a pessoa digita ("email" sem hífen, "dark",
// "excluir") e o `campo` — o id do elemento em que a tela pousa ao
// tocar no resultado (ver `irAoCampo` na ConfiguracoesTab).
//
// ---------- por que as listas moram aqui, e não em cada `Painel*.jsx` ----------
// O desenho pedia que cada painel exportasse os próprios termos. Não dá
// sem custo: exportar uma lista de dentro de um arquivo de componente
// quebra o hot reload dele inteiro (react-refresh; ver o `ICONE_TIPO`
// em Icons.jsx). Então as listas ficam num arquivo só, uma seção por
// painel, com o nome do painel dono — o que também deixa à vista, num
// lugar, tudo que a busca sabe responder.
//
// O `campo` de um grupo de botões é o `id` do `rotulo-grupo` dele. Ele
// não recebe foco; quem foca é o primeiro controle do `.field` em volta
// — `irAoCampo` resolve isso.

// ---------- Sua conta ----------
export const TERMOS_CONTA = [
  {
    painel: "conta",
    rotulo: "Foto de perfil",
    sinonimos: ["foto", "avatar", "imagem do perfil", "trocar foto"],
    campo: "g-foto",
  },
  { painel: "conta", rotulo: "Nome de usuário", sinonimos: ["nome"], campo: "p-name" },
  {
    painel: "conta",
    rotulo: "Seu @nick",
    sinonimos: ["nick", "arroba", "usuário", "@"],
    campo: "p-nick",
  },
  { painel: "conta", rotulo: "Bio", sinonimos: ["biografia", "sobre você"], campo: "p-bio" },
  {
    painel: "conta",
    rotulo: "E-mail da conta",
    sinonimos: ["email", "e-mail", "endereço"],
    campo: "p-email",
  },
  {
    painel: "conta",
    rotulo: "Apagar minha conta",
    sinonimos: ["apagar", "excluir", "deletar", "exclusão", "encerrar"],
    campo: "g-apagar",
  },
];

// ---------- Segurança ----------
export const TERMOS_SEGURANCA = [
  {
    painel: "seguranca",
    rotulo: "Trocar a senha",
    sinonimos: ["senha", "password", "nova senha", "senha atual"],
    campo: "p-atual",
  },
  {
    painel: "seguranca",
    rotulo: "Sair de todos os outros aparelhos",
    sinonimos: ["aparelhos", "sessões", "dispositivos", "celular", "computador", "desconectar"],
    campo: "g-aparelhos",
  },
];

// ---------- Privacidade ----------
export const TERMOS_PRIVACIDADE = [
  {
    painel: "privacidade",
    rotulo: "Quem pode ver seu perfil e feed",
    sinonimos: ["visibilidade", "privado", "público", "perfil", "seguidores", "quem vê"],
    campo: "g-visibilidade",
  },
  {
    painel: "privacidade",
    rotulo: "Quem pode ver sua estante e suas notas",
    sinonimos: ["estante", "notas", "visibilidade da estante"],
    campo: "g-estante",
  },
  {
    painel: "privacidade",
    rotulo: "O que seus amigos veem",
    sinonimos: ["feed", "publicar", "atividade", "tipos do feed", "amigos"],
    campo: "g-feed",
  },
  {
    painel: "privacidade",
    rotulo: "O que conta para o For you",
    sinonimos: ["em alta", "descoberta", "for you", "comunidade", "contagem", "dei nota"],
    campo: "g-for-you",
  },
  {
    painel: "privacidade",
    rotulo: "Seu nível de leitor",
    sinonimos: ["nível", "nivel", "xp", "mostrar nível"],
    campo: "g-nivel",
  },
  {
    painel: "privacidade",
    rotulo: "Anotações no perfil (todas de uma vez)",
    sinonimos: ["anotações", "notas públicas", "esconder todas", "mostrar todas", "lote"],
    campo: "g-notas-lote",
  },
  {
    painel: "privacidade",
    rotulo: "Pessoas bloqueadas",
    sinonimos: ["bloqueados", "bloqueio", "bloquear", "desbloquear"],
    campo: "g-bloqueados",
  },
  {
    painel: "privacidade",
    rotulo: "Estante pública",
    sinonimos: ["link público", "link", "compartilhar", "estante pública", "share"],
    campo: "g-publica",
  },
];

// ---------- Notificações ----------
export const TERMOS_NOTIFICACOES = [
  {
    painel: "notificacoes",
    rotulo: "Avisos de capítulo novo",
    sinonimos: ["notificação", "notificações", "aviso", "push", "capítulo novo", "alerta"],
    campo: "g-avisos",
  },
];

// ---------- Aparência ----------
export const TERMOS_APARENCIA = [
  {
    painel: "aparencia",
    rotulo: "Tema",
    sinonimos: ["tema escuro", "tema claro", "escuro", "claro", "dark", "modo noturno", "cor"],
    campo: "g-aparencia",
  },
  {
    painel: "aparencia",
    // "comentário" e "nota" estão aqui porque são como as pessoas
    // CHAMAM isto — o app escreve "Anotações" no formulário da obra, mas
    // quem procura pela chave não sabe disso, e "nota" ainda disputa com
    // a nota que se dá à obra. Quem digitar qualquer um dos três chega.
    rotulo: "Anotações na estante",
    sinonimos: [
      "anotação",
      "anotacoes",
      "comentário",
      "comentario",
      "nota",
      "card",
      "esconder",
      "ocultar",
    ],
    campo: "g-notas-card",
  },
  {
    painel: "aparencia",
    rotulo: "Organização do perfil",
    sinonimos: ["arrumar perfil", "organizar perfil", "ordem", "módulos", "mostrar módulos"],
    campo: "g-organizar-perfil",
  },
  {
    painel: "aparencia",
    rotulo: "Dicas na estante",
    sinonimos: ["dicas", "dica", "tipbar", "ajuda"],
    campo: "g-dicas",
  },
  {
    painel: "aparencia",
    rotulo: "Ao abrir o app",
    sinonimos: ["aba inicial", "abrir em", "lendo", "começar em"],
    campo: "g-aba-inicial",
  },
  {
    painel: "aparencia",
    rotulo: "Título",
    sinonimos: ["título", "titulo", "selo do nome"],
    campo: "g-titulo",
  },
  {
    painel: "aparencia",
    rotulo: "Banner do perfil",
    sinonimos: ["banner", "capa do perfil", "faixa", "fundo"],
    campo: "g-banner",
  },
  {
    painel: "aparencia",
    rotulo: "Moldura do avatar",
    sinonimos: ["moldura", "borda", "avatar", "orelhas", "enfeite"],
    campo: "g-moldura",
  },
  {
    painel: "aparencia",
    rotulo: "Insígnias",
    sinonimos: ["insígnia", "insignia", "medalha", "conquistas no perfil", "selo"],
    campo: "g-insignias",
  },
  {
    painel: "aparencia",
    rotulo: "Status",
    sinonimos: ["status", "frase", "emoji", "o que estou fazendo"],
    campo: "g-status",
  },
  {
    painel: "aparencia",
    rotulo: "Lendo agora",
    sinonimos: ["lendo agora", "lendo", "obra atual"],
    campo: "g-lendo-agora",
  },
  {
    painel: "aparencia",
    rotulo: "Obra da vez",
    sinonimos: ["obra da vez", "vitrine", "destaque do perfil"],
    campo: "g-obra-da-vez",
  },
  {
    painel: "aparencia",
    rotulo: "Maior maratona",
    sinonimos: ["maratona", "vitrine"],
    campo: "g-maratona",
  },
  {
    painel: "aparencia",
    rotulo: "Lista em destaque",
    sinonimos: ["lista em destaque", "lista", "coleção", "vitrine"],
    campo: "g-lista-destaque",
  },
  {
    painel: "aparencia",
    rotulo: "Cor de destaque",
    sinonimos: ["cor", "cor de destaque", "acento", "carmim"],
    campo: "g-cor-destaque",
  },
  {
    painel: "aparencia",
    rotulo: "Destaques do perfil",
    sinonimos: ["destaques", "capas", "favoritas", "vitrine"],
    campo: "g-destaques",
  },
];

// ---------- Seus dados ----------
export const TERMOS_DADOS = [
  {
    painel: "dados",
    rotulo: "Backup",
    sinonimos: ["exportar", "restaurar", "cópia", "baixar meus dados", "json", "salvar estante"],
    campo: "g-backup",
  },
  {
    painel: "dados",
    rotulo: "Importar de outro site",
    sinonimos: ["importar", "anilist", "myanimelist", "mal", "migrar"],
    campo: "g-importar",
  },
  {
    painel: "dados",
    rotulo: "Capas faltando",
    sinonimos: ["capas", "capa", "imagem", "buscar capas"],
    campo: "g-capas",
  },
  {
    painel: "dados",
    rotulo: "Listas publicadas sem coleção",
    sinonimos: ["listas", "órfãs", "coleção", "link da lista"],
    campo: "g-orfas",
  },
];

export const TERMOS = [
  ...TERMOS_CONTA,
  ...TERMOS_SEGURANCA,
  ...TERMOS_PRIVACIDADE,
  ...TERMOS_NOTIFICACOES,
  ...TERMOS_APARENCIA,
  ...TERMOS_DADOS,
];

// ---------- a busca em si ----------
// Sem acento e sem caixa, pelo `normalizar` de lib/helpers.js — o mesmo
// que compara títulos de obra entre estantes. Casa por CONTÉM, e não
// por começa-com: "mail" acha "E-mail", "senha" acha "Trocar a senha".
// O nome do painel também conta: digitar "privacidade" lista tudo que
// mora lá, que é o que a pessoa esperaria de um índice.
//
// `paineis` é a lista dos painéis que ESTÃO no índice: a linha de
// Notificações some quando o navegador não suporta aviso, e a busca não
// pode levar a um painel que a lista não oferece.
export function buscarTermos(texto, paineis) {
  const t = normalizar(texto);
  if (!t) return [];
  return TERMOS.filter(
    ({ painel, rotulo, sinonimos }) =>
      paineis.includes(painel) &&
      [rotulo, tituloDoPainel(painel), ...sinonimos].some((s) => normalizar(s).includes(t))
  );
}
