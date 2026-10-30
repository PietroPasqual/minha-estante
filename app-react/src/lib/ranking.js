// ---------- Ranking entre amigos ----------
// Montado a partir das estantes (que são legíveis entre amigos), e não
// da tabela de leituras — que é privada de cada um.

import { totalLido, totalLidoDeTipos } from "./helpers";
import { BALDE_DO_TIPO, xpDe } from "./nivel";
import { estaArquivada } from "./arquivo";

export function montarRanking(obrasPorPessoa, nomes, meuId) {
  const linhas = Object.entries(obrasPorPessoa).map(([uid, obras]) => {
    // `caps` continua sendo a soma crua de tudo, porque é ela que ORDENA
    // o ranking — trocar por texto tiraria a comparação. Ela mistura
    // capítulo, episódio e minuto, o que já é discutível, mas mexer no
    // critério é outra conversa.
    //
    // `lido` é só a versão honesta para a TELA: antes ela escrevia "cap."
    // em cima dessa soma, e num amigo que só vê série o número saía com
    // o nome errado.
    const caps = obras.reduce((s, o) => s + (Number(o.chapter) || 0), 0);
    const lido = totalLido(obras);
    const finalizadas = obras.filter((o) => o.status === "finalizado").length;

    // atividade da última semana, medida pelo que foi mexido
    const semana = Date.now() - 7 * 86400000;
    const ativas = obras.filter((o) => new Date(o.updated_at).getTime() >= semana).length;

    return {
      uid,
      nome: uid === meuId ? "Você" : (nomes[uid] && nomes[uid].nome) || "Leitor",
      eu: uid === meuId,
      obras: obras.length,
      caps,
      lido,
      finalizadas,
      ativas,
    };
  });

  // A posição sai do TOTAL, e não da ordem na lista: dois com o mesmo
  // número ocupam o mesmo lugar, e o seguinte pula. Pelo índice, duas
  // pessoas empatadas recebiam 🥇 e 🥈 — mesmo defeito que a Trilha
  // tinha, e numa tela que existe para comparar é o que não pode errar.
  return ordenarComPosicao(linhas);
}

// Posição de alguém no ranking (1 = primeiro).
export const posicaoDe = (ranking, uid) => ranking.findIndex((l) => l.uid === uid) + 1;

// ---------- o mesmo ranking, a partir do que o banco somou ----------
// `montarRanking` acima recebe a ESTANTE INTEIRA de cada pessoa e soma
// no navegador. Isso significava baixar toda obra de todo amigo — 30
// amigos de 200 obras são 6.000 linhas — para produzir 30 números.
//
// `resumo_dos_amigos` devolve os números prontos. Esta função monta as
// mesmas linhas a partir deles, e a SUA continua saindo da estante que
// já está na memória: ela muda na hora, sem ir à rede.
//
// A ordenação e o cálculo de posição são os mesmos, e de propósito
// ficam num lugar só (`ordenarComPosicao`): o empate que dava duas
// medalhas de ouro foi corrigido uma vez, e não pode voltar por uma
// segunda implementação.
/**
 * @param {Record<string, {obras:number,caps:number,finalizadas:number,ativas:number,porTipo:Record<string,number>}>} resumos
 * @param {object[]} minhasObras
 * @param {Record<string, {nome?: string}>} nomes
 * @param {string} meuId
 */
export function montarRankingDeResumos(resumos, minhasObras, nomes, meuId) {
  const semana = Date.now() - 7 * 86400000;
  const minhas = minhasObras || [];

  const linhas = Object.entries(resumos || {}).map(([uid, r]) => ({
    uid,
    nome: (nomes[uid] && nomes[uid].nome) || "Leitor",
    eu: false,
    obras: r.obras,
    caps: r.caps,
    lido: totalLidoDeTipos(r.porTipo),
    finalizadas: r.finalizadas,
    ativas: r.ativas,
  }));

  // A sua linha, da memória — o mesmo cálculo do `montarRanking`.
  linhas.push({
    uid: meuId,
    nome: "Você",
    eu: true,
    obras: minhas.length,
    caps: minhas.reduce((s, o) => s + (Number(o.chapter) || 0), 0),
    lido: totalLido(minhas),
    finalizadas: minhas.filter((o) => o.status === "finalizado").length,
    ativas: minhas.filter((o) => new Date(o.updated_at).getTime() >= semana).length,
  });

  return ordenarComPosicao(linhas);
}

