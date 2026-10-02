import type { Faixa } from "@/nucleo/volumes";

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
