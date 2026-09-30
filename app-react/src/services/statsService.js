// @ts-check
import { sb } from "../lib/supabase";

// ---------- Camada de serviço: Estatísticas ----------

const SEMANA_MS = 7 * 864e5;

// Segunda-feira da semana de uma data.
/**
 * @param {Date|string|number} d
 * @returns {Date}
 */
export function inicioSemana(d) {
  const x = new Date(d);
  const dia = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - dia);
  x.setHours(0, 0, 0, 0);
  return x;
}

// Capítulos lidos nas últimas 8 semanas (a última é a atual).
export async function leiturasPorSemana() {
  const atual = inicioSemana(new Date()).getTime();
  const inicios = Array.from({ length: 8 }, (_, i) => atual - (7 - i) * SEMANA_MS);
  const valores = new Array(8).fill(0);

  const { data, error } = await sb
    .from("leituras")
    .select("delta,created_at")
    .gte("created_at", new Date(inicios[0]).toISOString());

  if (!error && data) {
    data.forEach((l) => {
      const i = Math.floor(
        (inicioSemana(new Date(l.created_at)).getTime() - inicios[0]) / SEMANA_MS
      );
      if (i >= 0 && i < 8) valores[i] += Number(l.delta);
    });
  }

  return {
    inicios,
    valores: valores.map((v) => Math.max(0, Math.round(v * 10) / 10)),
  };
}

// Registra a leitura (usado para o gráfico).
// `async` de propósito: o construtor de consulta do Supabase é um
// "thenable" (só tem .then), não uma Promise de verdade. Devolvê-lo cru
// fazia o .catch() de quem chama estourar TypeError — e, como o erro
// acontecia antes do await seguinte, a gravação do capítulo nem chegava
// a sair. Com async, isto vira uma Promise normal.
//
// `quando` só é passado pela FILA OFFLINE, e é o que faz a leitura cair
// no dia certo. Sem ele o banco carimba `now()`, que é a hora da
// sincronização — quem leu no metrô na sexta apareceria no mapa de calor
// na segunda, quando o celular voltou a ter rede.
//
// A RLS não impede mandar `created_at`: a política de insert só exige
// `auth.uid() = user_id`. E como a tabela não tem update nem delete, o
// carimbo que entra é o que fica.
/**
 * @param {string} obraId
 * @param {number} delta
 * @param {string} [quando] só a fila offline manda — ver o comentário acima
 * @param {string} [id] idem
 */
export async function registrarLeituraNoBanco(obraId, delta, quando, id) {
  /** @type {{ obra_id: string, delta: number, created_at?: string, id?: string }} */
  const linha = { obra_id: obraId, delta };
  if (quando) linha.created_at = quando;
  // ---------- o id vem da FILA quando vem da fila ----------
  // Sem ele o banco sorteia, e duas abas enviando a mesma operação
  // gravam duas leituras — 3 capítulos viram 6 na sequência, nas
  // estatísticas e na meta. Com ele, a segunda esbarra na chave
  // primária de `leituras`, e o 23505 é lido como "já chegou".
  //
  // Só quando vem da fila: a leitura online normal continua deixando o
  // banco sortear, porque ali não há reenvio.
  if (id) linha.id = id;
  const { error } = await sb.from("leituras").insert(linha);
  if (error) throw error;
}

// Leituras dos últimos N dias (usado pela sequência e pelo mapa de calor).
//
// ---------- `obra_id` entrou na Etapa 6, e conserta duas coisas ----------
// O `registrarCapitulo` do estanteSlice já empilhava linhas COM `obra_id`
// na lista da loja, mas a releitura do servidor não o trazia — ou seja, a
// coluna existia só nas leituras feitas nesta sessão. Quem recarregasse a
// página perdia.
//
// Isso quebrava, em silêncio, duas coisas que dependem dela: o "Lendo
// agora" (`lib/lendoAgora.js` pergunta pelas leituras ANTES do
// `updated_at`, e sem `obra_id` a primeira pergunta nunca casava) e a
// "Maior maratona", que precisa saber QUAIS obras entraram no dia.
//
// É uma coluna a mais numa consulta que a pessoa já faz sobre as
// PRÓPRIAS leituras — não abre nada, e a RLS de `leituras` é a mesma.
export async function leiturasRecentes(dias = 182) {
  const desde = new Date(Date.now() - dias * 86400000).toISOString();
  const { data, error } = await sb
    .from("leituras")
    .select("obra_id,delta,created_at")
    .gte("created_at", desde)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

// Todas as leituras de uma obra específica (histórico e ritmo).
/** @param {string} obraId */
export async function leiturasDaObra(obraId) {
  const { data, error } = await sb
    .from("leituras")
    .select("delta,created_at")
    .eq("obra_id", obraId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data || [];
}

// ---------- as leituras a partir de uma data ----------
// A retrospectiva (Etapa 11) precisa do ano INTEIRO, e o
// `leiturasRecentes` para em 182 dias — que é o certo para a sequência
// e o mapa de calor, e curto demais para "quanto você leu em 2025".
//
// Desde a data pedida até hoje, sem teto: de 1º de janeiro do ano da
// retrospectiva para cá, o que dá o ano inteiro e o que veio depois
// dele (que a conta usa para reconstruir o nível no fim do ano). A RLS
// de `leituras` é "só o dono", então isto nunca é a leitura de outra
// pessoa.
/** @param {string} desdeIso */
export async function leiturasDesde(desdeIso) {
  const { data, error } = await sb
    .from("leituras")
    .select("obra_id,delta,created_at")
    .gte("created_at", desdeIso)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}
