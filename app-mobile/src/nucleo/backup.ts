import type { ObraImportada } from "@/nucleo/importar";
import {
  conferirCapitulo,
  conferirLink,
  conferirNome,
  conferirNota,
  conferirPasta,
  conferirTags,
  conferirTemporada,
  conferirVolumes,
} from "@/nucleo/limites";
import { ehPublicacao } from "@/nucleo/publicacao";
import { LIMITE_RESENHA } from "@/nucleo/resenha";
import {
  NOMES_DE_TIPO,
  ORDEM_DOS_STATUS,
  type NomeDeStatus,
  type NomeDeTipo,
} from "@/nucleo/tipos";
import { normalizar as normalizarMapa, type Faixa } from "@/nucleo/volumes";

// ---------- o arquivo de backup da estante (Passo 12f, ADR 0042) ----------
// O mesmo arquivo da web (`lib/backup.js` + `exportarObras`), conferido por
// vetor (`gerar-backup.mjs`): exportado no celular, ele entra pela
// importação da web — e o da web, um dia, pela do app.
//
// O que uma obra leva é uma lista de ACEITE, na ordem da web. Ficam de fora
// o que é do servidor (id, dono, datas, `midia_id`) e a MARCA de publicar a
// anotação: o texto vai, mas reimportado ele nasce privado — publicar é uma
// decisão que se toma de novo, e não uma que viaja num arquivo.
export const CAMPOS_DA_OBRA = [
  "name",
  "link",
  "chapter",
  "status",
  "favorite",
  "rating",
  "cover_url",
  "tags",
  "last_chapter",
  "first_chapter",
  "serie",
  "pub_status",
  "tipo",
  "temporada",
  "volumes",
  "releituras",
  "finalizacoes",
  "resenha",
  "resenha_spoiler",
  "notes",
] as const;

// A versão que a web escreve e a maior que ela lê.
export const VERSAO = 1;
// O limite que a importação da web aceita (20 MB).
export const TAMANHO_MAX = 20 * 1024 * 1024;

export type ObraDoBackup = {
  name: string;
  link: string | null;
  chapter: number;
  status: string;
  favorite: boolean;
  rating: number | null;
  coverUrl: string | null;
  tags: readonly string[];
  lastChapter: number | null;
  primeiroCapitulo: number | null;
  serie: string | null;
  pubStatus: string | null;
  tipo: string;
  temporada: number | null;
  volumes: readonly Faixa[];
  releituras: readonly string[];
  finalizacoes: readonly string[];
  resenha: string | null;
  resenhaSpoiler: boolean;
  nota: string | null;
};

export type LinhaDoBackup = Record<(typeof CAMPOS_DA_OBRA)[number], unknown>;

// A obra do aparelho com os nomes do banco. Mapa de volumes vazio é "sem
// mapa" — no banco, `null`.
export function obraParaBackup(o: ObraDoBackup): LinhaDoBackup {
  return {
    name: o.name,
    link: o.link,
    chapter: o.chapter,
    status: o.status,
    favorite: o.favorite,
    rating: o.rating,
    cover_url: o.coverUrl,
    tags: [...o.tags],
    last_chapter: o.lastChapter,
    first_chapter: o.primeiroCapitulo,
    serie: o.serie,
    pub_status: o.pubStatus,
    tipo: o.tipo,
    temporada: o.temporada,
    volumes: o.volumes.length ? o.volumes.map((f) => ({ v: f.v, de: f.de, ate: f.ate })) : null,
    releituras: [...o.releituras],
    finalizacoes: [...o.finalizacoes],
    resenha: o.resenha,
    resenha_spoiler: o.resenhaSpoiler,
    notes: o.nota,
  };
}

export type Backup = {
  app: "Estanty";
  versao: number;
  exportado_em: string;
  total: number;
  obras: LinhaDoBackup[];
};

// Estante vazia não vira arquivo: "Nada para exportar ainda.", como na web.
export class NadaParaExportar extends Error {
  constructor() {
    super("Nada para exportar ainda.");
    this.name = "NadaParaExportar";
  }
}

