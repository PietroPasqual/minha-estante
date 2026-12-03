// ---------- Importar uma lista de fora ----------
// Quem já acompanha em outro site tem uma lista pronta lá — às vezes
// centenas de obras. Recadastrar tudo à mão é o motivo mais comum de
// alguém abrir o app uma vez e não voltar.
//
// Aqui ficam só as REGRAS, puras: como o status de lá vira o status
// daqui, o que uma entrada externa vira como obra, e o que já está na
// estante. Quem fala com a rede é o services/importers/anilist.js; quem
// lê o arquivo é o services/importers/mal.js; quem grava é o
// services/importService.js. Este arquivo não sabe de nenhum dos três.
//
// ---------- o contrato do meio ----------
// Cada importador devolve ENTRADAS neste formato, e é só isto que as
// funções abaixo entendem:
//
//   { fonte, idExterno, titulo, titulos[], tipo, statusExterno,
//     progresso, total, nota, pub, capa, notas, generos[] }
//
// Ter um formato só é o que permite acrescentar uma terceira fonte
// (Kitsu, Trakt) mexendo em um arquivo novo e em nenhum antigo.

import { normalizar } from "./helpers";
import { aOferecer } from "./generos";
import { grafiaDaEstante, semRepetir } from "./tags";

// ---------- Uma tabela de status para as duas fontes ----------
// A chave é o valor da plataforma em MAIÚSCULAS e sem espaço nem hífen,
// então "On-Hold" do MAL e "PAUSED" do AniList entram na mesma tabela
// sem cada importador precisar da sua.
//
// Uma tabela por plataforma seria o caminho natural — e seria o mesmo
// erro que este repositório já pagou duas vezes: a regra espalhada
// garante que a terceira fonte vai esquecer metade dela.
//
// Havia um `arquivar: true` só para DROPPED/Dropped: desistir não era
// pausar, e o único lugar que o app tinha para isso era a tag reservada
// `_arquivada`. Com o status `dropado` (ver STATUS em lib/helpers.js),
// desistir ganhou casa própria DENTRO da estante — e é para lá que
// DROPPED vai, sem arquivar. Arquivar continua sendo decisão da pessoa,
// depois, e a importação não arquiva mais nada.
//
// As obras que já tinham sido importadas como `em_pausa` + `_arquivada`
// ficam como estão. Não há como distinguir, no banco, "veio de um
// DROPPED" de "pausei e arquivei eu mesmo", e migrar no chute mexeria
// na estante de quem fez a segunda coisa. Ver o item 42 do PENDENTE.md.
//
// DROPPED vai para `dropado` com ou sem progresso — a mesma regra do
// resto do app desde 27/09 (Dropado não exige progresso). O capítulo
// não é inventado: quem largou no zero entra no zero.
// prettier-ignore
const MAPA_STATUS = {
  CURRENT:     { status: "lendo" },
  WATCHING:    { status: "lendo" },
  READING:     { status: "lendo" },
  // Relendo é ler. A releitura em si não é importada: `obras.releituras`
  // é coluna opcional (releituras.sql), e mandá-la faria o PostgREST
  // recusar a obra INTEIRA em quem não rodou aquele arquivo.
  REPEATING:   { status: "lendo" },
  PLANNING:    { status: "comecar" },
  PLANTOREAD:  { status: "comecar" },
  PLANTOWATCH: { status: "comecar" },
  COMPLETED:   { status: "finalizado" },
  PAUSED:      { status: "em_pausa" },
  ONHOLD:      { status: "em_pausa" },
  // "dropado" e não "lendo": obra abandonada em `lendo` entraria na
  // conferida diária de capítulos, e cinquenta delas viram cinquenta
  // requisições por dia para saber de obra que ninguém vai ler.
  DROPPED:     { status: "dropado" },
};

export const chaveDeStatus = (bruto) =>
  String(bruto || "")
    .toUpperCase()
    .replace(/[\s_-]/g, "");

