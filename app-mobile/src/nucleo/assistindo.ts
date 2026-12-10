// ---------- o que está passando nos streamings (ADR 0076) ----------
// O módulo nativo entrega a sessão de mídia em bruto; aqui ela vira
// "qual app, qual série, qual episódio, em que ponto". Puro e testado com as
// chaves que cada app publicou de verdade, lidas pelo próprio módulo num
// Galaxy S25 Ultra (dez/2026):
//
//   Netflix   TITLE "Piloto" · DISPLAY_SUBTITLE "T1:E1 - Piloto"     sem a série
//   HBO Max   TITLE "Velhos Conhecidos" · DISPLAY_SUBTITLE "A Glória Eterna"
//                                                         sem temporada e número
//   Disney+   TITLE "Cavaleiro da Lua" · DISPLAY_SUBTITLE "T1:E2 Invoque o Traje"
//   Crunchyroll  TITLE "Gerente Oji e as coisas fofinhas" (o EPISÓDIO), MEDIA_ID
//                                              sem a série e sem o número
//
// Os quatro publicam DURATION.
//
// Filme (lido no mesmo aparelho): Netflix "Gigantes de aço", HBO Max "Duna"
// e Disney+ "Esqueceram de Mim" publicam só TITLE (e DISPLAY_TITLE) com a
// duração — sem o DISPLAY_SUBTITLE que todo episódio deles traz. É o que
// separa filme de episódio. O Crunchyroll publica o filme ("JUJUTSU KAISEN
// ZERO", MEDIA_ID "GJWU2382X") igual a um episódio, e o próprio catálogo
// dele trata o filme como "série de 1 episódio": lá o tipo fica em aberto.
//
// Ninguém publica tudo. Por isso cada campo pode faltar, e quem consome
// decide o que fazer com o que falta: o núcleo não inventa.

export const STREAMINGS = {
  "com.netflix.mediaclient": "netflix",
  "com.wbd.stream": "max",
  "com.disney.disneyplus": "disney",
  "com.crunchyroll.crunchyroid": "crunchyroll",
} as const;

export type Pacote = keyof typeof STREAMINGS;
export type Streaming = (typeof STREAMINGS)[Pacote];

export const PACOTES = Object.keys(STREAMINGS) as Pacote[];

export const NOME_DO_STREAMING: Record<Streaming, string> = {
  netflix: "Netflix",
  max: "HBO Max",
  disney: "Disney+",
  crunchyroll: "Crunchyroll",
};

// Como o módulo nativo entrega: os números do PlaybackState do Android e
// a metadata com as chaves dele (android.media.metadata.TITLE, ...).
export type SessaoBruta = {
  pacote: string;
  estado: number;
  posicaoMs: number;
  atualizadoEm: number;
  velocidade: number;
  agora: number;
  metadata: Record<string, string | number>;
};

export type Estado = "tocando" | "buscando" | "pausado" | "parado" | "carregando" | "outro";

export type Tipo = "episodio" | "filme";

export type Assistindo = {
  streaming: Streaming;
  estado: Estado;
  // null quando o app não deixa dizer (o Crunchyroll, sem número).
  tipo: Tipo | null;
  // o nome do filme, quando é filme; aí série e episódio ficam null.
  filme: string | null;
  serie: string | null;
  temporada: number | null;
  episodio: number | null;
  tituloDoEpisodio: string | null;
  posicaoMs: number | null;
  duracaoMs: number | null;
  // posição / duração, entre 0 e 1; null sem as duas.
  fracao: number | null;
  // o id do episódio no streaming (MEDIA_ID), quando publicado.
  idNoStreaming: string | null;
  velocidade: number;
  agoraMs: number;
  arteUri: string | null;
};

const CHAVE = (nome: string) => `android.media.metadata.${nome}`;

// Onde cada app pode pôr o nome da série, na ordem. Álbum e artista valem
// para todos (é onde um player costuma pôr a série, e nenhum dos quatro os
// usa hoje para outra coisa). O resto foi medido no aparelho, e muda de app
// para app: o TITLE é a série no Disney+, mas é o título do EPISÓDIO na
// Netflix, no HBO Max e no Crunchyroll — tomá-lo por série lá seria casar
// "Gerente Oji e as coisas fofinhas" com uma obra que não existe.
const COMUNS = ["ALBUM", "ALBUM_ARTIST", "ARTIST"];

