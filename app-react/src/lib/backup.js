// ---------- As regras do arquivo de backup ----------
// Sem rede e sem banco: é o que permite testar cada recusa sem inventar
// um Supabase. O `backupService` faz o que precisa de servidor.
//
// ---------- por que isto existe ----------
// A importação antiga tinha UMA saída: a lista das obras criadas. Tudo
// o que não entrava — duplicata, arquivo estranho, recusa do banco —
// virava a mesma ausência. E a tela lia essa ausência de um jeito só:
//
//     if (!criadas.length) "Todas as obras do arquivo já estão na estante."
//
// Ou seja: com as trezentas obras falhando, a pessoa era informada de
// que estava tudo certo, e ia embora sem backup nenhum importado.

import { STATUS } from "./helpers";

/**
 * As colunas que uma obra pode trazer do arquivo. Lista de ACEITE: o que
 * não está aqui é descartado em silêncio, e é isso que faz um arquivo de
 * outra versão (ou adulterado à mão) entrar sem levar campo estranho
 * para o `insert` — que o recusaria inteiro, e a obra se perderia.
 *
 * Espelha o `ObraLinha` de tipos/tabelas.js sem o que é do servidor;
 * o `backup-campos.test.js` cobra que os dois não se separem.
 */
export const CAMPOS_DA_OBRA = [
  "name",
  "link",
  "chapter",
  "status",
  "favorite",
  "rating",
  "cover_url",
  "tags",
  "last_chapter",
  "first_chapter",
  "serie",
  "pub_status",
  "tipo",
  "temporada",
  "volumes",
  "releituras",
  "finalizacoes",
  "resenha",
  "resenha_spoiler",
  "notes",
];

// 20 MB. Uma estante de dez mil obras dá uns 4 MB de JSON; o que passa
// disso é arquivo que não é backup, e lê-lo inteiro na memória do
// celular trava a aba antes de qualquer mensagem aparecer.
export const TAMANHO_MAX = 20 * 1024 * 1024;

// A versão que este app escreve. Arquivo mais NOVO não é lido: ele pode
// ter campo com outro significado, e adivinhar é pior do que recusar.
export const VERSAO = 1;

/** Só os campos conhecidos, na ordem da lista. */
export function limparObra(obra) {
  const limpa = {};
  for (const campo of CAMPOS_DA_OBRA) {
    if (obra && Object.prototype.hasOwnProperty.call(obra, campo)) limpa[campo] = obra[campo];
  }
  return limpa;
}

/**
 * Só o tamanho, separado: ele é conferido ANTES de ler o arquivo, e ler
 * um de centenas de MB trava a aba no `file.text()` — antes de qualquer
 * mensagem aparecer na tela.
 */
export function problemaNoTamanho(tamanho) {
  if (!(tamanho > TAMANHO_MAX)) return null;
  return `Arquivo grande demais (${Math.round(tamanho / 1048576)} MB; o limite é ${TAMANHO_MAX / 1048576} MB).`;
}

/**
 * O que há de errado com o arquivo inteiro, ou `null` se está bom.
 *
 * Devolve texto para a tela, e não código: quem lê é uma pessoa tentando
 * entender por que o backup dela não entra.
 */
export function problemaNoArquivo(dados, tamanho) {
  const grande = problemaNoTamanho(tamanho);
  if (grande) return grande;
  // A forma antiga era um array solto, e continua entrando: arquivo
  // exportado antes de o campo `versao` existir é backup de alguém.
  if (Array.isArray(dados)) return null;
  if (!dados || typeof dados !== "object") return "Arquivo não é um backup do Estanty.";
  if (!Array.isArray(dados.obras)) return "Arquivo sem a lista de obras.";
  if (dados.versao != null && !(Number(dados.versao) <= VERSAO)) {
    return `Arquivo de uma versão mais nova (${dados.versao}) do que este app entende (${VERSAO}).`;
  }
  return null;
}

/** O que há de errado com UMA obra, ou `null`. */
export function problemaNaObra(obra) {
  if (!obra || typeof obra !== "object" || Array.isArray(obra)) return "não é uma obra";
  const nome = typeof obra.name === "string" ? obra.name.trim() : "";
  if (!nome) return "sem nome";
  if (nome.length > 300) return "nome longo demais";
  if (obra.chapter != null && !Number.isFinite(Number(obra.chapter)))
    return "capítulo não é número";
  if (obra.tags != null && !Array.isArray(obra.tags)) return "etiquetas em formato errado";
  // ---------- o status é conferido AQUI, e não só pelo banco ----------
  // Status que o app não conhece era recusado pelo CHECK do banco, obra
  // por obra, e virava "falha" com a mensagem crua do PostgREST. Aqui
  // vira linha inválida com o motivo em português, antes de qualquer
  // gravação. A lista é a do `STATUS` — `dropado` incluso —, e ausente
  // continua valendo: o banco põe 'lendo', como sempre pôs.
  //
  // O caso real é o arquivo exportado DEPOIS do status-dropado.sql e
  // restaurado num app anterior a ele: lá esta lista não tem `dropado`,
  // e a obra sai do relatório com o motivo, em vez de sumir numa recusa.
  if (obra.status != null && !Object.hasOwn(STATUS, obra.status))
    return `status desconhecido (${String(obra.status).slice(0, 30)})`;
  return null;
}

