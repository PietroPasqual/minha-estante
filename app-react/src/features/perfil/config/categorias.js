import {
  IconBrilho,
  IconCadeado,
  IconCaixa,
  IconOlho,
  IconPerfil,
  IconSino,
} from "../../../components/Icons";
import { visibilidadeDe, estanteVisivelDe } from "../../../lib/relacao";
import { corDoPerfil } from "../../../lib/paletaPerfil";

// ---------- As seis categorias do índice ----------
// A aba Configurações era uma coluna só, com dezoito blocos de naturezas
// diferentes: a pessoa rolava tudo para achar o tema, e o "Salvar
// alterações" ficava a uma tela de distância dos campos que ele salva.
// Esta lista é o mapa da reorganização — cada linha do índice abre um
// painel (`Painel*.jsx`) com o que a descrição promete.
//
// ---------- o que ficou diferente da tabela de origem ----------
// A tabela que desenhou esta tela punha "Sair da conta" DENTRO de "Sua
// conta". Ele ficou no fim do índice, e não no painel — o porquê está
// no `IndiceConfig.jsx`. A descrição da categoria acompanhou: ela não
// promete o que a linha não tem.
//
// ---------- por que um arquivo `.js`, e não o próprio `IndiceConfig` ----------
// Ícones, títulos e descrições são dados, e a busca (`termos.js`)
// também precisa deles para dizer "em Privacidade" embaixo de cada
// resultado. Exportar este objeto de dentro de um arquivo de componente
// quebraria o hot reload do arquivo inteiro (react-refresh) — a mesma
// razão de o `ICONE_TIPO` do Icons.jsx não ser exportado.
export const CATEGORIAS = [
  {
    painel: "conta",
    icone: IconPerfil,
    titulo: "Sua conta",
    descricao: "Nome, @nick, bio e e-mail. Apagar a conta.",
  },
  {
    painel: "seguranca",
    icone: IconCadeado,
    titulo: "Segurança",
    descricao: "Troque sua senha.",
  },
  {
    painel: "privacidade",
    icone: IconOlho,
    titulo: "Privacidade",
    descricao: "Quem vê seu perfil, sua estante e o que vai para o feed.",
  },
  {
    painel: "notificacoes",
    icone: IconSino,
    titulo: "Notificações",
    descricao: "Avisos de capítulo novo.",
  },
  {
    painel: "aparencia",
    icone: IconBrilho,
    titulo: "Aparência",
    descricao: "Tema, cards e organização do perfil.",
  },
  {
    painel: "dados",
    icone: IconCaixa,
    titulo: "Seus dados",
    descricao: "Backup, importar de outro site e capas faltando.",
  },
];

// ---------- o resumo vivo de cada categoria ----------
// O que está ligado agora, numa linha, para a pessoa não precisar abrir o
// painel só para conferir. Funções puras sobre o que a loja já tem —
// nada aqui pergunta ao banco. Sem nada a dizer, `null`, e a linha fica
// só com a descrição.
const ROTULO_ALCANCE = { privado: "Só eu", amigos: "Amigos", publico: "Qualquer pessoa" };

/**
 * @param {string} painel
 * @param {{ perfil?: any, tema?: "light" | "dark" | "sistema", insignias?: number, capasFaltando?: number }} c
 * @returns {{ texto: string, alerta?: boolean } | null}
 */
export function resumoDaCategoria(painel, { perfil, tema, insignias = 0, capasFaltando = 0 }) {
  if (painel === "privacidade") {
    if (!perfil) return null;
    const link = perfil.share_enabled ? "Ativado" : "Desativado";
    return {
      texto: `Perfil: ${ROTULO_ALCANCE[visibilidadeDe(perfil)]} · Estante: ${
        ROTULO_ALCANCE[estanteVisivelDe(perfil)]
      } · Link público: ${link}`,
    };
  }
  if (painel === "aparencia") {
    const partes = [
      tema === "dark" ? "Tema escuro" : tema === "light" ? "Tema claro" : "Tema do aparelho",
    ];
    const cor = corDoPerfil(perfil?.cor_destaque);
    if (cor) partes.push(`Cor: ${cor.nome}`);
    if (insignias) partes.push(insignias === 1 ? "1 insígnia" : `${insignias} insígnias`);
    return { texto: partes.join(" · ") };
  }
  if (painel === "dados" && capasFaltando > 0) {
    return {
      texto: capasFaltando === 1 ? "1 capa faltando" : `${capasFaltando} capas faltando`,
      alerta: true,
    };
  }
  return null;
}

export const tituloDoPainel = (painel) => CATEGORIAS.find((c) => c.painel === painel)?.titulo || "";
