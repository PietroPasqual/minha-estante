import {
  TAMANHO_MAXIMO,
  TIPOS_DE_CAPA,
  caminhoDoEnvio,
  problemaNaImagem,
  type ImagemEscolhida,
} from "@/nucleo/imagem";

// ---------- foto, banner e capa pelo aparelho ----------
// A ordem é a do `avatarService` da web, e existe pelo mesmo motivo: o arquivo
// (Storage) e a URL (tabela `perfis`) não são uma transação.
//
//   1. envia o arquivo novo;
//   2. grava a URL no perfil — se falhar, o arquivo novo sai e a foto antiga
//      continua;
//   3. SÓ AGORA apaga os arquivos antigos da pasta.
//
// Apagar antes de gravar deixaria o perfil apontando para um arquivo que não
// existe mais.
export type Balde = "avatars" | "banners" | "capas";
export type CampoDeFoto = "avatar_url" | "banner_url";

export type ClienteDeFotos = {
  lerBytes(uri: string): Promise<ArrayBuffer>;
  enviar(
    balde: Balde,
    caminho: string,
    bytes: ArrayBuffer,
    tipo: string
  ): Promise<{ error: unknown }>;
  urlPublica(balde: Balde, caminho: string): string;
  listar(balde: Balde, pasta: string): Promise<string[]>;
  remover(balde: Balde, caminhos: string[]): Promise<unknown>;
  gravar(
    userId: string,
    campo: CampoDeFoto,
    url: string | null
  ): Promise<{ error: { code?: string } | null; data: unknown }>;
};

export type ResultadoDaFoto =
  { estado: "ok"; url: string | null } | { estado: "erro"; mensagem: string };

const BALDE_DO: Record<CampoDeFoto, Balde> = { avatar_url: "avatars", banner_url: "banners" };
const OBJETO: Record<CampoDeFoto, string> = { avatar_url: "a foto", banner_url: "o banner" };

async function limparAntigos(c: ClienteDeFotos, balde: Balde, userId: string, manter: string) {
  // Oportunista, como na web: a troca já deu certo, e a faxina falhar não
  // pode virar erro na cara de quem trocou.
  try {
    const nomes = await c.listar(balde, userId);
    const velhos = nomes.filter((n) => n !== manter).map((n) => `${userId}/${n}`);
    if (velhos.length) await c.remover(balde, velhos);
  } catch {
    // fica para a próxima troca
  }
}

async function lerEEnviar(
  c: ClienteDeFotos,
  balde: Balde,
  userId: string,
  img: ImagemEscolhida,
  tipos: string[],
  oQue: string
): Promise<{ caminho: string; url: string } | string> {
  const problema = problemaNaImagem(img.tipo, img.tamanho, tipos);
  if (problema) return problema;
  let bytes: ArrayBuffer;
  try {
    bytes = await c.lerBytes(img.uri);
  } catch {
    return "Não deu para ler a imagem escolhida.";
  }
  // O tamanho que o seletor informa pode faltar: o dos bytes é o que vale.
  if (bytes.byteLength > TAMANHO_MAXIMO) return "Imagem muito grande (máx. 5 MB).";
  const caminho = caminhoDoEnvio(userId, img.tipo);
  try {
    const { error } = await c.enviar(balde, caminho, bytes, img.tipo.toLowerCase());
    if (error) return `Não foi possível enviar ${oQue}. Confira a internet e tente de novo.`;
  } catch {
    return `Não foi possível enviar ${oQue}. Confira a internet e tente de novo.`;
  }
  return { caminho, url: c.urlPublica(balde, caminho) };
}

export async function trocarFoto(
  c: ClienteDeFotos,
  campo: CampoDeFoto,
  userId: string,
  img: ImagemEscolhida
): Promise<ResultadoDaFoto> {
  const balde = BALDE_DO[campo];
  const oQue = OBJETO[campo];
  const enviado = await lerEEnviar(
    c,
    balde,
    userId,
    img,
    ["image/jpeg", "image/png", "image/webp"],
    oQue
  );
  if (typeof enviado === "string") return { estado: "erro", mensagem: enviado };

  let gravou = false;
  try {
    const r = await c.gravar(userId, campo, enviado.url);
    gravou = !r.error && Boolean(r.data);
  } catch {
    gravou = false;
  }
  if (!gravou) {
    try {
      await c.remover(balde, [enviado.caminho]);
    } catch {
      // a faxina da próxima troca pega
    }
    return {
      estado: "erro",
      mensagem: `Não foi possível salvar ${oQue}. A anterior continua no seu perfil.`,
    };
  }
  await limparAntigos(c, balde, userId, enviado.caminho.split("/").pop() ?? "");
  return { estado: "ok", url: enviado.url };
}

// Tirar: o perfil deixa de apontar primeiro, e só então a pasta esvazia.
export async function tirarFoto(
  c: ClienteDeFotos,
  campo: CampoDeFoto,
  userId: string
): Promise<ResultadoDaFoto> {
  try {
    const r = await c.gravar(userId, campo, null);
    if (r.error || !r.data) throw new Error("recusado");
  } catch {
    return {
      estado: "erro",
      mensagem: `Não foi possível tirar ${OBJETO[campo]}. Confira a internet e tente de novo.`,
    };
  }
  await limparAntigos(c, BALDE_DO[campo], userId, "");
  return { estado: "ok", url: null };
}

// A capa de uma obra NÃO é apagada ao ser trocada (um amigo que usou
// "Adicionar" aponta para o mesmo arquivo — ver capaService da web): só sobe e
// devolve a URL, que o formulário da obra guarda como qualquer outra.
export async function enviarCapaDaObra(
  c: ClienteDeFotos,
  userId: string,
  img: ImagemEscolhida
): Promise<ResultadoDaFoto> {
  const enviado = await lerEEnviar(c, "capas", userId, img, TIPOS_DE_CAPA, "a capa");
  return typeof enviado === "string"
    ? { estado: "erro", mensagem: enviado }
    : { estado: "ok", url: enviado.url };
}