/**
 * Reparte a lista em três montes ANTES de qualquer gravação: o que vai
 * ser criado, o que já existe, e o que o arquivo trouxe quebrado.
 *
 * A duplicata é pelo nome, como sempre foi — o backup não carrega id.
 *
 * @param {unknown[]} lista
 * @param {{name?: string}[]} obrasAtuais
 */
export function repartir(lista, obrasAtuais) {
  const existentes = new Set(
    (obrasAtuais || []).map((o) =>
      String((o && o.name) || "")
        .toLowerCase()
        .trim()
    )
  );
  const validas = [];
  const invalidas = [];
  let duplicadas = 0;
  // Duas linhas iguais DENTRO do arquivo também são duplicata: sem isto,
  // as duas eram criadas e a estante ficava com a obra repetida.
  const jaVistas = new Set();

  (lista || []).forEach((bruta, i) => {
    const motivo = problemaNaObra(bruta);
    if (motivo) {
      invalidas.push({ linha: i + 1, nome: nomeLegivel(bruta), motivo });
      return;
    }
    const chave = bruta.name.toLowerCase().trim();
    if (existentes.has(chave) || jaVistas.has(chave)) {
      duplicadas++;
      return;
    }
    jaVistas.add(chave);
    validas.push({ linha: i + 1, obra: limparObra(bruta) });
  });

  return { validas, duplicadas, invalidas };
}

const nomeLegivel = (o) => {
  const n = o && typeof o === "object" && typeof o.name === "string" ? o.name.trim() : "";
  return n ? n.slice(0, 80) : "(sem nome)";
};

/**
 * A frase do fim, contando o que aconteceu de verdade.
 *
 * A ordem importa: o que deu ERRADO vem primeiro. "Importadas 3 obras"
 * seguido de "297 falharam" lá no fim é a mesma mentira de antes, com
 * mais palavras.
 */
export function resumo({ criadas = 0, duplicadas = 0, invalidas = 0, falhas = 0 }) {
  const problemas = invalidas + falhas;
  const partes = [];
  if (problemas) partes.push(`${problemas} não ${problemas === 1 ? "entrou" : "entraram"}`);
  if (criadas) partes.push(`${criadas} ${criadas === 1 ? "importada" : "importadas"}`);
  if (duplicadas) partes.push(`${duplicadas} já ${duplicadas === 1 ? "estava" : "estavam"} aqui`);
  if (!partes.length) return "O arquivo não tinha obra nenhuma.";
  return partes.join(", ") + ".";
}

/** O relatório que a pessoa baixa para saber o que não entrou. */
export function relatorio({ invalidas = [], falhas = [] }, quando = new Date()) {
  const linhas = [
    "Relatório de importação — Estanty",
    quando.toISOString(),
    "",
    `Não entraram: ${invalidas.length + falhas.length}`,
    "",
  ];
  if (invalidas.length) {
    linhas.push("--- o arquivo trouxe assim ---");
    for (const i of invalidas) linhas.push(`linha ${i.linha}: ${i.nome} — ${i.motivo}`);
    linhas.push("");
  }
  if (falhas.length) {
    linhas.push("--- o servidor recusou ---");
    for (const f of falhas) linhas.push(`linha ${f.linha}: ${f.nome} — ${f.motivo}`);
  }
  return linhas.join("\n");
}

// ---------- a estante em CSV ----------
// Para abrir numa planilha, não para voltar ao app: a importação só lê
// o JSON. Mesmas colunas do backup, na mesma ordem. As marcas viram uma
// célula só ("ação; drama"), e toda célula com vírgula, aspas ou quebra
// de linha vai entre aspas, com as aspas de dentro dobradas (RFC 4180).
// Uma célula que começa com =, +, - ou @ ganha um apóstrofo na frente:
// sem ele, a planilha executaria o título de uma obra como fórmula.
const celula = (v) => {
  if (v === null || v === undefined) return "";
  let t = Array.isArray(v) ? v.join("; ") : String(v);
  if (/^[=+\-@]/.test(t)) t = `'${t}`;
  return /[",\n\r;]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

/** @param {Record<string, any>[]} obras */
export function paraCsv(obras) {
  const linhas = [CAMPOS_DA_OBRA.join(",")];
  for (const o of obras) linhas.push(CAMPOS_DA_OBRA.map((c) => celula(o[c])).join(","));
  // BOM: sem ele, o Excel abre o arquivo como Latin-1 e "Mangá" vira lixo.
  return "\uFEFF" + linhas.join("\r\n");
}

// ---------- há quanto tempo foi o último backup ----------
// Medido em dias de calendário, não em blocos de 24h: um backup ontem às
// 23h é "ontem" hoje às 8h.
/** @param {number|null} quando  ms @param {Date} [agora] */
export function tempoDesdeBackup(quando, agora = new Date()) {
  if (!quando) return null;
  const dia = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dias = Math.round((dia(agora) - dia(new Date(quando))) / 864e5);
  if (dias <= 0) return "hoje";
  if (dias === 1) return "ontem";
  return `há ${dias} dias`;
}
