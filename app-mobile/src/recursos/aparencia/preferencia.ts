import { local, type Local } from "@/dados/local";
import { ESCOLHA_PADRAO, escolhaDeTema, type EscolhaDeTema } from "@/nucleo/aparencia";
import { registrar } from "@/seguranca/logger";

// ---------- a escolha do tema, guardada no aparelho (ADR 0045) ----------
// Uma chave do APARELHO, e não da conta: sair ou apagar a conta não a leva
// (a `faxinaDaConta` só apaga as chaves com o id da conta), como o
// `me-theme` da web. Quem usa o celular é quem escolheu o tema.
export const CHAVE_DO_TEMA = "aparelho:tema";

// Ler nunca falha para quem chama: sem o banco, vale o padrão — mas a
// falha vai ao registro, e não some.
export async function lerEscolha(armazem: Local = local): Promise<EscolhaDeTema> {
  try {
    return escolhaDeTema(await armazem.ler(CHAVE_DO_TEMA));
  } catch (erro) {
    registrar.aviso("não deu para ler a escolha do tema", erro);
    return ESCOLHA_PADRAO;
  }
}

// Gravar falha alto: a tela diz que a escolha não ficou guardada (regra 5).
export async function gravarEscolha(escolha: EscolhaDeTema, armazem: Local = local): Promise<void> {
  await armazem.gravar(CHAVE_DO_TEMA, escolha);
}
