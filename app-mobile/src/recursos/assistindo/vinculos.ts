import { local, type Local } from "@/dados/local";
import {
  chaveDoVinculo,
  guardarVinculos,
  lerVinculos as lerDoTexto,
  SEM_VINCULOS,
  type Vinculos,
} from "@/nucleo/vinculos";
import { registrar } from "@/seguranca/logger";

// ---------- a marca do anime, guardada no aparelho (ADR 0077) ----------
// A gaveta é a tabela de marcas do app, com a chave da conta. Sair da conta
// guarda; APAGAR a conta leva junto (ver `faxinaDaConta`).

export { chaveDoVinculo };

// Ler que falha é "nenhuma marca", mas fica no log: a tela funciona sem
// elas, e a pessoa só liga de novo.
export async function lerDaConta(userId: string, armazem: Local = local): Promise<Vinculos> {
  try {
    return lerDoTexto(await armazem.ler(chaveDoVinculo(userId)));
  } catch (erro) {
    registrar.aviso("não deu para ler as marcas do Assistindo", erro);
    return { ...SEM_VINCULOS, porEpisodio: {}, ultimo: {} };
  }
}

// Gravar que falha SOBE: a tela só diz "ligado" depois que a gravação foi
// confirmada, e não troca o estado dela por um que não ficou no disco.
export async function gravarNaConta(
  userId: string,
  vinculos: Vinculos,
  armazem: Local = local
): Promise<void> {
  await armazem.gravar(chaveDoVinculo(userId), guardarVinculos(vinculos));
}