// O que o módulo nativo junta à metadata, com o prefixo "estanty.": o que a
// sessão publica fora dela (título da fila, o item que toca na fila, extras
// com nome de série) e a notificação do player do próprio streaming. Vêm
// DEPOIS das chaves medidas: só valem quando a metadata não disse a série —
// o caso da Netflix e do Crunchyroll, que a deixam de fora dela.
export const PREFIXO_EXTRA = "estanty.";
const EXTRA = (nome: string) => `${PREFIXO_EXTRA}${nome}`;
const FONTES_EXTRAS = [
  "FILA_TITULO",
  "FILA_ITEM_SUBTITULO",
  "NOTIFICACAO_TITULO",
  "NOTIFICACAO_SUBTEXTO",
  "NOTIFICACAO_TEXTO",
].map(EXTRA);
const PREFIXO_EXTRAS_DA_SESSAO = EXTRA("EXTRA.");

const ORDEM_DA_SERIE: Record<Streaming, string[]> = {
  netflix: [...COMUNS.map(CHAVE), ...FONTES_EXTRAS],
  max: [...[...COMUNS, "DISPLAY_SUBTITLE"].map(CHAVE), ...FONTES_EXTRAS],
  disney: [...[...COMUNS, "TITLE", "DISPLAY_TITLE"].map(CHAVE), ...FONTES_EXTRAS],
  crunchyroll: [...COMUNS.map(CHAVE), ...FONTES_EXTRAS],
};

const NOMES_DE_APP = new Set([
  "netflix",
  "hbo max",
  "max",
  "disney+",
  "disney plus",
  "crunchyroll",
]);

// Textos de interface que uma notificação de player pode trazer no lugar do
// conteúdo ("Toque para voltar", "Reproduzindo", "Transmitindo para a TV").
// Nenhum é nome de série.
const TEXTO_DE_INTERFACE =
  /^(?:toque|tap|clique|click|deslize|swipe|abra|abrir|open|voltar|reproduzindo|em reprodu[cç][aã]o|tocando|playing|now playing|pausad[oa]|paused|em pausa|transmitindo|casting|conectad[oa]|connected|baixando|downloading|assistindo|watching|carregando|loading)(?:\s|$|[.:,!…])/i;

// Um nome de série cabe numa linha e não é longo como uma sinopse.
const MAX_NOME_DE_SERIE = 80;

// "T1:E3 - Título" (Netflix)
// "T1:E2 Invoque o Traje" (Disney+, sem o hífen)
const RE_T_E_TITULO = /^T(\d+)\s*:\s*E(\d+)(?:\s*[-–—:]\s*|\s+)(.+)$/i;
// "T1:E3", "T 6 Ep. 1", "S01E03", "Temporada 2, Episódio 5"
const RE_T_E = [
  /\bT\s*(\d+)\s*:?\s*E(?:p\.?|pis[oó]dio)?\s*(\d+)\b/i,
  /\bS(\d+)\s*:?\s*E(\d+)\b/i,
  /\btemporada\s+(\d+)\D{0,12}?epis[oó]dio\s+(\d+)\b/i,
];
// "T1", "S2", "Temporada 1", "Season 2": a temporada sozinha não é série.
const RE_SO_TEMPORADA = /^(?:[TS]\s*\d{1,2}|(?:temporada|season)\s*\d{1,2})$/i;
// "Episódio 11", "Ep. 4", "E11 - Título"
const RE_SO_EPISODIO = /^(?:epis[oó]dio|ep\.?|e)\s*(\d+)(?:\s*[-–—:]\s*(.+))?$/i;

type Partes = {
  temporada: number | null;
  episodio: number | null;
  titulo: string | null;
  usado: boolean;
};

const RE_MARCA_DE_EPISODIO = /(?:^|[\s:·|,–—-])(?:epis[oó]dio|ep\.?)\s*\d+/i;
const RE_E_NUMERO = /(?:^|[\s:·|,–—-])E\d{1,4}\b/;