export function montarBackup(obras: readonly ObraDoBackup[], agora: Date): Backup {
  if (!obras.length) throw new NadaParaExportar();
  return {
    app: "Estanty",
    versao: VERSAO,
    exportado_em: agora.toISOString(),
    total: obras.length,
    obras: obras.map(obraParaBackup),
  };
}

// O nome da web: a data em UTC (`toISOString`), como no arquivo dela.
export const nomeDoBackup = (agora: Date) => `estanty-${agora.toISOString().slice(0, 10)}.json`;

// O texto do arquivo: indentado como o da web, para quem abre e lê.
export const textoDoBackup = (b: Backup) => JSON.stringify(b, null, 2);

// ---------- importar um backup (Passo 12g, ADR 0043) ----------
// Porte das regras de `lib/backup.js`, conferido pelo mesmo vetor: o que
// há de errado com o arquivo e com cada obra, a partilha em novas,
// repetidas e com problema, e as frases do fim. As mensagens são as da
// web, palavra por palavra: quem lê é uma pessoa tentando entender por que
// o backup dela não entra.
export function problemaNoTamanho(tamanho: unknown): string | null {
  if (!((tamanho as number) > TAMANHO_MAX)) return null;
  return `Arquivo grande demais (${Math.round((tamanho as number) / 1048576)} MB; o limite é ${TAMANHO_MAX / 1048576} MB).`;
}

export function problemaNoArquivo(dados: unknown, tamanho: unknown): string | null {
  const grande = problemaNoTamanho(tamanho);
  if (grande) return grande;
  // A forma antiga era um array solto, e continua entrando.
  if (Array.isArray(dados)) return null;
  if (!dados || typeof dados !== "object") return "Arquivo não é um backup do Estanty.";
  const d = dados as { obras?: unknown; versao?: unknown };
  if (!Array.isArray(d.obras)) return "Arquivo sem a lista de obras.";
  // Arquivo mais NOVO não é lido: adivinhar é pior do que recusar.
  if (d.versao != null && !(Number(d.versao) <= VERSAO)) {
    return `Arquivo de uma versão mais nova (${String(d.versao)}) do que este app entende (${VERSAO}).`;
  }
  return null;
}

export const listaDoArquivo = (dados: unknown): unknown[] =>
  Array.isArray(dados) ? dados : ((dados as { obras: unknown[] }).obras ?? []);

export function problemaNaObra(obra: unknown): string | null {
  if (!obra || typeof obra !== "object" || Array.isArray(obra)) return "não é uma obra";
  const o = obra as Record<string, unknown>;
  const nome = typeof o.name === "string" ? o.name.trim() : "";
  if (!nome) return "sem nome";
  if (nome.length > 300) return "nome longo demais";
  if (o.chapter != null && !Number.isFinite(Number(o.chapter))) return "capítulo não é número";
  if (o.tags != null && !Array.isArray(o.tags)) return "etiquetas em formato errado";
  // `includes`, e não `in`: "toString" não é status.
  if (o.status != null && !(ORDEM_DOS_STATUS as readonly unknown[]).includes(o.status)) {
    return `status desconhecido (${String(o.status).slice(0, 30)})`;
  }
  return null;
}

// Só os campos conhecidos, na ordem da lista: um campo estranho no arquivo
// não chega à gravação.
export function limparObra(obra: unknown): Partial<LinhaDoBackup> {
  const limpa: Partial<LinhaDoBackup> = {};
  if (!obra || typeof obra !== "object") return limpa;
  for (const campo of CAMPOS_DA_OBRA) {
    if (Object.prototype.hasOwnProperty.call(obra, campo)) {
      limpa[campo] = (obra as Record<string, unknown>)[campo];
    }
  }
  return limpa;
}

export type ObraValida = { linha: number; obra: Partial<LinhaDoBackup> };
export type ObraQueNaoEntra = { linha: number; nome: string; motivo: string };

const nomeLegivel = (o: unknown) => {
  const n =
    o && typeof o === "object" && typeof (o as { name?: unknown }).name === "string"
      ? ((o as { name: string }).name as string).trim()
      : "";
  return n ? n.slice(0, 80) : "(sem nome)";
};

