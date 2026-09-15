// ---------- apagar a conta: as regras da tela ----------
// Função pura, testável sem tela e sem servidor. O plano inteiro está em
// `supabase/EXCLUSAO-DE-CONTA.md`.

// ---------- repetir resolve, ou não? ----------
// Para `storage` e `capas_anuladas` é verdade: são passos idempotentes que
// falham por rede ou por arquivo travado, e a segunda passagem encontra
// menos coisa.
//
// Para `denuncias_anonimizadas` é FALSO, e o conselho vira um laço. Esse
// passo escreve `null` em `denuncias.denunciante_id`, e a coluna é `not null`
// até alguém rodar o `denuncias-denunciante-anulavel.sql`. Enquanto não
// rodar, toda tentativa falha igual — e, como ele é ESSENCIAL, o Auth nunca
// é apagado. Quem tentar de novo digita a senha, espera, e lê a mesma frase.
// A pessoa conclui que não consegue sair, e está certa.
const SO_O_SERVIDOR_CONSERTA = new Set(["denuncias_anonimizadas"]);

export const repetirResolve = (faltou: readonly string[] | null | undefined): boolean =>
  Array.isArray(faltou) &&
  faltou.length > 0 &&
  !faltou.some((passo) => SO_O_SERVIDOR_CONSERTA.has(passo));

export function mensagemDoQueFaltou(faltou: readonly string[] | null | undefined): string {
  const lista = Array.isArray(faltou) ? faltou : [];
  const inicio = `A conta NÃO foi apagada por inteiro. Ficou pendente: ${lista.join(", ")}.`;
  if (repetirResolve(lista)) {
    return `${inicio} Entre de novo e repita — cada tentativa encontra menos coisa.`;
  }
  // Sem "tente de novo": repetir não muda nada, e mandar repetir é o que
  // transforma uma falha numa armadilha.
  return `${inicio} Isto é um problema do nosso lado, e repetir não vai resolver. Escreva para o suporte pedindo a exclusão — a sua conta continua inteira até lá.`;
}

// ---------- digitar, e não "tem certeza?" ----------
// Um segundo toque é reflexo; escrever o próprio endereço é uma frase que a
// pessoa lê.
//
// A web pede o @nick. Uma conta criada pelo app não tem @nick (ADR 0018),
// então aqui é o e-mail — a regra de comparação é a mesma da web: `@` da
// frente e espaços das pontas não contam, caixa não conta, e o MEIO não é
// tolerado, porque aí já é outro endereço.
export function confirmacaoConfere(digitado: string, alvo: string | null | undefined): boolean {
  const limpo = (s: string | null | undefined) =>
    String(s ?? "")
      .trim()
      .replace(/^@/, "")
      .toLowerCase();
  const esperado = limpo(alvo);
  if (!esperado) return false;
  return limpo(digitado) === esperado;
}

// ---------- os passos, e por que a ordem é essa ----------
// A web tem cinco: relatório, backup, senha, @nick, apagando. Aqui são
// quatro, e a diferença é o backup: o app não exporta, e o passo aponta para
// o site em vez de fingir que exporta.
//
// A senha vem ANTES da confirmação digitada, como na web: reautenticar é o
// portão que importa, e pedir depois faria a pessoa escrever o endereço
// inteiro para descobrir que errou a senha.
export const PASSOS = ["relatorio", "backup", "senha", "confirmar", "apagando"] as const;

export type Passo = (typeof PASSOS)[number];

export function proximoPasso(atual: Passo): Passo | null {
  const i = PASSOS.indexOf(atual);
  return i < 0 || i === PASSOS.length - 1 ? null : (PASSOS[i + 1] as Passo);
}

export type Resultado = { apagado: string[]; faltou: string[] };

// A função devolve 200 mesmo com pendência, e a tela lê `faltou` em vez de
// dizer "conta apagada": dizer que apagou quando sobrou coisa é a mentira
// mais cara que esta tela pode contar.
export function lerResultado(dados: unknown): Resultado {
  const d = (dados ?? {}) as { apagado?: unknown; faltou?: unknown };
  return {
    apagado: Array.isArray(d.apagado) ? (d.apagado as string[]) : [],
    faltou: Array.isArray(d.faltou) ? (d.faltou as string[]) : [],
  };
}

export const apagouTudo = (r: Resultado): boolean => r.faltou.length === 0;