// "Stranger Things: T1:E3 Título", "One Piece - E1071": o texto que vem ANTES
// da marca do episódio, quando há uma, é o nome da série que o app juntou.
function prefixoAntesDoEpisodio(texto: string): string | null {
  const t = texto.trim();
  // A marca que vem primeiro decide. "T1:E14 Casanova escarlate" começa
  // pela marca: não há série antes dela — o ":E14" de dentro não faz do
  // "T1" uma série (medido na Netflix, dez/2026).
  let inicio = -1;
  for (const re of [...RE_T_E, RE_MARCA_DE_EPISODIO, RE_E_NUMERO]) {
    const m = re.exec(t);
    if (m && (inicio < 0 || m.index < inicio)) inicio = m.index;
  }
  if (inicio <= 0) return null;
  const antes = t
    .slice(0, inicio)
    .replace(/[\s:·|,–—-]+$/u, "")
    .trim();
  return antes.length >= 2 ? antes : null;
}

function partesDoEpisodio(texto: string): Partes {
  const t = texto.trim();
  const completo = RE_T_E_TITULO.exec(t);
  if (completo) {
    return {
      temporada: Number(completo[1]),
      episodio: Number(completo[2]),
      titulo: completo[3]!.trim(),
      usado: true,
    };
  }
  for (const re of RE_T_E) {
    const m = re.exec(t);
    if (m) return { temporada: Number(m[1]), episodio: Number(m[2]), titulo: null, usado: true };
  }
  const so = RE_SO_EPISODIO.exec(t);
  if (so)
    return { temporada: null, episodio: Number(so[1]), titulo: so[2]?.trim() || null, usado: true };
  return { temporada: null, episodio: null, titulo: null, usado: false };
}

function estadoDe(codigo: number): Estado {
  switch (codigo) {
    case 3: // PLAYING
      return "tocando";
    case 4: // FAST_FORWARDING
    case 5: // REWINDING
      return "buscando";
    case 2: // PAUSED
      return "pausado";
    case 0: // NONE
    case 1: // STOPPED
      return "parado";
    case 6: // BUFFERING
    case 8: // CONNECTING
      return "carregando";
    default:
      return "outro";
  }
}

function velocidadeDe(velocidade: number): number {
  return Number.isFinite(velocidade) && velocidade > 0 ? velocidade : 1;
}

function arteHttpsDe(md: Record<string, string | number>): string | null {
  for (const nome of ["ART_URI", "ALBUM_ART_URI", "DISPLAY_ICON_URI"]) {
    const v = md[CHAVE(nome)];
    if (typeof v !== "string") continue;
    const limpo = v.trim();
    if (!limpo.startsWith("https://")) continue;
    try {
      const url = new URL(limpo);
      if (url.protocol === "https:" && url.hostname) return limpo;
    } catch {
      // ignora URI malformada
    }
  }
  return null;
}

// A posição publicada vale para o instante "atualizadoEm"; tocando, ela
// anda na velocidade publicada desde então. A Netflix só publica em cada
// evento (play, pausa, seek), então a conta é obrigatória, e não um
// refinamento. Posição negativa é "desconhecida" no Android (-1).
export function posicaoAgora(s: SessaoBruta, duracaoMs: number | null): number | null {
  if (!Number.isFinite(s.posicaoMs) || s.posicaoMs < 0) return null;
  let pos = s.posicaoMs;
  if (estadoDe(s.estado) === "tocando" && s.atualizadoEm > 0 && s.agora >= s.atualizadoEm) {
    pos += (s.agora - s.atualizadoEm) * velocidadeDe(s.velocidade);
  }
  if (duracaoMs !== null) pos = Math.min(pos, duracaoMs);
  return Math.max(0, Math.round(pos));
}

function textos(md: Record<string, string | number>): [string, string][] {
  return Object.entries(md).filter(
    (e): e is [string, string] => typeof e[1] === "string" && e[1].trim() !== ""
  );
}

