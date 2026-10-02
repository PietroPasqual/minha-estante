// ---------- quem vê o quê (Passo 12d, ADR 0040) ----------
// Porte de `lib/relacao.js`, conferido por vetor (`gerar-privacidade.mjs`).
// Ele não PROTEGE nada — quem protege é o banco (a RLS de `perfis` e a
// `pode_ver_estante`). Existe para a tela de Privacidade dizer, antes de a
// pessoa escolher, o que cada escolha abre e fecha.
//
// Dois eixos separados, porque são perguntas diferentes:
//   `visibilidade`     quem vê o PERFIL (o nome, o título, as insígnias);
//                      a amizade aceita (ou o convite pendente) sempre vê;
//   `estante_visivel`  quem vê a ESTANTE e as notas; "Só eu" fecha para
//                      os amigos também.

export const VISIBILIDADES = ["privado", "amigos", "publico"] as const;
export type Visibilidade = (typeof VISIBILIDADES)[number];

// O padrão da web é "amigos". O do BANCO, em 02/10, é 'publico' — e os 46
// perfis estão públicos (ADR 0040). O app não escolhe entre os dois: ele lê
// o que está gravado, e o padrão só vale para o que veio torto.
export const VISIBILIDADE_PADRAO: Visibilidade = "amigos";

export const ESTANTES = VISIBILIDADES;
export const ESTANTE_PADRAO: Visibilidade = "amigos";

const ehVisibilidade = (v: unknown): v is Visibilidade =>
  (VISIBILIDADES as readonly unknown[]).includes(v);

export function visibilidadeDe(perfil: { visibilidade?: unknown } | null | undefined) {
  const v = perfil?.visibilidade;
  return ehVisibilidade(v) ? v : VISIBILIDADE_PADRAO;
}

export function estanteVisivelDe(perfil: { estante_visivel?: unknown } | null | undefined) {
  const v = perfil?.estante_visivel;
  return ehVisibilidade(v) ? v : ESTANTE_PADRAO;
}

export type Relacao = { euMesmo: boolean; amigo: boolean; pendente: boolean; euSigo: boolean };

// A amizade aceita (e o convite pendente) vê o perfil qualquer que seja a
// visibilidade; para quem só segue, a visibilidade manda.
export function podeVerPerfil(relacao: Relacao | null | undefined, visibilidade: unknown): boolean {
  if (!relacao) return false;
  if (relacao.euMesmo) return true;
  if (relacao.amigo || relacao.pendente) return true;
  const v = ehVisibilidade(visibilidade) ? visibilidade : VISIBILIDADE_PADRAO;
  if (v === "publico") return true;
  return v === "amigos" && relacao.euSigo;
}

// Seguir não abre a estante. "Só eu" quer dizer só eu. (O banco abre
// "amigos" também ao colega de grupo; a web, e este espelho, não sabem de
// grupo — a tela diz isso em palavras.)
export function podeVerEstante(relacao: Relacao | null | undefined, estante: unknown): boolean {
  if (!relacao) return false;
  if (relacao.euMesmo) return true;
  const v = ehVisibilidade(estante) ? estante : ESTANTE_PADRAO;
  if (v === "privado") return false;
  if (v === "publico") return true;
  return relacao.amigo;
}

// ---------- o resumo da tela ----------
// Daqui para baixo é do app: três pessoas que a tela descreve, e o que cada
// uma vê com as escolhas de agora. As respostas vêm das regras de cima.
const ninguem = { euMesmo: false, amigo: false, pendente: false, euSigo: false };
export const PESSOAS = [
  { quem: "Um amigo", relacao: { ...ninguem, amigo: true } },
  { quem: "Quem só segue você", relacao: { ...ninguem, euSigo: true } },
  { quem: "Qualquer pessoa com conta", relacao: ninguem },
] as const;

export type QuemVe = { quem: string; perfil: boolean; estante: boolean };

export function quemVe(visibilidade: Visibilidade, estante: Visibilidade): QuemVe[] {
  return PESSOAS.map(({ quem, relacao }) => ({
    quem,
    perfil: podeVerPerfil(relacao, visibilidade),
    estante: podeVerEstante(relacao, estante),
  }));
}

// Com os dois em "Qualquer pessoa", a pessoa pode ser sugerida a quem lê as
// mesmas obras: não há interruptor para isso, então a tela tem de dizer.
export const sugeridaAEstranhos = (visibilidade: Visibilidade, estante: Visibilidade) =>
  visibilidade === "publico" && estante === "publico";