// A posição sai do TOTAL, e não da ordem na lista: dois com o mesmo
// número ocupam o mesmo lugar, e o seguinte pula. Pelo índice, duas
// pessoas empatadas recebiam 🥇 e 🥈 — numa tela que existe para
// comparar, é o que não pode errar.
//
// `chave` é o campo que ordena. O ranking Geral ordena por `caps`, que
// é o padrão e o que ele sempre usou; o recorte de mangás ordena por
// `pontos`. É um parâmetro, e não uma segunda função, pelo motivo
// escrito lá em cima: o empate foi corrigido UMA vez, e uma cópia desta
// linha é o caminho mais curto para ele voltar.
function ordenarComPosicao(linhas, chave = "caps") {
  return linhas
    .sort((a, b) => b[chave] - a[chave])
    .map((l, _i, todas) => ({
      ...l,
      pos: todas.filter((o) => o[chave] > l[chave]).length + 1,
    }));
}

// ============================================================
// ---------- o recorte "Mangás/Manhwas" ----------
// O Geral soma capítulo, episódio e minuto num número só, e o próprio
// `montarRanking` admite que isso "já é discutível". Este recorte é a
// comparação honesta para quem só quer saber quem leu mais mangá: uma
// unidade só, e só o que foi LIDO.
//
// ---------- a regra, e ela mora SÓ aqui ----------
// Três caminhos precisam dela e os três passam por `pontosDeManga`:
//
//   o banco        `ranking_mangas_dos_amigos` (supabase/
//                  status-dropado.sql), escrito como espelho desta
//                  função — e o ranking-mangas.test.js compara os dois
//                  sobre as mesmas fixtures;
//   o cálculo      quando o banco ainda não tem a função, a estante de
//   local          cada amigo vem por `estantesDe` e passa por aqui;
//   a sua linha    sai da estante que já está na memória, e passa por
//                  aqui também.
//
// O que conta, e por quê:
//
//   tipo 'manga'   Mangá/Manhwa é um tipo só no app (ver TIPOS). Obra
//                  sem `tipo` conta como mangá, que é o padrão da
//                  coluna e o que `tipoDe` já faz em toda tela.
//
//   lendo,         o que foi LIDO. Fila não foi começada; Dropado foi
//   em_pausa,      largado, e contar o que se largou premiaria encher a
//   finalizado     estante de obra abandonada. Obra dropada que volta
//                  para Lendo volta a contar, com o progresso de antes.
//
//   sem           arquivar é tirar da estante, e o que saiu da estante
//   _arquivada     sai do placar — a mesma regra do `soAtivas`.
//
//   `chapter` cru  sem descontar `first_chapter`, o mesmo critério do
//                  Geral: quem começou no capítulo 50 leu a partir dele,
//                  mas o app não sabe se leu os anteriores em outro
//                  lugar, e adivinhar seria pior que não descontar.
//                  Obra em lançamento conta o capítulo registrado —
//                  não precisa de `last_chapter` para valer.
//
//   releitura      obra com pelo menos uma finalização vale
//                  max(chapter, last_chapter). Sem isto, apertar Reler
//                  (que zera o capítulo) faria a pessoa PERDER no
//                  ranking tudo o que já tinha lido — o placar puniria
//                  reler. E nunca soma de novo: ler duas vezes não é
//                  ler o dobro. `last_chapter` nulo é ignorado, como o
//                  `greatest` do Postgres faz.
//
// A contagem de finalizações é o tamanho CRU da lista, e não o
// `datasDeFim` (que joga fora texto vazio): o banco conta com
// `jsonb_array_length`, e é o espelho do banco que esta função tem de
// ser. O CHECK `obras_finalizacoes_check` já garante que todo item é
// texto, então as duas contagens só divergiriam num "" gravado à mão.
// ============================================================
//
// ---------- e quem ENTRA no recorte: pelo menos 2 mangás ----------
// Pedido do dono (27/09): o recorte compara quem LÊ mangá, e uma pessoa
// com um mangá só na estante não é isso — um único título em lançamento
// com 800 capítulos a poria no topo. Conta todo mangá que está na
// estante, em qualquer status (Fila e Dropado inclusos: foram
// adicionados), e só o arquivado fica fora, porque arquivar é tirar da
// estante. A regra vale para todo mundo, você incluso: quem não chega a
// dois não aparece, e a tela diz quanto falta.
export const RECORTE_MANGAS = Object.freeze({
  tipo: "manga",
  status: Object.freeze(["lendo", "em_pausa", "finalizado"]),
  minimo: 2,
});

