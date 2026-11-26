import { datasDeFim, datasDeReleitura, type ObraDeLeitura } from "@/nucleo/releitura";

// ---------- o ano a ano da estante (Passo 12a, ADR 0037) ----------
// Porte de `lib/anos.js`, conferido por vetor. Conta pelo FIM de cada
// leitura (o `finalizacoes`, que cobre o tempo todo), e não pelo começo:
// obra começada em 2023 e largada não é um 2023 produtivo.
//
// O ano é o LOCAL: terminar na virada, à noite, conta no ano de quem leu.
type ComFim = Pick<ObraDeLeitura, "status" | "releituras" | "finalizacoes">;

const anoDe = (iso: string): number | null => {
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? null : new Date(t).getFullYear();
};

export type LeituraTerminada<O> = {
  obra: O;
  n: number;
  ano: number;
  quando: string;
  releitura: boolean;
};

export function leiturasTerminadas<O extends ComFim>(
  obras: readonly (O | null)[] | null | undefined
): LeituraTerminada<O>[] {
  const saida: LeituraTerminada<O>[] = [];
  for (const o of obras ?? []) {
    if (!o) continue;
    datasDeFim(o).forEach((quando, i) => {
      const ano = anoDe(quando);
      if (ano === null) return;
      saida.push({ obra: o, n: i + 1, ano, quando, releitura: i > 0 });
    });
  }
  return saida;
}

export type LinhaDoAno = { ano: number; terminadas: number; releituras: number };

// Ano vazio entra com zero: o buraco no meio é a informação mais forte do
// gráfico. Do primeiro ano com leitura ao último, e não até hoje.
export function porAno(obras: readonly (ComFim | null)[] | null | undefined): LinhaDoAno[] {
  const leituras = leiturasTerminadas(obras);
  if (!leituras.length) return [];
  const contas = new Map<number, LinhaDoAno>();
  let menor = Infinity;
  let maior = -Infinity;
  for (const l of leituras) {
    let linha = contas.get(l.ano);
    if (!linha) {
      linha = { ano: l.ano, terminadas: 0, releituras: 0 };
      contas.set(l.ano, linha);
    }
    linha.terminadas++;
    if (l.releitura) linha.releituras++;
    if (l.ano < menor) menor = l.ano;
    if (l.ano > maior) maior = l.ano;
  }
  const saida: LinhaDoAno[] = [];
  for (let ano = menor; ano <= maior; ano++) {
    saida.push(contas.get(ano) ?? { ano, terminadas: 0, releituras: 0 });
  }
  return saida;
}

// Empate fica com o MAIS RECENTE.
export function melhorDe(linhas: readonly LinhaDoAno[] | null | undefined): LinhaDoAno | null {
  const comLeitura = (linhas ?? []).filter((l) => l.terminadas > 0);
  if (!comLeitura.length) return null;
  return comLeitura.reduce((m, l) => (l.terminadas >= m.terminadas ? l : m));
}

export const melhorAno = (obras: readonly (ComFim | null)[] | null | undefined) =>
  melhorDe(porAno(obras));

// Leitura terminada antes de existir o carimbo some do ano a ano; a tela
// diz quantas, em vez de um gráfico que parece cobrir a estante inteira.
export function semDataDeFim(obras: readonly (ComFim | null)[] | null | undefined): number {
  let faltando = 0;
  for (const o of obras ?? []) {
    if (!o || o.status !== "finalizado") continue;
    const esperadas = datasDeReleitura(o).length + 1;
    const carimbadas = datasDeFim(o).length;
    if (esperadas > carimbadas) faltando += esperadas - carimbadas;
  }
  return faltando;
}

export const MINIMO_ANOS = 2;

export function fraseDoAno(
  linhas: readonly LinhaDoAno[] | null | undefined,
  semData = 0
): string | null {
  const comLeitura = (linhas ?? []).filter((l) => l.terminadas > 0);
  if (comLeitura.length < MINIMO_ANOS) return null;
  const melhor = melhorDe(comLeitura) as LinhaDoAno;
  const ultimo = comLeitura[comLeitura.length - 1] as LinhaDoAno;
  const vazios = (linhas ?? []).filter((l) => l.terminadas === 0).length;
  const ressalva = semData > 0 ? ` (${semData} sem data de término ficaram de fora)` : "";
  if (melhor.ano === ultimo.ano) {
    return `${melhor.ano} é o seu melhor ano até agora: ${melhor.terminadas} leituras terminadas${ressalva}.`;
  }
  if (vazios > 0) {
    return `Seu melhor ano foi ${melhor.ano}, com ${melhor.terminadas} — e houve ${vazios === 1 ? "um ano" : `${vazios} anos`} sem terminar nada${ressalva}.`;
  }
  return `Seu melhor ano foi ${melhor.ano}, com ${melhor.terminadas} leituras terminadas${ressalva}.`;
}
