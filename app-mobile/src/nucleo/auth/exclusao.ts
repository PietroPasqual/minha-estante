// ---------- apagar a conta: as regras da tela ----------
// Função pura, testável sem tela e sem servidor. O plano inteiro está em
// `supabase/EXCLUSAO-DE-CONTA.md`.

// ---------- repetir resolve, ou não? ----------
// Para `storage` e `capas_anuladas` é verdade: são passos idempotentes que
// falham por rede ou por arquivo travado, e a segunda passagem encontra
// menos coisa.
//
// Para `denuncias_anonimizadas` era FALSO, e o conselho virava um laço: o
// passo escreve `null` em `denuncias.denunciante_id`, e a coluna era `not
// null`. Toda tentativa falhava igual — e, como ele é ESSENCIAL, o Auth
// nunca era apagado.
//
// ---------- 15/09/2026: o conjunto está VAZIO, e isso é o certo ----------
// O `denuncias-denunciante-anulavel.sql` foi rodado em produção, e as duas
// colunas aceitam nulo (medido no painel). O passo escreve apenas nulo, roda
// como `service_role` — RLS não o alcança — e é idempotente: a segunda
// passagem não encontra linha para atualizar, o que é sucesso. Se ele falhar
// agora, é rede ou tempo esgotado, e repetir adianta.
//
// Manter a frase antiga seria pior que nunca tê-la escrito: ela mandaria
// procurar o suporte justamente quando tentar de novo resolve.
//
// O CONJUNTO fica, vazio. Ele é o lugar onde uma falha permanente futura se
// registra, e apagá-lo faria a próxima ter de redescobrir a regra. Exportado
// para o teste poder provar que o mecanismo está vivo: com ele vazio,
// nenhuma entrada exercita o ramo do suporte, e um teste que só afirmasse
// "hoje manda repetir" passaria igual se o `some` tivesse sido apagado.
export const SO_O_SERVIDOR_CONSERTA = new Set<string>([]);

export const repetirResolve = (faltou: readonly string[] | null | undefined): boolean =>
  Array.isArray(faltou) &&
  faltou.length > 0 &&
  !faltou.some((passo) => SO_O_SERVIDOR_CONSERTA.has(passo));

// ---------- "repita" sem saída é outro laço ----------
// Com o conjunto vazio, todo passo que falha manda repetir. Isso é verdade
// para os que existem hoje — e é armadilha se um dia algum deles falhar por
// um motivo que ninguém previu: a pessoa repetiria para sempre sem outro
// caminho. Por isso a frase de "repita" também aponta o suporte, como
// segunda tentativa e não como primeira.
//
// E "a sua conta continua inteira" vale nos DOIS ramos: quem lê "repita"
// precisa da mesma garantia de que nada foi destruído pela metade.
export function mensagemDoQueFaltou(faltou: readonly string[] | null | undefined): string {
  const lista = Array.isArray(faltou) ? faltou : [];
  const inicio = `A conta NÃO foi apagada por inteiro. Ficou pendente: ${lista.join(", ")}.`;
  if (repetirResolve(lista)) {
    return `${inicio} A sua conta continua inteira. Entre de novo e repita — cada tentativa encontra menos coisa. Se continuar falhando, escreva para o suporte.`;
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