export function interpretar(s: SessaoBruta): Assistindo | null {
  const streaming = (STREAMINGS as Record<string, Streaming | undefined>)[s.pacote];
  if (!streaming) return null;

  const md = s.metadata ?? {};
  const todos = textos(md);

  let temporada: number | null = null;
  let episodio: number | null = null;
  let tituloDoEpisodio: string | null = null;
  const queDizemEpisodio = new Set<string>();

  // Primeiro as chaves que o player publica, depois as extras (fila,
  // notificação): a notificação pode estar um episódio atrás (medido na
  // Netflix, dez/2026: no E15, ela ainda dizia "T1:E14 - Casanova
  // escarlate"). Em cada grupo, o texto mais completo (com temporada) antes.
  const ehExtra = (chave: string) => chave.startsWith(PREFIXO_EXTRA);
  const lidos = todos.map(([chave, v]) => ({ chave, v, p: partesDoEpisodio(v) }));
  lidos.sort(
    (a, b) =>
      Number(ehExtra(a.chave)) - Number(ehExtra(b.chave)) ||
      Number(b.p.temporada !== null) - Number(a.p.temporada !== null)
  );
  for (const { chave, p } of lidos) {
    if (!p.usado) continue;
    queDizemEpisodio.add(chave);
    temporada ??= p.temporada;
    episodio ??= p.episodio;
    tituloDoEpisodio ??= p.titulo;
  }

  // Filme ou episódio. Quem diz temporada ou número é episódio; nos três
  // que publicam o DISPLAY_SUBTITLE em todo episódio, a falta dele é filme.
  const textoDe = (nome: string) => {
    const v = md[CHAVE(nome)];
    return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
  };
  const tipo: Tipo | null =
    temporada !== null || episodio !== null
      ? "episodio"
      : streaming === "crunchyroll"
        ? null
        : textoDe("DISPLAY_SUBTITLE") !== null
          ? "episodio"
          : (textoDe("TITLE") ?? textoDe("DISPLAY_TITLE")) !== null
            ? "filme"
            : null;
  const filme = tipo === "filme" ? (textoDe("TITLE") ?? textoDe("DISPLAY_TITLE")) : null;

  // A série é o primeiro texto, na ordem, que não diz episódio, não é o
  // título do episódio e não é o nome do app. Nas fontes extras (fila,
  // notificação), também não pode ser o TITLE quando ele é o episódio, nem
  // texto de interface; e um texto como "Série: T1:E3 Título" dá a série
  // pelo que vem antes da marca do episódio.
  const tituloCru = textoDe("TITLE");
  const ehNomeDeApp = (v: string) => NOMES_DE_APP.has(v.trim().toLowerCase());
  const ehCandidato = (chave: string, v: string) =>
    !queDizemEpisodio.has(chave) && v.trim() !== tituloDoEpisodio && !ehNomeDeApp(v);
  const ehCandidatoExtra = (v: string) => {
    const t = v.trim();
    return (
      t.length >= 2 &&
      t.length <= MAX_NOME_DE_SERIE &&
      t !== tituloDoEpisodio &&
      !RE_SO_TEMPORADA.test(t) &&
      (streaming === "disney" || t !== tituloCru) &&
      !ehNomeDeApp(t) &&
      !TEXTO_DE_INTERFACE.test(t)
    );
  };
  // Uma fonte extra (a notificação, a fila) que diz OUTRO episódio é de um
  // episódio que já passou: nenhum texto dela serve de série — no E15 da
  // Netflix, o título da notificação era o do E14.
  const grupoDaFonte = (chave: string) => /^estanty\.(NOTIFICACAO|FILA)_/.exec(chave)?.[1] ?? null;
  const fontesVelhas = new Set<string>();
  for (const { chave, p } of lidos) {
    const grupo = grupoDaFonte(chave);
    if (grupo === null || !p.usado) continue;
    const outroEpisodio = p.episodio !== null && episodio !== null && p.episodio !== episodio;
    const outraTemporada = p.temporada !== null && temporada !== null && p.temporada !== temporada;
    if (outroEpisodio || outraTemporada) fontesVelhas.add(grupo);
  }
  const extrasDaSessao = Object.keys(md)
    .filter((k) => k.startsWith(PREFIXO_EXTRAS_DA_SESSAO))
    .sort();
  let serie: string | null = null;
  for (const chave of filme === null ? [...ORDEM_DA_SERIE[streaming], ...extrasDaSessao] : []) {
    const v = md[chave];
    if (typeof v !== "string" || v.trim() === "") continue;
    const grupo = grupoDaFonte(chave);
    if (grupo !== null && fontesVelhas.has(grupo)) continue;
    if (!chave.startsWith(PREFIXO_EXTRA)) {
      if (ehCandidato(chave, v)) {
        serie = v.trim();
        break;
      }
      continue;
    }
    const prefixo = prefixoAntesDoEpisodio(v);
    if (prefixo !== null) {
      if (ehCandidatoExtra(prefixo)) {
        serie = prefixo;
        break;
      }
      continue;
    }
    if (queDizemEpisodio.has(chave)) continue;
    if (ehCandidatoExtra(v)) {
      serie = v.trim();
      break;
    }
  }

  // Um TITLE que não é a série nem diz "Episódio N" é o título do episódio:
  // o HBO Max publica "Velhos Conhecidos" ali e a série no subtítulo; o
  // Crunchyroll, só o título. No Disney+ o TITLE é a série, e fica de fora.
  if (tituloDoEpisodio === null && filme === null) {
    const titulo = md[CHAVE("TITLE")];
    if (
      typeof titulo === "string" &&
      !queDizemEpisodio.has(CHAVE("TITLE")) &&
      titulo.trim() !== serie
    ) {
      tituloDoEpisodio = titulo.trim();
    }
  }

  // O id do episódio no próprio streaming, quando ele publica (o Crunchyroll
  // publica "GE00385447PTBR"; o HBO Max, vazio). Serve para casar depois.
  const idBruto = md[CHAVE("MEDIA_ID")];
  const idNoStreaming =
    typeof idBruto === "string" && idBruto.trim() !== "" ? idBruto.trim() : null;

  const duracaoBruta = md[CHAVE("DURATION")];
  const duracaoMs = typeof duracaoBruta === "number" && duracaoBruta > 0 ? duracaoBruta : null;
  const posicaoMs = posicaoAgora(s, duracaoMs);
  const fracao = posicaoMs !== null && duracaoMs !== null ? posicaoMs / duracaoMs : null;
  const velocidade = velocidadeDe(s.velocidade);
  const agoraMs = Number.isFinite(s.agora) && s.agora >= 0 ? Math.round(s.agora) : 0;
  const arteUri = arteHttpsDe(md);

  return {
    streaming,
    estado: estadoDe(s.estado),
    tipo,
    filme,
    serie,
    temporada,
    episodio,
    tituloDoEpisodio,
    posicaoMs,
    duracaoMs,
    fracao,
    idNoStreaming,
    velocidade,
    agoraMs,
    arteUri,
  };
}