// A partilha ANTES de qualquer gravação. A duplicata é pelo nome (o backup
// não carrega id), e duas linhas iguais dentro do arquivo também são.
export function repartir(
  lista: readonly unknown[] | null | undefined,
  obrasAtuais: readonly { name?: unknown }[] | null | undefined
): { validas: ObraValida[]; duplicadas: number; invalidas: ObraQueNaoEntra[] } {
  const existentes = new Set(
    (obrasAtuais ?? []).map((o) =>
      String((o && o.name) || "")
        .toLowerCase()
        .trim()
    )
  );
  const validas: ObraValida[] = [];
  const invalidas: ObraQueNaoEntra[] = [];
  let duplicadas = 0;
  const jaVistas = new Set<string>();
  (lista ?? []).forEach((bruta, i) => {
    const motivo = problemaNaObra(bruta);
    if (motivo) {
      invalidas.push({ linha: i + 1, nome: nomeLegivel(bruta), motivo });
      return;
    }
    const chave = (bruta as { name: string }).name.toLowerCase().trim();
    if (existentes.has(chave) || jaVistas.has(chave)) {
      duplicadas++;
      return;
    }
    jaVistas.add(chave);
    validas.push({ linha: i + 1, obra: limparObra(bruta) });
  });
  return { validas, duplicadas, invalidas };
}

// O que deu ERRADO vem primeiro.
export function resumo({
  criadas = 0,
  duplicadas = 0,
  invalidas = 0,
  falhas = 0,
}: {
  criadas?: number;
  duplicadas?: number;
  invalidas?: number;
  falhas?: number;
}): string {
  const problemas = invalidas + falhas;
  const partes: string[] = [];
  if (problemas) partes.push(`${problemas} não ${problemas === 1 ? "entrou" : "entraram"}`);
  if (criadas) partes.push(`${criadas} ${criadas === 1 ? "importada" : "importadas"}`);
  if (duplicadas) partes.push(`${duplicadas} já ${duplicadas === 1 ? "estava" : "estavam"} aqui`);
  if (!partes.length) return "O arquivo não tinha obra nenhuma.";
  return partes.join(", ") + ".";
}

export function relatorio(
  {
    invalidas = [],
    falhas = [],
  }: { invalidas?: readonly ObraQueNaoEntra[]; falhas?: readonly ObraQueNaoEntra[] },
  quando = new Date()
): string {
  const linhas = [
    "Relatório de importação — Estanty",
    quando.toISOString(),
    "",
    `Não entraram: ${invalidas.length + falhas.length}`,
    "",
  ];
  if (invalidas.length) {
    linhas.push("--- o arquivo trouxe assim ---");
    for (const i of invalidas) linhas.push(`linha ${i.linha}: ${i.nome} — ${i.motivo}`);
    linhas.push("");
  }
  if (falhas.length) {
    linhas.push("--- o servidor recusou ---");
    for (const f of falhas) linhas.push(`linha ${f.linha}: ${f.nome} — ${f.motivo}`);
  }
  return linhas.join("\n");
}

// ---------- a linha do arquivo vira a obra do aparelho ----------
// Daqui para baixo é do app. Na web, o que passa do `repartir` vai direto
// ao `insert`, e o BANCO recusa o que fere um limite — a obra vira "falha"
// depois de tentar. No app a gravação é local e sobe pela fila, onde uma
// recusa do banco viraria quarentena silenciosa (ADR 0035). Então os
// mesmos limites são conferidos ANTES, e a obra que não passa aparece na
// PRÉVIA, com o motivo, junto das inválidas — a pessoa vê o que não vai
// entrar antes de mandar.
export type Conversao = { obra: ObraImportada } | { motivo: string };

const numeroOuNulo = (v: unknown): number | null | undefined => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

const listaDeDatas = (v: unknown, qual: string): string[] | string => {
  if (v === null || v === undefined) return [];
  if (!Array.isArray(v) || v.some((d) => typeof d !== "string")) return `${qual} em formato errado`;
  if (v.length > 100) return `${qual}: mais de 100`;
  return v as string[];
};

const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

