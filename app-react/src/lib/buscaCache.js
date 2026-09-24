// ---------- Cache de busca no catálogo ----------
// Toda vez que alguém digita um nome no formulário, o app sai para o
// MangaDex, o AniList ou o TMDB. Digitar "solo lev", apagar, digitar de
// novo e trocar o tipo são quatro requisições para saber a mesma coisa —
// e o catálogo externo não muda de minuto em minuto.
//
// Aqui ficam só as REGRAS, puras: qual é a chave, o que vale guardar,
// quando venceu e o que jogar fora quando encher. Quem guarda de fato é
// o services/buscaCacheService.js, e quem vai à rede continua sendo o
// capitulosService — este arquivo não sabe de nenhum dos dois.
//
// ---------- o que este cache NÃO faz ----------
// Não substitui o `proxyFetch` nem o `criarPorteiro`. O cache fica POR
// FORA: acha, devolve; não acha, deixa a busca de sempre acontecer com
// todos os proxies e toda a espera de 429 que ela já tem. Um cache que
// mexesse nesses dois estaria trocando um problema resolvido por dois.

import { normalizar } from "./helpers";

// 24 horas. O catálogo externo muda — capítulo novo sai, situação da
// publicação vira "finalizada" —, mas não de hora em hora. E o preço de
// um dado velho aqui é pequeno: a sugestão mostra um total defasado que
// a conferida de novidades corrige depois.
export const VALIDADE = 24 * 3600 * 1000;

// O mesmo mínimo do `buscarSugestoes` e do `useSugestoes`. Guardar
// resultado de uma ou duas letras seria guardar "o catálogo inteiro",
// que é o que aquelas buscas devolvem e ninguém usa.
export const MINIMO = 3;

// ---------- quanto tempo parado antes de ir à rede ----------
// Uma busca por tecla afogaria a API: "berserk" são sete requisições
// para uma pergunta só. 600ms é a pausa que separa "ainda digitando" de
// "terminei de digitar".
//
// Mora aqui junto com o `MINIMO` porque os dois respondem à MESMA
// pergunta — quando um texto digitado vira uma consulta de verdade — e
// porque agora são duas telas que precisam concordar: as sugestões do
// formulário e a busca no catálogo da descoberta. Dois números iguais em
// dois arquivos divergem no primeiro ajuste.
export const ATRASO = 600;

// Teto de entradas. localStorage tem uns 5MB no total e é COMPARTILHADO
// com o cache da estante, o das leituras e as preferências — encher com
// busca é roubar espaço de quem já estava lá. Cada entrada guarda até
// cinco sugestões com sinopse; 60 dá alguns poucos KB e cobre bem mais
// buscas do que alguém faz num dia.
export const MAXIMO = 60;

// ---------- A chave ----------
// `normalizar` é o mesmo que a trilha e o ranking usam para decidir se
// duas obras são a mesma. Usá-lo aqui faz "Solo Leveling", "solo
// leveling" e "Solo  Leveling!" caírem na mesma entrada, que é o
// comportamento que interessa: são a mesma pergunta.
//
// O TIPO entra na chave porque a resposta depende dele — o mesmo nome
// procurado como anime e como mangá vai a fontes diferentes e devolve
// totais diferentes. Foi assim que o app um dia gravou contagem de
// capítulo do mangá como total de episódios.
//
// O LIMITE também: pedir 5 e pedir 20 são perguntas diferentes, e
// devolver as 5 guardadas para quem pediu 20 seria devolver menos do
// que o chamador precisa, em silêncio.
/**
 * @param {string} nome
 * @param {string} [tipo]
 * @param {string|number} [limite] discriminante, e nem sempre um número: o
 *   `buscarCapitulos` passa `"capa"` para separar a busca que exige capa
 *   daquela que não exige. Vira texto na chave de qualquer jeito.
 */
export function chaveDeBusca(nome, tipo = "manga", limite = 5) {
  const termo = normalizar(nome);
  if (!termo) return null;
  return `${termo}|${tipo || "manga"}|${limite}`;
}

// Vale guardar esta busca? Curta demais, não — ver MINIMO.
export const valeCachear = (nome) => String(nome || "").trim().length >= MINIMO;

// O termo como o banco compartilhado o guarda: só a parte normalizada da
// chave, sem tipo nem limite. Sai daqui, e não de um `normalizar()`
// solto no serviço, para os dois lados usarem a MESMA definição de
// "mesma busca" — o SQL não normaliza nada, confia nesta função.
export const termoDeBusca = (nome) => normalizar(nome) || null;

