import { TAG_ARQUIVO, estaArquivada, tagsVisiveis } from "@/nucleo/filtros";
import { lerTags, type Recusa } from "@/nucleo/limites";
import { ehPublicacao, type Publicacao } from "@/nucleo/publicacao";
import { tipoDe, type NomeDeTipo } from "@/nucleo/tipos";
import { deTexto, familiaDoMapa, normalizar, paraTexto, type Faixa } from "@/nucleo/volumes";

// ---------- editar a obra por inteiro (Passo 9h, ADR 0034) ----------
// As regras do formulário da web (`ObraForm.jsx`) que não moram numa
// biblioteca — por isso não há vetor, e o teste as cita uma a uma.

// ---------- trocar o tipo não carrega o campo do tipo anterior ----------
// O `escolherTipo` da web. Só sai o que pertencia ao tipo VELHO:
//
// - a temporada, quando o tipo novo nem a desenha — senão ela salvaria
//   escondida ("temporada 2" num filme);
// - o mapa, quando muda de FAMÍLIA (`familiaDoMapa`): série -> anime
//   continua temporada, mangá -> livro continua volume, o resto muda de
//   assunto;
// - o vínculo, sempre: ele aponta para uma linha do catálogo que tem tipo
//   próprio, e manteria a obra nova presa ao registro do mangá de mesmo nome.
//
// Nome, link, nota, tags, capa, total e capítulo ficam: quem troca de chip
// está corrigindo a mídia, não recomeçando o cadastro.
export type AoTrocarDeTipo = { temporada: boolean; volumes: boolean; vinculo: boolean };

export function aoTrocarDeTipo(de: NomeDeTipo, para: NomeDeTipo): AoTrocarDeTipo {
  if (de === para) return { temporada: false, volumes: false, vinculo: false };
  return {
    temporada: !tipoDe({ tipo: para }).temporadas,
    volumes: familiaDoMapa(para) !== familiaDoMapa(de),
    vinculo: true,
  };
}