/**
 * Quantos pontos UMA obra vale no recorte de mangás.
 * @param {{tipo?: string|null, status?: string, chapter?: number|string|null, last_chapter?: number|string|null, finalizacoes?: unknown, tags?: string[]|null}|null|undefined} obra
 * @returns {number}
 */
export function pontosDeManga(obra) {
  if (!obra || (obra.tipo || "manga") !== RECORTE_MANGAS.tipo) return 0;
  if (!RECORTE_MANGAS.status.includes(/** @type {string} */ (obra.status))) return 0;
  if (estaArquivada(obra)) return 0;
  const cap = Number(obra.chapter) || 0;
  const fins = Array.isArray(obra.finalizacoes) ? obra.finalizacoes.length : 0;
  if (!fins) return cap;
  const fim = obra.last_chapter == null ? NaN : Number(obra.last_chapter);
  return isFinite(fim) ? Math.max(cap, fim) : cap;
}

// A coluna ao lado dos pontos: mangás finalizados, com o mesmo filtro de
// arquivadas. Separada dos pontos de propósito — terminar uma obra de
// 20 capítulos e ler 200 de uma em lançamento são coisas diferentes, e
// somar as duas num número só esconderia as duas.
// Um mangá na estante, para o mínimo de entrada: qualquer status, fora
// o arquivado.
const mangaNaEstante = (o) =>
  !!o && (o.tipo || "manga") === RECORTE_MANGAS.tipo && !estaArquivada(o);

const finalizadaNoRecorte = (o) =>
  !!o &&
  (o.tipo || "manga") === RECORTE_MANGAS.tipo &&
  o.status === "finalizado" &&
  !estaArquivada(o);

// ---------- somar sem errar a vírgula ----------
// Capítulo decimal existe (o 10.5 de quem acompanha extra), e o banco
// soma `numeric` exato: 0.1 + 0.2 dá 0.3. O JavaScript dá
// 0.30000000000000004 — e num ranking isso não é enfeite: dois empatados
// no banco deixariam de empatar aqui, e as posições mudariam conforme o
// banco tenha ou não a função. Arredondar a soma em seis casas devolve
// o que o banco diria; ninguém registra capítulo com sete.
const somaExata = (valores) => Math.round(valores.reduce((s, v) => s + v, 0) * 1e6) / 1e6;

/**
 * O resumo de UMA estante no recorte de mangás.
 * @param {object[]|null|undefined} obras
 * @returns {{pontos: number, finalizadas: number, mangas: number}}
 */
export function resumoDeMangas(obras) {
  const lista = Array.isArray(obras) ? obras : [];
  return {
    pontos: somaExata(lista.map(pontosDeManga)),
    finalizadas: lista.filter(finalizadaNoRecorte).length,
    mangas: lista.filter(mangaNaEstante).length,
  };
}

// Quem tem mangás o bastante para entrar. O banco aplica a mesma régua
// no `having`; aqui ela vale para o cálculo local e para a sua linha.
/** @param {{mangas?: number}|null|undefined} resumo */
export const entraNoRecorte = (resumo) =>
  (Number(resumo && resumo.mangas) || 0) >= RECORTE_MANGAS.minimo;

// O cálculo local: a estante de cada amigo, resumida pela MESMA regra.
/**
 * @param {Record<string, object[]>|null|undefined} estantes
 * @returns {Record<string, {pontos: number, finalizadas: number, mangas: number}>}
 */
export const resumosDeMangas = (estantes) =>
  Object.fromEntries(
    Object.entries(estantes || {}).map(([uid, obras]) => [uid, resumoDeMangas(obras)])
  );

// ---------- as linhas do recorte ----------
// No molde do `montarRankingDeResumos`: os amigos vêm resumidos (do
// banco ou do cálculo local, tanto faz), e a SUA linha sai da memória —
// muda na hora, sem ir à rede. A posição sai do `ordenarComPosicao`, o
// mesmo do Geral.
//
// Quem não tem o mínimo de mangás sai da lista — amigo ou você. Do
// banco, essas linhas nem chegam (o `having` as tira); o filtro aqui é
// o que faz o cálculo local e a sua linha seguirem a mesma régua.
/**
 * @param {Record<string, {pontos: number, finalizadas: number, mangas: number}>|null|undefined} resumos
 * @param {object[]|null|undefined} minhasObras
 * @param {Record<string, {nome?: string}>} nomes
 * @param {string} meuId
 */
