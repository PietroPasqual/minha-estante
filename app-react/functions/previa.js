// ---------- O texto do cartão do link compartilhado ----------
// Separado da Function porque ele é a parte que tem decisão dentro, e
// decisão precisa de teste. O que sobra no `_middleware.js` é encanamento
// que só roda na borda da Cloudflare (HTMLRewriter, `fetch`) e não tem
// como rodar aqui.

const plural = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;

// ---------- o que entra no cartão, e o que fica de fora ----------
// Entra o nome e duas contagens. Ficam de fora os títulos das obras — e
// não por esquecimento: é o dado que alguém pode não querer anunciado num
// grupo, e ele quase não muda o clique. A função do banco nem os devolve
// (ver supabase/previa-do-link.sql), então isto aqui não teria como
// vazá-los mesmo se quisesse.
//
// As contagens são "obras" e "lendo", e não capítulos: o total de
// capítulos misturaria capítulo, episódio e minuto num número só — é o
// mesmo defeito que o ranking.js carrega e tem anotado. Um número que
// mente não fica melhor por estar num cartão bonito.
export function montarPrevia({ dono, obras, lendo }) {
  // Estante vazia não vira cartão: "0 obras" é um convite para não
  // clicar. Devolver null faz a Function deixar a prévia genérica de pé.
  if (!obras) return null;

  const quem = dono && dono !== "Leitor" ? `A estante do ${dono}` : "Uma estante no Estanty";
  const partes = [plural(obras, "obra", "obras")];
  if (lendo > 0) partes.push(`${plural(lendo, "em leitura", "em leitura")} agora`);

  return {
    titulo: `${quem} 📚`,
    descricao: `${partes.join(" · ")}. Veja a estante completa no Estanty.`,
  };
}

// A resposta do PostgREST para uma função que devolve TABLE é um array.
// Sem linha nenhuma significa uma de três coisas — token errado, estante
// desligada, ou perfil que não existe — e as três dão no mesmo aqui: sem
// prévia personalizada.
export function lerResposta(json) {
  const linha = Array.isArray(json) ? json[0] : json;
  if (!linha) return null;

  // ---------- converte, em vez de exigir número ----------
  // As contagens vêm de `count()`, que no Postgres é `bigint` — e o
  // PostgREST serializa bigint como STRING em algumas configurações, para
  // não perder precisão em número grande. Recusar o que não fosse
  // `typeof "number"` transformaria uma diferença de configuração do
  // servidor em "prévia genérica para todo mundo", em silêncio.
  //
  // `Number(undefined)` e `Number("erro")` dão NaN — inclusive para o
  // `{code, message}` que o PostgREST devolve quando a função ainda não
  // existe no banco.
  //
  // E NaN não precisa de guarda própria aqui: `!NaN` é verdadeiro, então
  // um `obras` ilegível cai no mesmo caminho da estante vazia lá em cima.
  // Um `lendo` ilegível não passa no `lendo > 0` e some da frase — que é
  // melhor do que jogar fora a prévia inteira por causa da metade que
  // deu errado. O teste de mutação mostrou que um `Number.isFinite` aqui
  // não mudava nenhum caso; mudava só o quanto se perdia quando dava.
  return montarPrevia({ dono: linha.dono, obras: Number(linha.obras), lendo: Number(linha.lendo) });
}
