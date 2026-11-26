import { local, type Local } from "@/dados/local";
import {
  chaveDasPreferencias,
  lerPreferencias,
  prepararPreferencias,
  type Preferencias,
} from "@/nucleo/gostos";
import { registrar } from "@/seguranca/logger";

// ---------- o que a pessoa dispensou e escolheu, no aparelho (Passo 9g) ----------
// A gaveta é a mesma tabela de marcas do app, com a chave da conta. Como na
// web, não há tabela no banco: é um dado que não sai desta tela e não faz
// falta em outro aparelho. Sair da conta guarda (quem volta encontra o que
// dispensou); APAGAR a conta leva junto (ver `faxinaDaConta`).

// Ler que falha é "nada guardado", mas fica no log: a seção funciona sem
// isso, e a pessoa vê de novo o que tinha dispensado.
export async function lerDaConta(userId: string, armazem: Local = local): Promise<Preferencias> {
  try {
    return lerPreferencias(await armazem.ler(chaveDasPreferencias(userId)));
  } catch (erro) {
    registrar.aviso("não deu para ler as preferências da descoberta", erro);
    return lerPreferencias(null);
  }
}

// Gravar que falha SOBE: a tela só diz "não aparece mais aqui" depois que a
// gravação foi confirmada.
export async function gravarNaConta(
  userId: string,
  preferencias: Partial<Preferencias>,
  armazem: Local = local
): Promise<Preferencias> {
  const limpo = prepararPreferencias(preferencias);
  await armazem.gravar(chaveDasPreferencias(userId), JSON.stringify(limpo));
  return limpo;
}
