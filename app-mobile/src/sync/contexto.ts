import { criarFila, type Fila } from "@/sync/fila";
import { banco } from "@/dados/banco";

let instancia: Fila | null = null;
let preparada: Promise<void> | null = null;

export async function obterFila(): Promise<Fila> {
  if (!instancia) instancia = criarFila(banco);
  if (!preparada) preparada = instancia.preparar();
  await preparada;
  return instancia;
}

export function esquecerFila(): void {
  instancia = null;
  preparada = null;
}
