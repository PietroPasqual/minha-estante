import { avisoDeStatusTravado, leituraAtual, statusTravado } from "@/nucleo/releitura";
import { tipoDe } from "@/nucleo/tipos";
import type { Obra, ResultadoDoAvanco, Volta } from "@/recursos/estante/repositorio";

// ---------- o que a tela diz depois de mexer no capítulo ----------
// As regras moram no repositório (ADR 0028); aqui só o que se diz à
// pessoa, com as frases da web. O aviso que traz `volta` ganha um
// "Desfazer": o fim automático (a API às vezes erra o total), o salto ao
// marcar "Finalizado" (que tranca a obra) e o Reler.
export type Aviso = { texto: string; volta?: Volta };

type ObraDoAviso = Pick<
  Obra,
  "name" | "tipo" | "status" | "chapter" | "lastChapter" | "releituras"
>;

export function avisoDoAvanco(obra: ObraDoAviso, r: ResultadoDoAvanco): Aviso | null {
  if (r.fim) return { texto: `🏁 Chegou ao fim de "${obra.name}"!`, volta: r.fim.volta };
  if (r.teto) return { texto: r.teto };
  if (r.travada) return { texto: avisoDeTravada(obra) };
  return null;
}

// A trava do capítulo tem duas saídas conforme COMO a obra terminou: quem
// acabou os capítulos só sai pelo Reler; quem foi marcada à mão também
// pode trocar o status.
function avisoDeTravada(obra: ObraDoAviso): string {
  if (statusTravado(obra)) return avisoDeStatusTravado(obra);
  return `"${obra.name}" está em Finalizado. Use ${tipoDe(obra).reVerbo} para começar de novo, ou mude o status.`;
}

export const avisoDoSalto = (obra: ObraDoAviso, capitulo: number, volta: Volta): Aviso => ({
  texto: `🏁 Chegou ao fim de "${obra.name}" — progresso em ${capitulo}.`,
  volta,
});

export const avisoDoReler = (
  obra: ObraDoAviso,
  releituras: readonly string[],
  volta: Volta
): Aviso => ({
  texto: `"${obra.name}" — ${leituraAtual({ ...obra, releituras })}ª vez começando agora.`,
  volta,
});
