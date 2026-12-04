import { useEffect, useSyncExternalStore } from "react";

import type { LeituraDoPerfil, PerfilDaTela } from "@/recursos/perfil/servico";
import { registrar } from "@/seguranca/logger";

// ---------- a aparência da conta, para todo avatar do app (Passo 16m, ADR 0067) ----------
// A foto, a moldura e as cores moram na linha de `perfis`, que o Perfil
// já lê. O avatar do topo aparece em toda aba, e cada aba lendo a linha
// de novo seriam quatro pedidos iguais a cada abertura: a leitura é uma
// por conta e por abertura do app, e o Perfil, quando lê a dele, avisa
// aqui — a troca feita no site chega ao topo sem esperar.
export type Aparencia = Pick<PerfilDaTela, "foto" | "moldura" | "corDaMoldura" | "corDestaque">;

const porConta = new Map<string, Aparencia | null>();
const pedidas = new Set<string>();
const ouvintes = new Set<() => void>();

const avisar = () => ouvintes.forEach((o) => o());

export function aparenciaDaLeitura(r: LeituraDoPerfil): Aparencia | null | undefined {
  if (r.origem === "nenhuma") return undefined;
  const p = r.perfil;
  return p
    ? { foto: p.foto, moldura: p.moldura, corDaMoldura: p.corDaMoldura, corDestaque: p.corDestaque }
    : null;
}

export function guardarAparencia(userId: string, r: LeituraDoPerfil) {
  const a = aparenciaDaLeitura(r);
  // "nenhuma" é falta de resposta, e não "sem aparência": fica a de antes.
  if (a === undefined) return;
  porConta.set(userId, a);
  avisar();
}

// Para os testes e para a saída da conta.
export function esquecerAparencias() {
  porConta.clear();
  pedidas.clear();
  avisar();
}

const assinar = (o: () => void) => {
  ouvintes.add(o);
  return () => {
    ouvintes.delete(o);
  };
};

export function useAparenciaDaConta(
  userId: string | null,
  ler: (userId: string) => Promise<LeituraDoPerfil>
): Aparencia | null {
  const aparencia = useSyncExternalStore(assinar, () =>
    userId ? (porConta.get(userId) ?? null) : null
  );
  useEffect(() => {
    if (!userId || pedidas.has(userId)) return;
    pedidas.add(userId);
    ler(userId)
      .then((r) => guardarAparencia(userId, r))
      .catch((erro: unknown) => {
        pedidas.delete(userId);
        registrar.aviso("não deu para ler a aparência da conta", erro);
      });
  }, [userId, ler]);
  return aparencia;
}