// Mantém um relógio monotônico consistente com o `s.agora` (elapsedRealtime
// do Android), mesmo quando a lista de sessões fica vazia ao fechar o player.
export function criarRelogioMonotonico(lerJs: () => number = () => performance.now()) {
  let ancora: { nativo: number; js: number } | null = null;
  let ultimo = 0;
  return {
    agora(sessoes: readonly Pick<SessaoBruta, "agora">[]): number {
      const jsAgora = lerJs();
      let maiorNativo = -1;
      for (const s of sessoes) {
        if (Number.isFinite(s.agora) && s.agora > maiorNativo) maiorNativo = s.agora;
      }
      let instante: number;
      if (maiorNativo >= 0) {
        ancora = { nativo: maiorNativo, js: jsAgora };
        instante = Math.round(maiorNativo);
      } else if (ancora) {
        instante = Math.round(ancora.nativo + Math.max(0, jsAgora - ancora.js));
      } else {
        instante = Math.max(0, Math.round(jsAgora));
      }
      ultimo = Math.max(ultimo, instante);
      return ultimo;
    },
  };
}

// "T1:E3", "E11", "" — para a tela.
export function rotuloDoEpisodio(a: Pick<Assistindo, "temporada" | "episodio">): string {
  if (a.episodio === null) return "";
  return a.temporada === null ? `E${a.episodio}` : `T${a.temporada}:E${a.episodio}`;
}

// "1:02:05" ou "12:05".
export function relogio(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const dd = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${dd(m)}:${dd(s)}` : `${m}:${dd(s)}`;
}