export function montarRankingDeMangas(resumos, minhasObras, nomes, meuId) {
  const linhas = Object.entries(resumos || {})
    .filter(([uid, r]) => uid !== meuId && entraNoRecorte(r))
    .map(([uid, r]) => ({
      uid,
      nome: (nomes && nomes[uid] && nomes[uid].nome) || "Leitor",
      eu: false,
      pontos: Number(r && r.pontos) || 0,
      finalizadas: Number(r && r.finalizadas) || 0,
      mangas: Number(r && r.mangas) || 0,
    }));

  const meu = resumoDeMangas(minhasObras);
  if (entraNoRecorte(meu)) linhas.push({ uid: meuId, nome: "Você", eu: true, ...meu });

  return ordenarComPosicao(linhas, "pontos");
}

// ---------- o ranking da semana ----------
// O "Geral" é o acumulado da vida inteira, e quem chegou há dois anos
// nunca perde. Este zera toda segunda: conta só o que cada um LEU desde
// a virada da semana (a mesma da meta, ver lib/meta.js).
//
// A régua é o XP do nível (lib/nivel.js), e não o número cru: somar
// capítulos com minutos daria a semana para quem viu um filme de duas
// horas. Amigo sem leitura na semana entra com zero — a disputa é entre
// todos, e "ainda não leu nada" também é posição.
export function xpDaSemana(porTipo) {
  const totais = { capitulos: 0, episodios: 0, paginas: 0, minutos: 0 };
  for (const [tipo, n] of Object.entries(porTipo || {})) {
    const balde = BALDE_DO_TIPO[tipo] || "capitulos";
    totais[balde] += Number(n) || 0;
  }
  return xpDe(totais);
}

export function montarRankingDaSemana(porPessoa, idsAmigos, nomes, meuId) {
  const ids = [...new Set([meuId, ...(idsAmigos || [])])];
  const linhas = ids.map((uid) => {
    const porTipo = (porPessoa && porPessoa[uid]) || {};
    return {
      uid,
      nome: uid === meuId ? "Você" : (nomes[uid] && nomes[uid].nome) || "Leitor",
      eu: uid === meuId,
      xp: xpDaSemana(porTipo),
      lido: totalLidoDeTipos(porTipo),
    };
  });
  return ordenarComPosicao(linhas, "xp");
}

// ---------- os recortes por mídia: Animes/Séries e Livros ----------
// Quem não lê mangá ficava sem disputa: o Geral soma tudo e o único
// recorte era o de mangás. Estes dois saem do MESMO resumo que o Geral
// já baixa (`por_tipo`, a soma de `chapter` por tipo de cada amigo) —
// nenhuma consulta nova. Sem a função do resumo no banco, o cálculo cai
// para as estantes, como o Geral.
export const RECORTES_POR_MIDIA = Object.freeze({
  video: Object.freeze({ tipos: ["anime", "serie", "dorama"], unidade: "ep." }),
  livros: Object.freeze({ tipos: ["livro"], unidade: "pág." }),
});

// O `por_tipo` de uma estante, calculado aqui: é o que a função do banco
// devolve, e é o que falta quando ela não existe (e para a SUA linha).
export function porTipoDe(obras) {
  const soma = {};
  for (const o of obras || []) {
    if (!o || estaArquivada(o)) continue;
    const tipo = o.tipo || "manga";
    const cap = Number(o.chapter) || 0;
    if (cap > 0) soma[tipo] = (soma[tipo] || 0) + cap;
  }
  return soma;
}

export function montarRankingPorMidia(porPessoa, minhasObras, nomes, meuId, recorte) {
  const { tipos } = RECORTES_POR_MIDIA[recorte];
  const pontosDe = (porTipo) => somaExata(tipos.map((t) => Number((porTipo || {})[t]) || 0));
  const linhas = Object.entries(porPessoa || {})
    .filter(([uid]) => uid !== meuId)
    .map(([uid, porTipo]) => ({
      uid,
      nome: (nomes[uid] && nomes[uid].nome) || "Leitor",
      eu: false,
      pontos: pontosDe(porTipo),
    }))
    // Quem não tem nada daquela mídia não está na disputa: uma fila de
    // zeros no ranking de livros não diz nada sobre livros.
    .filter((l) => l.pontos > 0);
  linhas.push({ uid: meuId, nome: "Você", eu: true, pontos: pontosDe(porTipoDe(minhasObras)) });
  return ordenarComPosicao(linhas, "pontos");
}
