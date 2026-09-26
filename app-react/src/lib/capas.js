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
// Obra sem cover_url, com URL antiga do MangaDex ou com uma URL que o
// navegador acabou de confirmar como quebrada. Em todos os casos precisa
// ter nome, porque é pelo título que as bases são consultadas.
//
// ---------- por que as ARQUIVADAS entram ----------
// Quase toda varredura do app usa `soAtivas` e deixa a arquivada de
// fora. Aqui seria errado, e por um motivo concreto: a importação
// ARQUIVAVA as obras largadas (DROPPED) até o status Dropado existir
// (`lib/importar.js`), então uma parte das 700 pode ter entrado já
// arquivada — e essas não foram migradas. Pular essas obras faria o
// lote ignorar justamente o caso que ele existe para resolver.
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
// O app deixou de salvar capas do MangaDex porque esse host não é
// confiável para hotlink. As URLs antigas, porém, continuam no banco e
// parecem presentes para uma simples conferência de cover_url, embora a
// imagem não carregue. Elas podem entrar direto na recuperação.
export function capaConhecidamenteQuebrada(url) {
  if (typeof url !== "string" || !url.trim()) return false;
  try {
    return new URL(url).hostname === "uploads.mangadex.org";
  } catch {
    return false;
  }
}

const temPropriedade = (obj, chave) =>
  obj != null && Object.prototype.hasOwnProperty.call(obj, chave);

// O mapa quebradas guarda obraId -> urlQueFalhou. Comparar a URL, e não
// apenas o ID, faz uma capa nova deixar de ser considerada quebrada
// imediatamente, sem precisar limpar estado antes.
export function semCapa(obras, quebradas = {}) {
  return (Array.isArray(obras) ? obras : []).filter((o) => {
    if (!o || typeof o.name !== "string" || !o.name.trim()) return false;
    return (
      !o.cover_url ||
      capaConhecidamenteQuebrada(o.cover_url) ||
      (temPropriedade(quebradas, o.id) && quebradas[o.id] === o.cover_url)
    );
  });
}

// Quantas obras de cada tipo, para a tela dizer o que vai fazer antes de
// fazer. Ordenado do mais numeroso para o menos — quem tem 600 mangás e
// 3 livros quer ler "600 mangás" primeiro.
export function porTipo(obras, quebradas = {}) {
  const conta = new Map();
  for (const o of semCapa(obras, quebradas)) {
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
export function aplicarCapas(obras, resultados, origens = {}) {
  const achado = resultados || {};
  const saida = [];
  for (const o of Array.isArray(obras) ? obras : []) {
    if (!o) continue;

    // Quando a varredura começou com uma URL quebrada, ela só pode ser
    // substituída se continuar exatamente igual. Se a pessoa ou outro
    // aparelho trocou ou limpou a capa durante a busca, a escolha nova
    // vence. Sem origens, preserva o contrato antigo: só campo vazio.
    const temOrigem = temPropriedade(origens, o.id);
    const origem = temOrigem ? origens[o.id] || null : null;
    if (temOrigem) {
      const atual = o.cover_url || null;
      if (atual !== origem) continue;
    } else if (o.cover_url) {
      continue;
    }

    const r = achado[o.id];
    const capa = r && typeof r.capa === "string" ? r.capa.trim() : "";
    const capaAnterior = typeof origem === "string" ? origem.trim() : "";
    // O catálogo compartilhado pode ainda guardar exatamente o endereço
    // que acabou de falhar. Devolvê-lo como "achado" limparia o aviso e
    // salvaria a mesma quebra outra vez.
    if (!capa || (capaAnterior && capa === capaAnterior)) continue;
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
