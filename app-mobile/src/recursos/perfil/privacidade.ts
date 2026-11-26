import { selecao } from "@/dados/esquema";
import { estanteVisivelDe, visibilidadeDe, type Visibilidade } from "@/nucleo/privacidade";
import {
  FalhaDoPerfil,
  SEM_PERFIL,
  falha,
  type CamposDoPerfil,
  type FonteDoPerfil,
} from "@/recursos/perfil/servico";
import { registrar } from "@/seguranca/logger";

// ---------- a Privacidade fala com o servidor por aqui (Passo 12d, ADR 0040) ----------
// Três colunas da própria linha de `perfis`: quem vê o perfil, quem vê a
// estante e se o nível aparece. Pela mesma fonte do Perfil (12c), com as
// mesmas duas regras:
//
// - gravar é `update` de UMA coluna, sem fila e sem otimismo, e a resposta
//   tem de trazer o valor pedido; a linha que não existe não nasce aqui;
// - ler é SÓ do servidor, sem reserva no aparelho. Uma tela de privacidade
//   que mostra o estado de ontem pode fazer a pessoa achar que fechou o
//   que está aberto. Sem rede, ela diz que não sabe.
export type Privacidade = {
  visibilidade: Visibilidade;
  estante: Visibilidade;
  mostrarNivel: boolean;
};

const COLUNAS = selecao("perfis", "privacidade");

export function privacidadeDaLinha(linha: unknown): Privacidade | null {
  if (!linha || typeof linha !== "object") return null;
  const l = linha as Record<string, unknown>;
  return {
    visibilidade: visibilidadeDe(l),
    estante: estanteVisivelDe(l),
    mostrarNivel: l.mostrar_nivel !== false,
  };
}

export type LeituraDaPrivacidade =
  // `privacidade: null` é "esta conta não tem linha em perfis"
  { origem: "servidor"; privacidade: Privacidade | null } | { origem: "nenhuma" };

export async function privacidadeDaConta(
  fonte: FonteDoPerfil,
  userId: string
): Promise<LeituraDaPrivacidade> {
  try {
    const { data, error } = await fonte.ler(userId, COLUNAS);
    if (error) throw falha(error);
    return { origem: "servidor", privacidade: privacidadeDaLinha(data) };
  } catch (erro) {
    registrar.aviso("a privacidade não veio do servidor", erro);
    return { origem: "nenhuma" };
  }
}

// Uma mudança por vez: a tela manda só o controle que a pessoa tocou.
export type MudancaDePrivacidade = Pick<
  CamposDoPerfil,
  "visibilidade" | "estante_visivel" | "mostrar_nivel"
>;

export async function salvarPrivacidade(
  fonte: FonteDoPerfil,
  userId: string,
  mudanca: MudancaDePrivacidade
): Promise<Privacidade> {
  const { data, error } = await fonte.gravar(userId, mudanca, COLUNAS);
  if (error) throw falha(error);
  const nova = privacidadeDaLinha(data);
  if (!nova) throw new FalhaDoPerfil(SEM_PERFIL, "a conta não tem linha em perfis");
  const l = data as Record<string, unknown>;
  // A resposta tem de dizer o que foi pedido — e com o valor CRU: um valor
  // torto viraria o padrão na leitura e passaria por confirmado.
  const confirmou =
    (mudanca.visibilidade === undefined || l.visibilidade === mudanca.visibilidade) &&
    (mudanca.estante_visivel === undefined || l.estante_visivel === mudanca.estante_visivel) &&
    (mudanca.mostrar_nivel === undefined || l.mostrar_nivel === mudanca.mostrar_nivel);
  if (!confirmou) throw new FalhaDoPerfil("", "o servidor não confirmou a mudança");
  return nova;
}
