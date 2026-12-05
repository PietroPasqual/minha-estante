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

// ---------- o que se diz depois do lote (Passo 9d, ADR 0030) ----------
// As frases do `aplicarEmLote` da web. O desfazer volta as obras que o
// lote fez saltar até o total — depois do salto elas trancam, e a segunda
// passagem pela barra recusaria todas.
export type VoltaDeObra = { id: string; volta: Volta };
export type AvisoDoLote = { texto: string; voltas?: VoltaDeObra[] };

export function avisoDoLote(r: {
  feitas: number;
  barradas: number;
  voltas: VoltaDeObra[];
}): AvisoDoLote | null {
  if (!r.feitas) {
    if (!r.barradas) return null;
    return {
      texto:
        r.barradas === 1
          ? "A obra chegou ao fim — use Reler para começar de novo."
          : `As ${r.barradas} obras chegaram ao fim — use Reler para começar de novo.`,
    };
  }
  const feitas = r.feitas === 1 ? "1 obra atualizada" : `${r.feitas} obras atualizadas`;
  const texto = r.barradas ? `${feitas} — ${r.barradas} já no fim ficaram de fora.` : `${feitas}.`;
  return r.voltas.length ? { texto, voltas: r.voltas } : { texto };
}

// ---------- o deslize para a esquerda (Passo 16w, ADR 0072) ----------
// Um gesto pode sair sem querer, e a obra pode sumir da aba em que está
// (pausar na aba "Lendo"). Por isso este é o único aviso de status com
// "Desfazer": ele devolve o status de antes. Se a mudança trouxe uma volta
// própria (o salto de quem vai a "Finalizado"), é ela que vale.
export function avisoDaMudanca(
  obra: Pick<Obra, "id" | "name" | "status">,
  rotuloDoDestino: string,
  r: { feitas: number; barradas: number; voltas: VoltaDeObra[] }
): AvisoDoLote | null {
  if (!r.feitas) return avisoDoLote(r);
  return {
    texto: `"${obra.name}" foi para ${rotuloDoDestino}.`,
    voltas: r.voltas.length ? r.voltas : [{ id: obra.id, volta: { status: obra.status } }],
  };
}

// As frases do `arquivarSelecionadas`, e a de quem não coube: a obra que
// já tem as 30 tags do teto não ganha a do arquivo (ver `arquivarEmLote`).
export function avisoDoArquivo(r: { arquivadas: number; semEspaco: number }): string {
  const cheias =
    r.semEspaco === 1
      ? "1 já tem 30 tags, e a do arquivo não cabe"
      : `${r.semEspaco} já têm 30 tags, e a do arquivo não cabe`;
  if (!r.arquivadas) {
    return r.semEspaco
      ? `Nenhuma obra arquivada: ${cheias}.`
      : "Essas obras já estavam arquivadas.";
  }
  const feitas = r.arquivadas === 1 ? "1 obra arquivada" : `${r.arquivadas} obras arquivadas`;
  return r.semEspaco ? `${feitas} — ${cheias}.` : `${feitas}.`;
}
