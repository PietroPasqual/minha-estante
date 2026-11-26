import { File } from "expo-file-system";

import {
  problemaNoArquivo,
  problemaNoTamanho,
  type ObraQueNaoEntra,
  type PreviaDoBackup,
} from "@/nucleo/backup";
import type { ObraImportada } from "@/nucleo/importar";

// ---------- importar um backup (Passo 12g, ADR 0043) ----------
// O `importarObras` da web em duas etapas: ler o arquivo e mostrar a
// PRÉVIA (o que vai entrar, o que já estava aqui, o que não vai entrar e
// por quê); só então gravar. A gravação é a da importação do 9i: no
// aparelho e na fila, em blocos, e sobe quando a sincronização rodar — o
// backup entra mesmo sem internet.
//
// O arquivo é aberto pelo seletor do sistema (`File.pickFileAsync`, do
// `expo-file-system` que o 12f declarou): sem dependência nova.
export class ProblemaNoBackup extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "ProblemaNoBackup";
  }
}

export type ArquivoLido = { dados: unknown; tamanho: number };

export type ArquivoEscolhido = {
  size: number;
  text(): Promise<string>;
};

// O tamanho é conferido ANTES de ler: ler um arquivo enorme inteiro na
// memória trava o app antes de qualquer mensagem aparecer.
export async function lerArquivo(arquivo: ArquivoEscolhido): Promise<ArquivoLido> {
  const tamanho = arquivo.size ?? 0;
  const grande = problemaNoTamanho(tamanho);
  if (grande) throw new ProblemaNoBackup(grande);
  // Ler e entender são falhas diferentes. Na web as duas viram "não é um
  // JSON válido"; aqui o arquivo vem do seletor do sistema (um provedor de
  // nuvem, um cartão), e um erro de LEITURA sobe como erro — a tela diz
  // que não conseguiu abrir, e não que o arquivo está quebrado.
  const texto = await arquivo.text();
  let dados: unknown;
  try {
    dados = JSON.parse(texto);
  } catch {
    throw new ProblemaNoBackup("Arquivo não é um JSON válido.");
  }
  const problema = problemaNoArquivo(dados, tamanho);
  if (problema) throw new ProblemaNoBackup(problema);
  return { dados, tamanho };
}

// O `pickFileAsync` não distingue desistir de dar errado: qualquer falha do
// seletor nativo volta como `canceled` (ver `File.ts` do pacote). A tela
// diz "Nada foi importado." nos dois casos — nunca fica muda.
export async function escolherBackup(): Promise<ArquivoLido | "cancelado"> {
  const r = await File.pickFileAsync({ mimeTypes: ["application/json", "text/plain"] });
  if (r.canceled || !r.result) return "cancelado";
  return lerArquivo(r.result);
}

// ---------- gravar o que a prévia aprovou ----------
export type FimDaImportacao = {
  criadas: number;
  duplicadas: number;
  // o que o ARQUIVO trouxe e não pode entrar, com o motivo: as inválidas e
  // as que ferem um limite (as duas já estavam na prévia)
  doArquivo: ObraQueNaoEntra[];
  // as que o aparelho não conseguiu gravar. Ficam à parte porque o
  // conselho é outro: importar o mesmo arquivo de novo (o que já entrou
  // vira repetida e não entra duas vezes).
  falhas: ObraQueNaoEntra[];
};

export const juntarPorLinha = (...listas: readonly (readonly ObraQueNaoEntra[])[]) =>
  listas.flat().sort((a, b) => a.linha - b.linha);

export async function restaurar(
  importar: (
    obras: readonly ObraImportada[],
    aoAndar?: (feitas: number, total: number) => void
  ) => Promise<{ criadas: number; naoEntraram: number[] }>,
  previa: PreviaDoBackup,
  aoAndar?: (feitas: number, total: number) => void
): Promise<FimDaImportacao> {
  const r = await importar(
    previa.prontas.map((p) => p.obra),
    aoAndar
  );
  const falhas = r.naoEntraram
    .map((pos) => previa.prontas[pos])
    .filter((p): p is PreviaDoBackup["prontas"][number] => p !== undefined)
    .map((p) => ({
      linha: p.linha,
      nome: p.obra.name.slice(0, 80),
      motivo: "o aparelho não conseguiu gravar",
    }));
  return {
    criadas: r.criadas,
    duplicadas: previa.duplicadas,
    doArquivo: juntarPorLinha(previa.invalidas, previa.recusadas),
    falhas,
  };
}
