import { registrar } from "@/seguranca/logger";

// ---------- a estante mudou sem a pessoa tocar em nada ----------
// A descida e o remapeamento de id mexem no SQLite em segundo plano. As
// telas só releem quando a pessoa troca de aba ou de filtro, então sem um
// aviso a estante recém-descida só apareceria no próximo toque — e a
// primeira abertura de quem vem da web mostraria "Estante vazia" com as
// obras já gravadas embaixo.
type Ouvinte = (userId: string) => void;

const ouvintes = new Set<Ouvinte>();
const versoes = new Map<string, number>();

export function versaoDaEstante(userId: string): number {
  return versoes.get(userId) ?? 0;
}

export function marcarEstanteAlterada(userId: string): void {
  versoes.set(userId, (versoes.get(userId) ?? 0) + 1);
}

export function ouvirEstante(ouvinte: Ouvinte): () => void {
  ouvintes.add(ouvinte);
  return () => {
    ouvintes.delete(ouvinte);
  };
}

// Um ouvinte que quebra não pode impedir os outros de ouvir, nem subir
// para quem avisou: quem avisa é o sincronizador, e um erro de tela lá
// dentro viraria "erro do sincronizador" no diagnóstico.
export function avisarEstante(userId: string): void {
  marcarEstanteAlterada(userId);
  for (const ouvinte of [...ouvintes]) {
    try {
      ouvinte(userId);
    } catch (erro) {
      registrar.erro("um ouvinte da estante falhou", erro);
    }
  }
}