// Status que a tabela não conhece vira "comecar" — a fila. É o único
// destino que não afirma nada de errado: não diz que você leu, não diz
// que terminou, não some da estante. Devolver null aqui faria a entrada
// ser DESCARTADA, e perder obra em silêncio é pior que classificá-la na
// prateleira mais neutra.
export function statusDe(bruto) {
  return MAPA_STATUS[chaveDeStatus(bruto)] || { status: "comecar" };
}

// ---------- Já está na estante? ----------
// `normalizar` é o mesmo que a trilha, o ranking e o cache de busca usam
// para decidir se dois nomes são a mesma obra. O backup compara com
// `toLowerCase().trim()`, que é mais frouxo: "Re:Zero" e "re zero"
// passariam como obras diferentes por causa dos dois-pontos.
export const chaveDeObra = (nome) => normalizar(nome);

// Todos os nomes pelos quais a entrada pode já estar salva. O AniList
// devolve inglês, romaji e nativo; quem cadastrou "Kimetsu no Yaiba" à
// mão não quer receber um "Demon Slayer" duplicado.
export function chavesDaEntrada(entrada) {
  const nomes = [entrada && entrada.titulo, ...((entrada && entrada.titulos) || [])];
  const vistas = new Set();
  for (const n of nomes) {
    const k = chaveDeObra(n);
    if (k) vistas.add(k);
  }
  return [...vistas];
}

// ---------- Uma entrada externa vira uma obra ----------
// Só campos que existem em `obras` desde o esquema original. Nada de
// `releituras`, `finalizacoes` ou `midia_id` — são colunas opcionais, e
// uma delas faltando faria o banco recusar a linha inteira.
export function obraDeEntrada(entrada) {
  if (!entrada || !entrada.titulo) return null;

  const { status } = statusDe(entrada.statusExterno);
  const total = inteiroPositivo(entrada.total);
  let chapter = inteiroPositivo(entrada.progresso);

  // Terminou lá, então terminou aqui — com o número no fim. O MAL exporta
  // `my_watched_episodes` em 0 para série que a pessoa marcou como
  // completa sem contar episódio, e sem esta linha a obra chegaria
  // "finalizada no capítulo 0". Pior: a trava de status (lib/releitura.js)
  // só prende obra que chegou ao fim, então a inconsistência ficaria
  // destravada e invisível.
  if (status === "finalizado" && total > 0 && chapter < total) chapter = total;

  // Progresso maior que o total acontece de verdade: a lista de fora está
  // no capítulo 112 e o catálogo dela ainda diz 76. Quem manda é o
  // progresso — ele é o que a PESSOA sabe.
  const last = total > 0 ? Math.max(total, chapter) : null;

  // ---------- o gênero vira tag ----------
  // O dono relatou que a importação não trazia tag nenhuma. A causa
  // estava na consulta do anilist.js, que nunca pedia `genres`; aqui é o
  // outro lado, onde o gênero pedido vira tag de verdade.
  //
  // `aOferecer` e não um `map` próprio: ela já traduz para português e já
  // sabe que "Ação", "ação" e "acao" são o mesmo gênero — a mesma função
  // que a tela de cadastro usa para oferecer gênero do catálogo. Uma
  // segunda ideia de "dois nomes são o mesmo gênero?" divergiria da
  // primeira no dia em que só uma ganhasse tratamento de acento, que é
  // exatamente o estado de que o lib/generos.js saiu.
  //
  // ---------- e por que aqui o gênero ENTRA sozinho ----------
  // No cadastro à mão a regra é o contrário, e está escrita lá: gênero do
  // catálogo é OFERECIDO em botões, nunca aplicado, porque tag é campo da
  // pessoa (ver ObraForm.jsx). A diferença não é descuido, é que lá existe
  // alguém escolhendo UMA obra, e aqui chegam trezentas de uma vez — não
  // há tela em que oferecer, e "oferecer" viraria "não trazer", que é
  // justamente a perda relatada. Quem importa pode apagar a tag depois;
  // quem nunca a recebeu não tem o que apagar.
  const tags = aOferecer(entrada.generos, []);

  const obra = {
    name: String(entrada.titulo).trim(),
    tipo: entrada.tipo || "manga",
    chapter,
    status,
    last_chapter: last,
    tags,
  };

  const nota = Number(entrada.nota);
  if (isFinite(nota) && nota > 0) obra.rating = Math.min(10, Math.round(nota * 10) / 10);
  if (entrada.capa) obra.cover_url = entrada.capa;
  if (entrada.pub) obra.pub_status = entrada.pub;

  // O comentário pessoal cai em `notes`, que é a coluna PRIVADA — nunca
  // sai na estante pública nem no perfil. É o lugar certo: o que a pessoa
  // escreveu para si mesma continua sendo para si mesma.
  const notas = String(entrada.notas || "").trim();
  if (notas) obra.notes = notas;

  return obra;
}