// ---------- Uma linha de `midias` no formato de um resultado ----------
// O `buscarCapitulos` devolve `{titulo, total, aprox, pub, capa, generos}`,
// e é esse formato que o formulário lê. O catálogo guarda os mesmos fatos
// com outros nomes.
//
// `aprox` é sempre falso: o total que está no catálogo veio de uma fonte
// que o afirmou, não de uma soma de temporadas — que é o único caso em
// que o app marca "~" (ver lib/tmdb.js).
//
// ---------- o que NÃO vem, e a tela precisa aguentar ----------
// A nota da comunidade. O `averageScore` é buscado e usado na lista de
// sugestões, mas nunca foi gravado — a `midias` não tem coluna para ele,
// e isso está anotado como lacuna desde que o catálogo nasceu. Resultado
// vindo do cache compartilhado não tem estrela, e a linha da sugestão já
// trata isso (`sug.nota ? … : ""`).
export function resultadoDeMidia(linha) {
  if (!linha || !linha.titulo) return null;
  const total = Number(linha.total);
  return {
    titulo: linha.titulo,
    total: isFinite(total) && total > 0 ? total : 0,
    aprox: false,
    pub: linha.pub || "lancamento",
    capa: linha.capa_url || null,
    // O gênero vinha do banco e morria aqui. A coluna existe
    // (`midias.generos`, indexada), a `busca_em_cache` a devolve, e o
    // `catalogo.js` a preenche ao vincular — só esta função não a lia. O
    // efeito era a mesma obra oferecer gênero quando a resposta vinha da
    // rede e nenhum quando vinha do catálogo, sem nada na tela explicando
    // a diferença.
    //
    // Pode vir em inglês (AniList) ou em português (TMDB): quem traduz é
    // o lib/generos.js, na ponta que oferece, e ele aceita as duas.
    generos: Array.isArray(linha.generos) ? linha.generos.filter(Boolean) : [],
    // Marca de procedência. Serve para quem chama saber que este
    // resultado não passou por fonte externa agora — e para o teste
    // poder afirmar isso sem espionar a rede.
    doCatalogo: true,
  };
}

// ---------- É a mesma obra? ----------
// A busca por relevância às vezes acha uma obra parecida (spin-off,
// versão colorida, algo com uma palavra em comum), não a certa. Só
// confia na contagem se o título achado for realmente o que foi
// buscado — senão é melhor devolver nada do que preencher errado.
//
// Morava no capitulosService, só para a resposta da rede. Veio para cá
// quando a linha do catálogo compartilhado passou a ser conferida pela
// MESMA regra (`linhaDoCatalogoConfere`, logo abaixo).
/**
 * @param {string} buscado
 * @param {string|null|undefined} encontrado
 */
export function tituloConfiavel(buscado, encontrado) {
  const a = normalizar(buscado);
  const b = normalizar(encontrado);
  if (!a || !b) return false;
  if (a === b) return true;
  const [menor, maior] = a.length <= b.length ? [a, b] : [b, a];
  return maior.startsWith(menor) && menor.length / maior.length >= 0.6;
}

// ---------- a linha do catálogo é a obra que se procurou? ----------
// O cache compartilhado (`busca_em_cache`) devolve as linhas que ALGUÉM
// escolheu para aquele termo — e esse alguém pode ser um cliente
// adulterado apontando "berserk" para outra obra. O banco não tem como
// provar que a escolha corresponde ao termo; quem lê, tem: é a mesma
// pergunta que a busca na rede já faz.
//
// Os títulos alternativos contam, e são o que mantém o cache útil onde
// ele mais serve: quem digita "attack on titan" e recebe a linha
// "Shingeki no Kyojin" acha o nome em inglês no `titulo_alt`.
//
// Não confere = a linha é ignorada, e a busca segue como se o cache não
// soubesse. Nenhum resultado legítimo da REDE é recusado por isto.
/**
 * @param {string} buscado
 * @param {{ titulo?: string|null, titulo_alt?: unknown } | null | undefined} linha
 */
export function linhaDoCatalogoConfere(buscado, linha) {
  if (!linha) return false;
  if (tituloConfiavel(buscado, linha.titulo)) return true;
  const alternativos = Array.isArray(linha.titulo_alt) ? linha.titulo_alt : [];
  return alternativos.some((t) => typeof t === "string" && tituloConfiavel(buscado, t));
}

// ---------- Venceu? ----------
// Entrada sem carimbo conta como vencida. É de propósito: uma versão
// anterior do app pode ter gravado em outro formato, e tratar o
// desconhecido como velho faz a busca acontecer de novo — que é sempre
// o pior caso aceitável. O contrário (tratar como novo) serviria um
// dado de forma indefinida.
export function venceu(entrada, agora = Date.now(), validade = VALIDADE) {
  if (!entrada || typeof entrada !== "object") return true;
  const em = Number(entrada.em);
  if (!isFinite(em) || em <= 0) return true;
  // Carimbo no FUTURO também vence. Acontece de verdade: o relógio do
  // aparelho volta (fuso, correção automática, virada de ano errada), e
  // sem isto a entrada ficaria válida por 24h a partir de uma data que
  // ainda não chegou.
  if (em > agora) return true;
  return agora - em > validade;
}

// ---------- O que jogar fora quando encher ----------
// Mais velho primeiro, e é a escolha certa aqui: numa lista de buscas o
// que se repete é o que se acabou de digitar (apagar e redigitar o
// mesmo nome), então a entrada recente vale mais que a antiga.
//
// Devolve as CHAVES a remover, não a lista podada: quem chama guarda num
// mapa e precisa saber o que apagar, não receber uma cópia dele.
export function podar(entradas, maximo = MAXIMO) {
  const lista = Object.entries(entradas || {}).filter(([, v]) => v && typeof v === "object");
  if (lista.length <= maximo) return [];
  return lista
    .sort((a, b) => (Number(a[1].em) || 0) - (Number(b[1].em) || 0))
    .slice(0, lista.length - maximo)
    .map(([k]) => k);
}
