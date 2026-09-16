// ---------- O status ----------
// Uma frase curta com prazo, ao lado do nome. É a única personalização
// que EXPIRA — e é isso que a separa da bio: a bio é quem a pessoa é, o
// status é o que ela está fazendo esta semana.
//
// As travas de conteúdo moram no banco (`supabase/perfil-fase-2.sql`):
// até 60 caracteres, uma linha só, emoji sem letra nem número, e prazo
// obrigatório de no máximo 7 dias. Aqui ficam as decisões que o SQL não
// tem como tomar — o fuso de quem escreve e o que é "um grafema".

export const LIMITE_TEXTO = 60;

// ---------- "1 semana" é 7 dias MENOS uma hora ----------
// O CHECK do banco é `status_expira_em <= now() + interval '7 days'`, e
// o `now()` dele é o relógio do SERVIDOR. O app calcula a partir do
// relógio do APARELHO, e os dois não são o mesmo: um telefone cinco
// minutos adiantado pediria 7 dias e um minuto na conta do servidor, e
// a gravação falharia com "violates check constraint" — numa tela que
// não menciona SQL, por um defeito que a pessoa não tem como
// diagnosticar nem corrigir.
//
// A margem é de uma hora porque relógio de celular erra em minutos, não
// em horas. O preço é "1 semana" durar 6 dias e 23 horas, o que ninguém
// percebe num status.
const MARGEM_MS = 60 * 60 * 1000;

/**
 * Os prazos oferecidos, na ordem em que aparecem. `calcular` devolve o
 * instante de expiração em ISO (UTC), a partir do relógio local.
 */
export const PRAZOS = [
  {
    id: "hoje",
    nome: "Hoje",
    // ---------- "hoje" acaba às 23:59 DE QUEM ESCREVE ----------
    // E não 24 horas a partir de agora. Quem põe um status às 22h quer
    // que ele valha até o fim do dia, não até as 22h de amanhã.
    //
    // `setHours` mexe no relógio LOCAL, e `toISOString` converte para
    // UTC. É aqui que o fuso entra, e é o único lugar em que ele
    // precisa entrar: o banco guarda `timestamptz`, que é um instante
    // absoluto e não tem fuso para errar.
    calcular: (agora = new Date()) => {
      const d = new Date(agora);
      d.setHours(23, 59, 59, 999);
      // Já passou das 23:59? Só acontece no milissegundo da virada, e
      // um prazo no passado seria gravado como status já vencido.
      return (d <= agora ? new Date(agora.getTime() + MARGEM_MS) : d).toISOString();
    },
  },
  {
    id: "4h",
    nome: "4 horas",
    calcular: (agora = new Date()) => new Date(agora.getTime() + 4 * 3600e3).toISOString(),
  },
  {
    id: "3d",
    nome: "3 dias",
    calcular: (agora = new Date()) => new Date(agora.getTime() + 3 * 864e5).toISOString(),
  },
  {
    id: "1s",
    nome: "1 semana",
    calcular: (agora = new Date()) =>
      new Date(agora.getTime() + 7 * 864e5 - MARGEM_MS).toISOString(),
  },
];

export const prazoPorId = (id) => PRAZOS.find((p) => p.id === id) || null;

/**
 * O status ainda vale?
 *
 * ---------- por que o app confere, se o banco já filtra ----------
 * Porque os dois respondem perguntas diferentes. O banco decide quem
 * PODE ver o dado, e faz isso na consulta — um status vencido não sai de
 * lá. O app decide quando ele deixa de valer NA TELA, e isso muda sem
 * consulta nenhuma: quem deixou a aba aberta desde as 17h continuaria
 * vendo, às 19h, um status que venceu às 18h.
 *
 * @param {string|null|undefined} expiraEm  ISO
 * @param {Date} [agora]
 */
export function statusVale(expiraEm, agora = new Date()) {
  if (!expiraEm) return false;
  const quando = new Date(expiraEm);
  if (Number.isNaN(quando.getTime())) return false;
  return quando > agora;
}

