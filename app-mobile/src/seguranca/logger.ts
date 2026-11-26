export const REDIGIDO = "[redigido]";

// `notes` e `texto` entraram no Passo 9c (ADR 0029): a anotação privada
// viaja na fila como `notes` (o nome que a web usa) e desce de
// `obras_notas` como `texto`. Uma falha de sync que registrasse a operação
// levaria o texto para o log (regra 7).
//
// `share` entrou no Passo 9j (ADR 0036): o `share_id` de `perfis_share` é
// credencial — quem o tem abre a estante sem login —, e o `scrub.js` da
// web já o trata como o pior item da lista.
const CHAVES_PROIBIDAS =
  /(token|senha|password|authorization|apikey|api_key|anon|jwt|secret|refresh|access|email|e_mail|mensagem|conteudo|corpo|anotacao|resenha|nota_privada|notes|texto|bio|share)/i;

const JWT = /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\b/g;
const EMAIL = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const BEARER = /\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi;
// O token também anda dentro do endereço: `?share=` (a estante) e `?lista=`
// (a pasta publicada) — os dois do `PORTAS_PUBLICAS` da web.
const LINK_PUBLICO = /([?&](?:share|lista)=)[^&#\s]+/gi;

const PROFUNDIDADE_MAXIMA = 6;

export function redigirTexto(valor: string): string {
  return valor
    .replace(JWT, REDIGIDO)
    .replace(BEARER, REDIGIDO)
    .replace(EMAIL, REDIGIDO)
    .replace(LINK_PUBLICO, `$1${REDIGIDO}`);
}

export function redigir(valor: unknown, profundidade = 0): unknown {
  if (profundidade > PROFUNDIDADE_MAXIMA) return REDIGIDO;
  if (typeof valor === "string") return redigirTexto(valor);
  if (valor === null || typeof valor !== "object") return valor;
  if (Array.isArray(valor)) return valor.map((item) => redigir(item, profundidade + 1));
  if (valor instanceof Error) {
    return { nome: valor.name, mensagem: redigirTexto(valor.message) };
  }

  const saida: Record<string, unknown> = {};
  for (const [chave, dentro] of Object.entries(valor as Record<string, unknown>)) {
    saida[chave] = CHAVES_PROIBIDAS.test(chave) ? REDIGIDO : redigir(dentro, profundidade + 1);
  }
  return saida;
}

export type Nivel = "info" | "aviso" | "erro";

type Saida = (nivel: Nivel, mensagem: string, dados?: unknown) => void;

const saidaPadrao: Saida = (nivel, mensagem, dados) => {
  const linha = `[estanty] ${mensagem}`;
  if (nivel === "erro") console.error(linha, dados ?? "");
  else if (nivel === "aviso") console.warn(linha, dados ?? "");
  else console.log(linha, dados ?? "");
};

let saida = saidaPadrao;

export function definirSaida(nova: Saida | null): void {
  saida = nova ?? saidaPadrao;
}

function emitir(nivel: Nivel, mensagem: string, dados?: unknown): void {
  const limpa = redigirTexto(mensagem);
  if (dados === undefined) saida(nivel, limpa);
  else saida(nivel, limpa, redigir(dados));
}

export const registrar = {
  info: (mensagem: string, dados?: unknown) => emitir("info", mensagem, dados),
  aviso: (mensagem: string, dados?: unknown) => emitir("aviso", mensagem, dados),
  erro: (mensagem: string, dados?: unknown) => emitir("erro", mensagem, dados),
};
