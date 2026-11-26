import type { Cofre } from "@/seguranca/cofre";

export const CHAVE_DA_MARCA = "estanty.instalacao";

export type MarcaLocal = {
  ler(): Promise<string | null>;
  gravar(valor: string): Promise<void>;
};

export type Resultado = { limpou: boolean; instalacaoId: string };

export async function conferirInstalacao(
  marca: MarcaLocal,
  cofre: Cofre,
  chavesDoCofre: readonly string[],
  novoId: () => string
): Promise<Resultado> {
  const existente = await marca.ler();
  if (existente) return { limpou: false, instalacaoId: existente };

  let havia = false;
  for (const chave of chavesDoCofre) {
    if ((await cofre.ler(chave)) !== null) havia = true;
    await cofre.apagar(chave);
  }

  const instalacaoId = novoId();
  await marca.gravar(instalacaoId);
  return { limpou: havia, instalacaoId };
}
