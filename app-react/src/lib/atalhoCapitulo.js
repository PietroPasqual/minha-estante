import { estaArquivada } from "./arquivo";
import { normalizar } from "./helpers";

// ---------- o atalho do capítulo (a extensão do navegador) ----------
// A extensão não sabe nada da estante: ela abre
// `/?atualizar=<título da aba>` e quem entende o título é o site. Assim
// a regra mora num lugar só, testada aqui, e melhorar a leitura de um
// site de leitura novo é um deploy — e não uma versão nova nas três
// lojas de extensão.
//
// O mesmo endereço serve ao "Onde parei no mangá?": o link de cada obra
// já leva o capítulo certo em `&cap=`.

// O tamanho de um título de aba que ainda faz sentido. Mais que isso é
// lixo colado na URL, e não vale o trabalho de comparar.
const TITULO_MAXIMO = 200;
const CAPITULO_MAXIMO = 100_000;

// "Chapter 187", "Capítulo 187", "Cap. 187", "Ch.187", "Episódio 12",
// "Episode 12", "Ep 12", "#187". A palavra vem antes do número.
const MARCA =
  /(?:^|[\s\-–—|:([])(?:cap[ií]tulos?|caps?\.?|chapters?|chap\.?|ch\.?|epis[oó]dios?|episodes?|eps?\.?|#)\s*(\d{1,6}(?:[.,]\d{1,2})?)\b/i;

// O que os sites põem antes do nome ("Read One Piece…", "Assistir…").
const PREFIXOS = /^(?:read|ler|leia|watch|assistir|assista|ver)\s+/i;

// O que costuma vir depois do nome e não é o nome: o site e a temporada
// ("— MangaDex", "| Crunchyroll", "Season 2", "Temporada 2", "T2").
const SEPARADORES = /\s+[|–—-]\s+.*$/;
const TEMPORADA = /\s+(?:season|temporada|t)\s*\d+\s*$/i;
// "Vinland Saga Vol. 3 Ch. 25": o volume fica entre o nome e o capítulo.
const VOLUME = /(?:^|\s+)vol(?:ume)?\.?\s*\d+\s*$/i;
const PONTA = /[\s\-–—|:,([]+$/;

const limparTitulo = (s) =>
  s
    .replace(PREFIXOS, "")
    .replace(PONTA, "")
    .replace(VOLUME, "")
    .replace(PONTA, "")
    .replace(SEPARADORES, "")
    .replace(TEMPORADA, "")
    .replace(/\s+online$/i, "")
    .trim();

const numero = (texto) => {
  const n = Number(String(texto).replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n <= CAPITULO_MAXIMO ? n : null;
};

// O título de uma aba de leitura vira { titulo, cap }. Sem número achado,
// `cap` é null e a tela pede o número; o título vem do mesmo jeito.
//
// O nome costuma vir antes do capítulo ("Vinland Saga Chapter 187"), mas
// há leitor que põe o capítulo primeiro ("Ch. 187 - Vinland Saga -
// MangaDex"). Sem nome antes da marca, o nome é o que vem depois dela.
export function lerTituloDaAba(texto) {
  const bruto = String(texto || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, TITULO_MAXIMO);
  if (!bruto) return { titulo: "", cap: null };
  const m = bruto.match(MARCA);
  if (!m) return { titulo: limparTitulo(bruto), cap: null };
  const antes = limparTitulo(bruto.slice(0, m.index));
  const depois = () =>
    limparTitulo(bruto.slice(m.index + m[0].length).replace(/^[\s\-–—|:)\]]+/, ""));
  return { titulo: antes || depois(), cap: numero(m[1]) };
}

// ---------- o endereço ----------
// `?atualizar=` é o título (cru, como a extensão o leu, ou já limpo,
// como o "Onde parei" o manda) e `&cap=`, quando vem, vence o número que
// estiver no título: é a escolha explícita de quem montou o link.
export function lerAtalho(search) {
  const p = new URLSearchParams(search || "");
  if (!p.has("atualizar")) return null;
  const lido = lerTituloDaAba(p.get("atualizar"));
  const explicito = p.has("cap") ? numero(p.get("cap")) : null;
  if (!lido.titulo) return null;
  return { titulo: lido.titulo, cap: explicito ?? lido.cap };
}

// A URL sem o atalho: depois de usado ele sai do endereço, para que
// recarregar a página não reabra a pergunta.
export function semAtalho(search) {
  const p = new URLSearchParams(search || "");
  p.delete("atualizar");
  p.delete("cap");
  const texto = p.toString();
  return texto ? `?${texto}` : "";
}

// ---------- qual obra da estante é essa ----------
// Nome igual vence; depois, um nome dentro do outro ("Vinland Saga" e
// "Vinland Saga (Deluxe)"); depois, a parte das palavras em comum. Uma
// palavra só em comum não basta ("The", "Kaisen"): o atalho pergunta
// antes de gravar, mas uma lista cheia de palpites ruins esconde o certo.
const palavras = (s) => new Set(s.split(" ").filter((p) => p.length > 1));

function pontuar(nomeObra, alvo) {
  const a = normalizar(nomeObra);
  if (!a || !alvo) return 0;
  if (a === alvo) return 1;
  // Contido, mas só se for boa parte do outro: "Kaisen" está dentro de
  // "Jujutsu Kaisen" e não é ele.
  const menor = Math.min(a.length, alvo.length);
  const maior = Math.max(a.length, alvo.length);
  if ((a.includes(alvo) || alvo.includes(a)) && menor / maior >= 0.5) {
    return 0.6 + 0.3 * (menor / maior);
  }
  const pa = palavras(a);
  const pb = palavras(alvo);
  if (!pa.size || !pb.size) return 0;
  let comuns = 0;
  for (const p of pa) if (pb.has(p)) comuns += 1;
  if (comuns < 2) return 0;
  return 0.5 * (comuns / Math.max(pa.size, pb.size));
}

// As obras que podem ser a do título, da mais provável para a menos.
// Arquivadas ficam de fora: são as que a pessoa tirou da estante.
export function candidatasDoAtalho(obras, titulo, limite = 5) {
  const alvo = normalizar(titulo);
  return (obras || [])
    .filter((o) => !estaArquivada(o))
    .map((obra) => ({ obra, nota: pontuar(obra.name, alvo) }))
    .filter((c) => c.nota > 0)
    .sort((x, y) => y.nota - x.nota)
    .slice(0, limite)
    .map((c) => c.obra);
}