// ---------- o link: o que se abre, e o nome que se mostra ----------
// A web põe o texto cru no `href`. Um link sem `https://` vira endereço
// RELATIVO ao site ("estanty.app/mangalivre.net/…") — 11 dos 30 links de
// produção não têm o esquema (01/10), e 9 deles nem são endereço. Aqui:
//
// - http(s) abre como está;
// - um domínio sem esquema ("mangadex.org/title/…") abre com https://;
// - o resto é texto ("Netflix", "a banca da esquina"): mostrado, e nunca
//   aberto — `Linking.openURL` com um esquema qualquer abriria outro app.
const DOMINIO = /^[a-z0-9-]+(\.[a-z0-9-]+)+(?::\d+)?(?:[/?#]|$)/i;

export function urlDoLink(link: string | null | undefined): string | null {
  const limpo = (link ?? "").trim();
  if (!limpo || /\s/.test(limpo)) return null;
  if (/^https?:\/\//i.test(limpo)) {
    try {
      new URL(limpo);
      return limpo;
    } catch {
      return null;
    }
  }
  return DOMINIO.test(limpo) ? `https://${limpo}` : null;
}

// O `hostOf` da web: o domínio sem "www.", ou "link" quando não há um.
export function hostDe(url: string | null | undefined): string {
  try {
    return new URL(url ?? "").hostname.replace(/^www\./, "") || "link";
  } catch {
    return "link";
  }
}

// ---------- os números do formulário ----------
// Vazio é "não sei" (null), como o `campo === "" ? null : Number(campo)` da
// web — e vírgula decimal vale, porque é o que o teclado brasileiro tem.
// Texto que não é número devolve NaN, e a conferência o recusa com a frase
// certa, em vez de ele virar zero em silêncio.
export function numeroDoCampo(texto: string): number | null {
  const limpo = texto.trim().replace(",", ".");
  if (limpo === "") return null;
  return Number(limpo);
}

// ---------- as tags que se gravam ----------
// A reservada do arquivo não aparece no campo e NÃO se perde ao salvar:
// quem edita as tags de uma obra arquivada não a desarquiva sem querer.
export function tagsParaGravar(obra: { tags: readonly string[] }, texto: string): string[] {
  const escritas = lerTags(texto).filter((t) => t !== TAG_ARQUIVO);
  return estaArquivada(obra) ? [...escritas, TAG_ARQUIVO] : escritas;
}

// ---------- o formulário, e o que ele vira ----------
// Cada campo é texto enquanto se digita (o mapa "1:1-4, 2:5" pela metade
// não pode brigar a cada tecla), e vira valor só ao salvar.
export type ObraEditavel = {
  name: string;
  tipo: NomeDeTipo;
  link: string | null;
  chapter: number;
  primeiroCapitulo: number | null;
  lastChapter: number | null;
  pubStatus: Publicacao | null;
  temporada: number | null;
  volumes: readonly Faixa[];
  coverUrl: string | null;
  tags: readonly string[];
  serie: string | null;
  midiaId: string | null;
};

export type Formulario = {
  tipo: NomeDeTipo;
  nome: string;
  link: string;
  capitulo: string;
  primeiro: string;
  total: string;
  pub: Publicacao | null;
  temporada: string;
  volumes: string;
  capa: string;
  tags: string;
  pasta: string;
  midiaId: string | null;
};

const textoDe = (n: number | null) => (n === null ? "" : String(n));

export function formularioDe(obra: ObraEditavel): Formulario {
  return {
    tipo: obra.tipo,
    nome: obra.name,
    link: obra.link ?? "",
    capitulo: String(obra.chapter),
    primeiro: textoDe(obra.primeiroCapitulo),
    total: textoDe(obra.lastChapter),
    pub: obra.pubStatus,
    temporada: textoDe(obra.temporada),
    volumes: paraTexto(normalizar(obra.volumes)),
    capa: obra.coverUrl ?? "",
    tags: tagsVisiveis(obra).join(", "),
    pasta: obra.serie ?? "",
    midiaId: obra.midiaId,
  };
}

export type CamposDoFormulario = Partial<
  Omit<ObraEditavel, "volumes" | "tags"> & { volumes: Faixa[]; tags: string[] }
>;

const igualMapa = (a: readonly Faixa[], b: readonly Faixa[]) =>
  JSON.stringify(normalizar(a)) === JSON.stringify(normalizar(b));

// ---------- só sobe o que mudou ----------
// O formulário da web grava a obra inteira; aqui vão só os campos que a
// pessoa mexeu. Uma edição feita em outro aparelho num campo que esta tela
// nem tocou não é sobrescrita pelo valor velho que ela abriu.
//
// Número ilegível é recusado com o campo, e não vira zero em silêncio.
//
// O campo que o tipo não desenha (o mapa de um filme importado de backup)
// é lido como está: esconder é decisão de tela, e apagar seria decisão
// sobre o dado de alguém — a regra da web. Quem limpa é a TROCA de tipo
// (`aoTrocarDeTipo`), onde a pessoa está olhando.
export function lerFormulario(
  obra: ObraEditavel,
  f: Formulario
): { campos: CamposDoFormulario } | { recusa: Recusa } {
  const campos: CamposDoFormulario = {};
  const numero = (texto: string, campo: Recusa["campo"]) => {
    const n = numeroDoCampo(texto);
    if (n !== null && !Number.isFinite(n)) {
      throw Object.assign(new Error("Isso não é um número."), { campo });
    }
    return n;
  };

  try {
    if (f.tipo !== obra.tipo) campos.tipo = f.tipo;
    if (f.nome.trim() !== obra.name) campos.name = f.nome.trim();
    const link = f.link.trim() || null;
    if (link !== (obra.link ?? null)) campos.link = link;

    const capitulo = numero(f.capitulo, "capitulo") ?? 0;
    if (capitulo !== obra.chapter) campos.chapter = capitulo;
    const primeiro = numero(f.primeiro, "capituloInicial");
    if (primeiro !== obra.primeiroCapitulo) campos.primeiroCapitulo = primeiro;
    const total = numero(f.total, "capituloFinal");
    if (total !== obra.lastChapter) campos.lastChapter = total;

    if (f.pub !== obra.pubStatus && ehPublicacao(f.pub)) campos.pubStatus = f.pub;

    const temporada = numero(f.temporada, "temporada");
    if (temporada !== obra.temporada) campos.temporada = temporada;

    const mapa = normalizar(deTexto(f.volumes));
    if (!igualMapa(mapa, obra.volumes)) campos.volumes = mapa;

    const capa = f.capa.trim() || null;
    if (capa !== (obra.coverUrl ?? null)) campos.coverUrl = capa;

    // A reservada volta sempre ao fim; a ordem dela sozinha não é mudança.
    const tags = tagsParaGravar(obra, f.tags);
    if (JSON.stringify([...tags].sort()) !== JSON.stringify([...obra.tags].sort())) {
      campos.tags = tags;
    }
    const pasta = f.pasta.trim() || null;
    if (pasta !== (obra.serie ?? null)) campos.serie = pasta;

    if (f.midiaId !== obra.midiaId) campos.midiaId = f.midiaId;
  } catch (erro) {
    const e = erro as { campo: Recusa["campo"]; message: string };
    return { recusa: { campo: e.campo, motivo: e.message } };
  }
  return { campos };
}