/**
 * O que desenhar, ou `null`. Devolve `{ emoji, texto }` já filtrados
 * pelo prazo — quem chama não precisa lembrar de conferir.
 *
 * @param {{ statusEmoji?: string|null, statusTexto?: string|null,
 *           statusExpiraEm?: string|null }|null|undefined} de
 * @param {Date} [agora]
 */
export function statusEmUso(de, agora = new Date()) {
  if (!de) return null;
  // ---------- sem prazo não há status ----------
  // O CHECK do banco garante isso na escrita, mas a leitura pública vem
  // de uma função que devolve `null` no prazo (ver a seção 1 do
  // `perfil-fase-2-leitura.sql`): de lá chegam emoji e texto sem
  // `status_expira_em`, já filtrados. Tratar ausência como "vale para
  // sempre" ressuscitaria justamente o que o banco acabou de cortar.
  const semPrazo = de.statusExpiraEm === undefined;
  if (!semPrazo && !statusVale(de.statusExpiraEm, agora)) return null;
  const emoji = de.statusEmoji || null;
  const texto = de.statusTexto || null;
  return emoji || texto ? { emoji, texto } : null;
}

// ---------- "um grafema" não existe em SQL, e existe aqui ----------
// O banco barra o abuso por bytes e por classe (ver a seção 5 do
// `perfil-fase-2.sql`): até 48 bytes, nada de letra, número ou espaço.
// Ele NÃO tem como contar grafemas — `length('👨‍👩‍👧')` devolve 5,
// porque são três emoji costurados por ZWJ.
//
// O `Intl.Segmenter` conta de verdade, e é padrão do JavaScript desde
// 2022. Onde ele não existir, a conferência vira "não vazio" e o banco
// continua sendo a trava — o app perde o capricho, não a segurança.
const segmentador =
  typeof Intl !== "undefined" && Intl.Segmenter
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

/**
 * @param {string} texto
 * @returns {number} quantos grafemas
 */
export function grafemas(texto) {
  const s = String(texto || "");
  if (!s) return 0;
  return segmentador ? [...segmentador.segment(s)].length : 1;
}

/**
 * O emoji serve? Um grafema, e nada de letra, número ou espaço — as
 * mesmas duas regras do banco, uma delas em versão melhor.
 *
 * @param {string} valor
 */
export function emojiValido(valor) {
  const s = String(valor || "").trim();
  if (!s) return false;
  if (grafemas(s) !== 1) return false;
  if (/[\p{L}\p{N}\s]/u.test(s)) return false;
  // O teto de bytes é do banco; repeti-lo aqui evita uma ida até o
  // servidor para receber um erro que dá para prever.
  return new TextEncoder().encode(s).length <= 48;
}

/**
 * O texto serve? Até 60 caracteres e uma linha só.
 *
 * Conta em `length`, e não em grafemas, de propósito: o CHECK do banco é
 * `length(status_texto) between 1 and 60`, e `length` no Postgres conta
 * pontos de código. Contar diferente aqui deixaria passar um texto que o
 * banco recusa.
 *
 * @param {string} valor
 */
export function textoValido(valor) {
  const s = String(valor || "");
  if (!s.trim()) return false;
  if (/[\n\r]/.test(s)) return false;
  return s.length <= LIMITE_TEXTO;
}

/**
 * A sugestão que o botão rápido preenche, a partir da obra em "Lendo
 * agora". Sem obra não há sugestão — um "📖 lendo" pela metade é pior
 * que botão nenhum.
 *
 * @param {{ name?: string }|null|undefined} obra
 */
export function sugestaoDaObra(obra) {
  const nome = obra && String(obra.name || "").trim();
  if (!nome) return null;
  const frase = `lendo ${nome}`;
  return {
    emoji: "📖",
    // Corta no limite em vez de recusar: um nome de obra longo não pode
    // impedir a sugestão de existir. O "…" avisa que foi cortado.
    texto: frase.length <= LIMITE_TEXTO ? frase : `${frase.slice(0, LIMITE_TEXTO - 1)}…`,
  };
}
