import { TIPOS } from "./helpers";

// ---------- Preencher as capas que faltam, em lote ----------
// Regra pura: QUEM entra na varredura e O QUE se grava no fim. A rede
// mora no capitulosService, a gravação no estanteSlice — aqui não há
// nem uma nem outra, e é isto que dá para testar sem fingir servidor.
//
// ---------- de onde veio o pedido ----------
// O dono importou 700 obras do AniList numa noite de internet ruim.
// Parte entrou sem capa. O botão 🔎 do formulário conserta UMA por vez,
// e ele chegou a apertá-lo obra a obra — 700 vezes não é conserto, é
// castigo.
//
// (O 🔎 nem funcionava direito nesse caso, e isso já foi corrigido
// antes: uma linha do catálogo com contagem e sem `capa_url` encerrava
// a busca e a obra ficava impossível de ilustrar. Ver `lerDoCatalogo`,
// parâmetro `precisaCapa`. Este lote se apoia naquela correção — sem
// ela, varrer 700 obras devolveria as mesmas 700 sem capa.)

// ---------- quem entra ----------
// Sem `cover_url` e com nome. Só isso.
//
// ---------- por que as ARQUIVADAS entram ----------
// Quase toda varredura do app usa `soAtivas` e deixa a arquivada de
// fora. Aqui seria errado, e por um motivo concreto: a importação TEM
// opção de arquivar tudo (`lib/importar.js`, TAG_ARQUIVO), então uma
// parte das 700 pode ter entrado já arquivada. Pular essas obras faria
// o lote ignorar justamente o caso que ele existe para resolver.
//
// A capa também não é enfeite de tela ativa: a de Arquivo desenha os
// mesmos cards, e desarquivar não devolve a imagem.
//
// ---------- e por que TODO tipo entra ----------
// A conferida de capítulos (`conferirNovidades`) só olha mangá e anime,
// porque fora deles a cobertura de CONTAGEM é fraca demais para valer
// 350ms por obra. Capa é outra pergunta, e a resposta mudou: série,
// dorama e filme têm TMDB, e livro ganhou a Open Library. Repetir aqui
// o filtro de lá seria copiar uma restrição junto com a sua razão de
// ser deixada para trás.
export function semCapa(obras) {
  return (Array.isArray(obras) ? obras : []).filter(
    (o) => o && !o.cover_url && typeof o.name === "string" && o.name.trim()
  );
}

// Quantas obras de cada tipo, para a tela dizer o que vai fazer antes de
// fazer. Ordenado do mais numeroso para o menos — quem tem 600 mangás e
// 3 livros quer ler "600 mangás" primeiro.
export function porTipo(obras) {
  const conta = new Map();
  for (const o of semCapa(obras)) {
    const t = TIPOS[o.tipo] ? o.tipo : "manga";
    conta.set(t, (conta.get(t) || 0) + 1);
  }
  return [...conta.entries()]
    .map(([tipo, n]) => ({ tipo, n, label: TIPOS[tipo].label }))
    .sort((a, b) => b.n - a.n || a.tipo.localeCompare(b.tipo));
}

// ---------- o que se grava ----------
// `resultados` é `{ [obraId]: { capa } }`, o formato que o
// `buscarCapasDe` devolve. Sai daqui a lista de `{ id, cover_url }` que
// o store manda para o banco.
//
// A obra é reconferida contra a lista ATUAL, e não contra a que entrou
// na varredura: um lote de 700 leva minutos, e nesse tempo o dono pode
// ter posto a capa à mão, ou outro aparelho pode ter posto (o
// `useRealtimeObras` traz isso sozinho). Gravar por cima seria desfazer
// uma escolha mais nova com um palpite mais velho.
export function aplicarCapas(obras, resultados) {
  const achado = resultados || {};
  const saida = [];
  for (const o of Array.isArray(obras) ? obras : []) {
    if (!o || o.cover_url) continue;
    const r = achado[o.id];
    const capa = r && typeof r.capa === "string" ? r.capa.trim() : "";
    if (!capa) continue;
    saida.push({ id: o.id, cover_url: capa });
  }
  return saida;
}

// ---------- o resumo do fim ----------
// Três números, e não um: "40 de 700" esconde que 660 foram procuradas
// e não existem em base nenhuma. Quem lê precisa saber se vale tentar de
// novo ou se aquilo é o teto.
export function resumoDasCapas({ achadas, tentadas, parou }) {
  const n = Number(achadas) || 0;
  const t = Number(tentadas) || 0;
  const restam = Math.max(0, t - n);

  if (parou) {
    return n === 0
      ? `Parado. Nenhuma capa encontrada nas ${t} que deu tempo de procurar.`
      : `Parado. ${n} ${n === 1 ? "capa encontrada" : "capas encontradas"} em ${t} obras.`;
  }
  if (t === 0) return "Todas as obras já têm capa.";
  if (n === 0) {
    return `Nenhuma das ${t} foi encontrada nas bases. Dá para pôr a capa à mão pelo formulário.`;
  }
  if (restam === 0) {
    return n === 1 ? "1 capa encontrada — era a única que faltava." : `${n} capas encontradas.`;
  }
  return `${n} ${n === 1 ? "capa encontrada" : "capas encontradas"}. ${restam} ${
    restam === 1 ? "obra continua sem" : "obras continuam sem"
  } — as bases não conhecem.`;
}
