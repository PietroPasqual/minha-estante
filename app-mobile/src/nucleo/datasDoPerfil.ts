// ---------- as datas das caixinhas do Perfil ----------
// O `fmtData` e o `fmtDataHora` do `HeroCard` da web (Passo 16e, ADR
// 0060). O formato do aparelho em pt-BR sai "10 de jun. de 2026", que não
// cabe numa caixinha de meia tela; a web escreveu o seu, e o app escreve o
// mesmo. O relógio é o de quem usa: o dia e a hora são os locais.
// prettier-ignore
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const dois = (n: number) => String(n).padStart(2, "0");

const dataDe = (iso: string | null | undefined): Date | null => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
};

// "3 mar 2025"; sem data, o travessão.
export function dataDoPerfil(iso: string | null | undefined): string {
  const d = dataDe(iso);
  return d ? `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}` : "—";
}

// "7 out · 14:05". A "última vez online" quase sempre é deste ano, e
// repetir o ano fazia a linha quebrar dentro da caixinha: o ano só entra
// quando é outro.
export function dataEHoraDoPerfil(
  iso: string | null | undefined,
  agora: Date = new Date()
): string {
  const d = dataDe(iso);
  if (!d) return "—";
  const dia =
    d.getFullYear() === agora.getFullYear()
      ? `${d.getDate()} ${MESES[d.getMonth()]}`
      : dataDoPerfil(iso);
  return `${dia} · ${dois(d.getHours())}:${dois(d.getMinutes())}`;
}