export function paraImportada(l: Partial<LinhaDoBackup>): Conversao {
  const tipo = l.tipo ?? "manga";
  if (typeof tipo !== "string" || !(NOMES_DE_TIPO as readonly string[]).includes(tipo)) {
    return { motivo: `tipo desconhecido (${String(tipo).slice(0, 30)})` };
  }
  const chapter = numeroOuNulo(l.chapter) ?? 0;
  const lastChapter = numeroOuNulo(l.last_chapter);
  if (lastChapter === undefined) return { motivo: "capítulo final não é número" };
  const primeiroCapitulo = numeroOuNulo(l.first_chapter);
  if (primeiroCapitulo === undefined) return { motivo: "capítulo inicial não é número" };
  const rating = numeroOuNulo(l.rating);
  if (rating === undefined) return { motivo: "nota não é número" };
  const temporada = numeroOuNulo(l.temporada);
  if (temporada === undefined) return { motivo: "temporada não é número" };
  const tags = Array.isArray(l.tags)
    ? l.tags.filter((t): t is string => typeof t === "string")
    : [];
  const releituras = listaDeDatas(l.releituras, "releituras");
  if (typeof releituras === "string") return { motivo: releituras };
  const finalizacoes = listaDeDatas(l.finalizacoes, "finalizações");
  if (typeof finalizacoes === "string") return { motivo: finalizacoes };
  if (l.volumes != null && !Array.isArray(l.volumes))
    return { motivo: "volumes em formato errado" };
  const volumes = normalizarMapa(Array.isArray(l.volumes) ? l.volumes : []);
  const link = texto(l.link);
  const serie = texto(l.serie);
  const resenha = texto(l.resenha);

  const recusa =
    conferirNome(String(l.name)) ??
    conferirCapitulo(chapter) ??
    (lastChapter === null ? null : conferirCapitulo(lastChapter, "capituloFinal")) ??
    (primeiroCapitulo === null ? null : conferirCapitulo(primeiroCapitulo, "capituloInicial")) ??
    conferirTags(tags) ??
    conferirNota(rating) ??
    conferirTemporada(temporada) ??
    conferirVolumes(volumes) ??
    (link ? conferirLink(link) : null) ??
    (serie ? conferirPasta(serie) : null);
  if (recusa) return { motivo: recusa.motivo };
  if (resenha && resenha.length > LIMITE_RESENHA) {
    return { motivo: `a resenha passa de ${LIMITE_RESENHA} caracteres` };
  }

  const nota = texto(l.notes);
  return {
    obra: {
      name: String(l.name).trim(),
      tipo: tipo as NomeDeTipo,
      chapter,
      status: (l.status ?? "lendo") as NomeDeStatus,
      lastChapter,
      tags,
      ...(rating !== null ? { rating } : {}),
      ...(typeof l.cover_url === "string" && l.cover_url ? { coverUrl: l.cover_url } : {}),
      ...(ehPublicacao(l.pub_status) ? { pubStatus: l.pub_status } : {}),
      ...(nota ? { nota } : {}),
      ...(link ? { link } : {}),
      favorite: l.favorite === true,
      primeiroCapitulo,
      ...(serie ? { serie } : {}),
      temporada,
      volumes,
      releituras,
      finalizacoes,
      ...(resenha ? { resenha } : {}),
      resenhaSpoiler: l.resenha_spoiler === true,
    },
  };
}

// ---------- a prévia ----------
// O que a web faz de uma vez, aqui em duas etapas: a pessoa vê, e só então
// manda. `recusadas` são as que passaram pelo arquivo mas ferem um limite
// do banco; na web elas seriam "falhas" depois de tentar.
export type PreviaDoBackup = {
  prontas: { linha: number; obra: ObraImportada }[];
  duplicadas: number;
  invalidas: ObraQueNaoEntra[];
  recusadas: ObraQueNaoEntra[];
};

export function previaDoBackup(
  dados: unknown,
  obrasAtuais: readonly { name?: unknown }[]
): PreviaDoBackup {
  const { validas, duplicadas, invalidas } = repartir(listaDoArquivo(dados), obrasAtuais);
  const prontas: PreviaDoBackup["prontas"] = [];
  const recusadas: ObraQueNaoEntra[] = [];
  for (const { linha, obra } of validas) {
    const c = paraImportada(obra);
    if ("obra" in c) prontas.push({ linha, obra: c.obra });
    else recusadas.push({ linha, nome: nomeLegivel(obra), motivo: c.motivo });
  }
  return { prontas, duplicadas, invalidas, recusadas };
}
