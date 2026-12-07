import { local } from "@/dados/local";

// ---------- o modo da Estante fica ----------
// Lista, grade ou lombada: a escolha é do aparelho E da conta (outra conta no
// mesmo celular não herda o gosto da primeira), e sai junto com a conta
// apagada (`faxinaDaConta`).
export const MODOS_DA_ESTANTE = ["lista", "grade", "lombada"] as const;
export type ModoDaEstante = (typeof MODOS_DA_ESTANTE)[number];

export const chaveDoModo = (userId: string) => `estante:modo:${userId}`;

export async function lerModo(userId: string): Promise<ModoDaEstante | null> {
  const guardado = await local.ler(chaveDoModo(userId));
  return (MODOS_DA_ESTANTE as readonly string[]).includes(guardado ?? "")
    ? (guardado as ModoDaEstante)
    : null;
}

export async function gravarModo(userId: string, modo: ModoDaEstante): Promise<void> {
  await local.gravar(chaveDoModo(userId), modo);
}