const inteiroPositivo = (v) => {
  const n = Math.floor(Number(v));
  return isFinite(n) && n > 0 ? n : 0;
};

// ---------- A prévia ----------
// Separa o que é novo do que já está na estante, ANTES de gravar
// qualquer coisa. É o passo que existe para ninguém descobrir depois
// que importou trezentas obras repetidas.
//
// `duplicadas` volta com a obra que já existe junto, porque a tela
// mostra as duas lado a lado — sem isso ela teria de procurar de novo.
export function prepararImportacao(entradas, obras) {
  // O gênero importado entra na grafia que a estante já usa: quem escreve
  // "drama" à mão não ganha trezentos "Drama" ao lado (lib/tags.js).
  const naGrafia = grafiaDaEstante(obras);
  const naEstante = new Map();
  for (const o of obras || []) {
    const k = chaveDeObra(o && o.name);
    if (k && !naEstante.has(k)) naEstante.set(k, o);
  }

  const novas = [];
  const duplicadas = [];
  const invalidas = [];
  // A lista de fora repete: a mesma obra sai no export de anime e no de
  // mangá quando alguém acompanha as duas versões, e o XML do MAL às
  // vezes traz a mesma linha duas vezes. Sem isto a segunda passaria,
  // porque na hora da conferência ela ainda não estava na estante.
  const jaVistas = new Set();

  for (const entrada of entradas || []) {
    const obra = obraDeEntrada(entrada);
    if (!obra) {
      invalidas.push(entrada);
      continue;
    }

    const chaves = chavesDaEntrada(entrada);
    const igual = chaves.map((k) => naEstante.get(k)).find(Boolean);
    if (igual) {
      duplicadas.push({ entrada, obra, existente: igual });
      continue;
    }
    if (chaves.some((k) => jaVistas.has(k))) {
      duplicadas.push({ entrada, obra, existente: null });
      continue;
    }

    chaves.forEach((k) => jaVistas.add(k));
    novas.push({ entrada, obra: { ...obra, tags: semRepetir(obra.tags.map(naGrafia)) } });
  }

  return { novas, duplicadas, invalidas };
}

// ---------- O resumo do fim ----------
// X importadas, Y falharam, Z já estavam. Sai daqui, e não de um
// template no componente, porque é a frase que a pessoa lê para saber se
// deu certo — e porque contar errado num `${}` solto é invisível.
export function resumoDaImportacao({ criadas = 0, falhas = 0, duplicadas = 0 } = {}) {
  const partes = [];
  partes.push(criadas === 1 ? "1 obra importada" : `${criadas} obras importadas`);
  if (duplicadas) partes.push(duplicadas === 1 ? "1 já estava" : `${duplicadas} já estavam`);
  if (falhas) partes.push(falhas === 1 ? "1 falhou" : `${falhas} falharam`);
  return partes.join(" · ") + ".";
}
