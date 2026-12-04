import { escreverJson, lerJson } from "./armazenamento";
import { generosMaisLidos, generosMelhorAvaliados } from "./estatisticas";
import { generoDoAniList, generoDoTmdb } from "./generos";
import { normalizar } from "./helpers";

// ---------- O que dá para dizer sobre o gosto de alguém ----------
// A recomendação deste app não adivinha: ela lê o que a pessoa já fez e
// diz, em voz alta, qual regra usou. "Porque você avaliou bem obras de
// Fantasia" só pode aparecer se foi ISSO que ordenou a lista — a frase é
// a regra escrita, e não um enfeite ao lado dela.
//
// Por isso os sinais são três, e cada um tem a sua frase:
//
//   notas      gêneros com nota alta e nota SUFICIENTE (o mínimo de três
//              obras avaliadas é do `lib/estatisticas.js`, e o motivo
//              está lá: com uma obra nota 10, o gênero lidera para
//              sempre e a lista fala do acaso).
//   estante    gêneros que se repetem na estante, quando ainda não há
//              nota bastante. Diz menos, e a frase diz menos também.
//   escolhido  o que a pessoa marcou à mão, para quem acabou de chegar.
//
// Sem nenhum dos três não há recomendação — e a tela mostra outra coisa,
// dizendo que é outra coisa. Ver `ParaVoce.jsx`.

// Quantos gêneros viram consulta. Dois, e não um: com um só, a seção
// inteira é do mesmo gênero, e "diversificar" vira palavra vazia. Três
// seriam três requisições ao catálogo por abertura da aba.
export const QUANTOS_GENEROS = 2;

// ---------- e quantos a pessoa ESCOLHE à mão ----------
// Três. É o que a entrada pede ("três coisas de que você gosta", o item
// UX 04 de `docs/VALIDACAO-UX-UI.md`) e o que o Para você aceita. Com a
// escolha à mão as três viram consulta, e não só as duas primeiras:
// quem escolheu à mão quase sempre é conta nova, sem obra avaliada, e
// então nenhuma consulta de semente sai junto — a terceira pergunta ocupa
// o lugar que a semente teria, e a terceira escolha não fica guardada à
// toa.
export const QUANTOS_ESCOLHIDOS = 3;

// Os gêneros oferecidos a quem ainda não tem estante: no Para você e na
// entrada (`OnboardingInicial`). Poucos e conhecidos, e todos existem na
// fonte de candidatos (ver `generoDoAniList`): uma escolha que não
// devolve nada seria pior que nenhuma escolha. Uma lista só para as duas
// telas — duas cópias divergiriam, e um gênero escolhido na entrada
// sumiria dos chips do Para você.
export const GENEROS_PARA_COMECAR = [
  "Ação",
  "Aventura",
  "Comédia",
  "Drama",
  "Fantasia",
  "Romance",
  "Terror",
];

// Abaixo disto a estante não fala: duas obras não são um gosto, são duas
// obras. O número é o mesmo `MINIMO_POR_GENERO` do lib/estatisticas.js
// por coerência — lá ele separa "gosto" de "acaso" pela mesma razão.
const MINIMO_NA_ESTANTE = 2;

/**
 * Os gêneros que valem uma recomendação, do mais forte ao menos, cada um
 * com a frase que EXPLICA por que ele está aqui.
 *
 * @param {object[]} obras
 * @param {string[]} escolhidos  gêneros marcados à mão (ver `lerEscolhas`)
 * @param {number} quantos  quantos devolver. O padrão é o que vira
 *   consulta; quem precisa do RANKING inteiro (para escolher por tipo,
 *   ver `generosDoTipo`) pede mais.
 * @returns {{ genero: string, motivo: string, base: string }[]}
 */
export function generosParaVoce(obras, escolhidos = [], quantos = QUANTOS_GENEROS) {
  // O que a pessoa escolheu vem primeiro, e sem concorrência: ela acabou
  // de dizer o que quer, e a estante dela é justamente o que ainda não
  // existe quando essa escolha é feita.
  const marcados = (escolhidos || []).filter(Boolean).map((genero) => ({
    genero,
    motivo: `Porque você escolheu ${genero}`,
    base: "escolhido",
  }));
  if (marcados.length) return marcados.slice(0, Math.max(quantos, QUANTOS_ESCOLHIDOS));

  const avaliados = generosMelhorAvaliados(obras, Infinity);
  const porNota = avaliados
    .filter((g) => g.media >= NOTA_DE_SEMENTE)
    .map((g) => ({
      genero: g.genero,
      motivo: `Porque você avaliou bem obras de ${g.genero}`,
      base: "notas",
    }));
  if (porNota.length) return porNota.slice(0, quantos);

  // Sem nota suficiente, o que sobra é a contagem — e a frase muda junto,
  // porque ter cinco de um gênero não é o mesmo que gostar deles.
  const semSinalPositivo = new Set(avaliados.map((g) => g.genero));
  return generosMaisLidos(obras)
    .filter((g) => g.n >= MINIMO_NA_ESTANTE && !semSinalPositivo.has(g.genero))
    .map((g) => ({
      genero: g.genero,
      motivo: `Porque você tem ${g.n} obras de ${g.genero}`,
      base: "estante",
    }))
    .slice(0, quantos);
}

// ---------- em que tipo recomendar ----------
// TODOS eles, agora. A recomendação sai em todos os tipos que a estante
// tiver — travar num só era a primeira queixa, e deixar série, dorama e
// filme de fora era a segunda.
//
// O que mudou para eles entrarem: cada tipo tem uma fonte que o cobre de
// VERDADE. Mangá, anime e livro perguntam ao AniList; série, dorama e
// filme perguntam ao TMDB, pelo /discover (ver `popularesPorGeneroTmdb`).
// Antes disso, "recomendar série" só podia significar pedir ANIME ao
// AniList e pendurar o rótulo errado — e não recomendar era melhor.
export const TIPOS_RECOMENDAVEIS = ["manga", "anime", "livro", "serie", "dorama", "filme"];

// Quem pergunta pelo tipo: o AniList entende mangá, anime e livro; o
// TMDB entende série, dorama e filme. Está aqui, e não espalhado em
// `if`s pelo hook, porque "quem responde por este tipo?" é UMA pergunta.
export const FONTE_DO_TIPO = {
  manga: "anilist",
  anime: "anilist",
  livro: "anilist",
  serie: "tmdb",
  dorama: "tmdb",
  filme: "tmdb",
};

// ---------- o que a fonte daquele tipo ENTENDE por este gênero ----------
// O nome que o AniList compara, o número que o TMDB compara, ou `null`
// quando ela não tem equivalente honesto — "Terror" não existe na lista
// de série do TMDB, e pedir o id de outro gênero traria uma lista que
// não é a pedida.
export function generoNaFonteDe(genero, tipo) {
  return FONTE_DO_TIPO[tipo] === "tmdb" ? generoDoTmdb(genero, tipo) : generoDoAniList(genero);
}

// ---------- e por isso o gênero se escolhe POR TIPO ----------
// Os dois gêneros mais fortes da estante iam para TODOS os tipos, e isso
// tinha um efeito que só aparecia em uso: uma estante de mangá e anime
// costuma ranquear "Sobrenatural", "Psicológico", "Cotidiano" — palavras
// do vocabulário do AniList, que a lista de gêneros do TMDB não tem. Com
// as duas primeiras assim, série e filme não perguntavam NADA, e a tela
// dizia "você já tem (ou já dispensou) o que este gênero devolveu": uma
// frase sobre a estante da pessoa, dita porque pergunta nenhuma foi
// feita.
//
// Agora cada tipo desce o ranking até achar os que a fonte dele sabe
// responder. "Ação", "Fantasia" e "Drama" quase sempre estão lá, e a
// recomendação de série deixa de depender de a estante de mangá ranquear
// exatamente as palavras que o TMDB conhece.
//
// Quando NEM ASSIM sobra gênero, a lista vazia é a resposta certa — e
// quem chama precisa saber que ela veio de "não havia o que perguntar",
// e não de "não sobrou nada". Ver `tiposSemGenero` no `useParaVoce`.
export function generosDoTipo(
  ranking,
  tipo,
  quantos = ranking && ranking[0] && ranking[0].base === "escolhido"
    ? QUANTOS_ESCOLHIDOS
    : QUANTOS_GENEROS
) {
  return (ranking || [])
    .filter((g) => g && generoNaFonteDe(g.genero, tipo) != null)
    .slice(0, quantos);
}

// Quando não há estante nenhuma para ler o tipo, mas a pessoa marcou um
// gênero à mão: a escolha dela precisa virar consulta em ALGUM tipo, e
// mangá é o que o resto do app já assume quando o tipo falta (ver
// `tipoDe` no lib/helpers.js). Vale só para a escolha à mão — quem tem
// estante só de série e filme continua sem recomendação individual, que
// é o caso em que um palpite seria mentira.
export const TIPO_PADRAO = "manga";

// Os tipos recomendáveis da estante, do mais frequente ao menos, até
// `max`. Uma estante de mangá e anime devolve os dois — é o que permite
// à seção recomendar nos DOIS, em vez de travar no mais frequente e
// nunca mostrar o resto. `tipoParaVoce`, abaixo, é o caso de um só.
export function tiposParaVoce(obras, max = TIPOS_RECOMENDAVEIS.length) {
  const conta = new Map();
  for (const o of obras || []) {
    const tipo = (o && o.tipo) || "manga";
    if (!TIPOS_RECOMENDAVEIS.includes(tipo)) continue;
    conta.set(tipo, (conta.get(tipo) || 0) + 1);
  }
  // Empate resolvido pela ordem de `TIPOS_RECOMENDAVEIS`, e não pelo
  // acaso da iteração: sem isso a seção troca de tipo entre uma abertura
  // e outra, com a mesma estante.
  return [...conta.entries()]
    .sort(
      (a, b) => b[1] - a[1] || TIPOS_RECOMENDAVEIS.indexOf(a[0]) - TIPOS_RECOMENDAVEIS.indexOf(b[0])
    )
    .slice(0, max)
    .map(([tipo]) => tipo);
}

export function tipoParaVoce(obras) {
  return tiposParaVoce(obras, 1)[0] || null;
}

// ---------- a semente: a obra de que você gostou ----------
// O sinal mais forte que este app tem. "Fantasia" cabe em Berserk e em
// Sailor Moon, e quem avalia bem uma raramente quer a outra — o gênero
// diz pouco justamente onde a recomendação precisa dizer muito.
//
// A semente é uma obra SUA com nota alta, e o catálogo responde "quem
// gostou desta, gostou daquelas" (ver `parecidasCom`). A frase que vai
// para a tela é uma afirmação verificável — "Porque você gostou de
// Berserk", e você deu 9 para Berserk —, não uma dedução sobre gosto.
//
// O piso é 8: abaixo disso "gostei" vira força de expressão. E só entra
// obra COM vínculo no catálogo, porque é do vínculo que sai o id que a
// pergunta precisa — quem chama resolve isso (ver `useParaVoce`).
export const NOTA_DE_SEMENTE = 8;

// Quantas sementes viram consulta por rodada. Duas: cada uma é uma
// requisição, e a lista final tem oito lugares — três sementes deixariam
// menos de três vagas para cada uma, e a intercalação perderia sentido.
export const QUANTAS_SEMENTES = 2;

/**
 * As obras que valem uma recomendação por semelhança, da nota mais alta
 * para a mais baixa, cada uma com a frase que a explica.
 *
 * `rodada` gira a lista em vez de cortá-la: apertar "Trocar sugestões"
 * com as mesmas dez obras bem avaliadas deve perguntar por OUTRAS duas,
 * e não repetir as mesmas duas com outra página.
 *
 * @param {object[]} obras
 * @param {number} rodada
 * @returns {{ obra: object, motivo: string, base: string }[]}
 */
export function sementesParaVoce(obras, rodada = 0) {
  const boas = (obras || [])
    .filter((o) => o && o.midia_id && Number(o.rating) >= NOTA_DE_SEMENTE && o.name)
    // Nota primeiro; entre notas iguais, a ordem do id, que é estável —
    // sem desempate fixo a seção troca de semente entre uma abertura e
    // outra com a mesma estante.
    .sort(
      (a, b) => Number(b.rating) - Number(a.rating) || String(a.id).localeCompare(String(b.id))
    );

  if (!boas.length) return [];

  const giro = ((rodada % boas.length) + boas.length) % boas.length;
  const giradas = [...boas.slice(giro), ...boas.slice(0, giro)];

  return giradas.slice(0, QUANTAS_SEMENTES).map((obra) => ({
    obra,
    motivo: `Porque você gostou de ${obra.name}`,
    base: "semente",
  }));
}

// ---------- a franquia, para não recomendar a mesma coisa cinco vezes ----------
// "Fate/stay night", "Fate/Zero" e "Fate/Apocrypha" são três respostas à
// mesma pergunta. Sem corte, o gênero favorito de alguém devolve a
// franquia inteira e a seção vira uma prateleira só.
//
// Só agrupa um prefixo explicitamente separado no título. A primeira
// palavra sozinha confundia obras independentes como "O Hobbit" e
// "O Iluminado". Sem metadados de franquia, preservamos o título inteiro.
export const franquiaDe = (titulo) => {
  const texto = String(titulo || "");
  const prefixo = normalizar(texto.split(/[/:]/)[0]);
  return prefixo.length >= 4 ? prefixo : normalizar(texto);
};

/**
 * Intercala as listas de cada gênero e corta repetição de franquia.
 * Intercalar (e não concatenar) é o que faz a seção começar misturada:
 * concatenadas, os seis primeiros cards seriam todos do primeiro gênero.
 *
 * `titulo` existe porque quem chama nem sempre passa a sugestão crua: o
 * `useParaVoce` embrulha cada item com o motivo que o trouxe, e com o
 * acessador padrão o título saía `undefined` — a franquia virava string
 * vazia e o corte não cortava NADA, em silêncio. Um teste com
 * "Fate/stay night" e "Fate/Zero" na mesma lista é o que segura isso.
 *
 * @param {any[][]} listas
 * @param {number} teto
 * @param {(item: any) => string} titulo
 */
export function diversificar(listas, teto = 8, titulo = (item) => item.titulo) {
  const saida = [];
  const franquias = new Set();
  const maior = Math.max(0, ...listas.map((l) => l.length));

  for (let i = 0; i < maior && saida.length < teto; i++) {
    for (const lista of listas) {
      if (saida.length >= teto) break;
      const item = lista[i];
      if (!item) continue;
      const franquia = franquiaDe(titulo(item));
      if (franquia && franquias.has(franquia)) continue;
      franquias.add(franquia);
      saida.push(item);
    }
  }
  return saida;
}

// ---------- O que a pessoa dispensou, e o que ela escolheu ----------
// Duas preferências pequenas, guardadas no aparelho e PRESAS À CONTA pela
// chave: `descoberta:u1` e `descoberta:u2` são gavetas diferentes, então
// trocar de conta no mesmo telefone não mostra o gosto de quem saiu.
//
// ---------- por que não uma tabela no banco ----------
// Foi a primeira ideia, e ela custa uma migração, uma policy e um serviço
// para guardar "não quero ver isto" — um dado que não sai desta tela,
// não é lido por mais ninguém e não faz falta em outro aparelho (a
// recomendação lá vai ser diferente de qualquer jeito, porque a estante
// é a mesma mas o catálogo do dia não é).
//
// Guardado aqui, a função existe assim que o merge acontece: nada para
// rodar no painel. O custo é honesto e está anotado: dispensar num
// aparelho não dispensa no outro.
//
// O prefixo NÃO é `cache:` de propósito — aquele é varrido no logout
// (`limparCache`), e isto é escolha da pessoa, não resposta de servidor.
const chave = (userId) => `descoberta:${userId}`;

const vazio = { dispensadas: [], generos: [] };

export function lerPreferencias(userId) {
  if (!userId) return vazio;
  const guardado = lerJson(chave(userId), null);
  if (!guardado || typeof guardado !== "object") return vazio;
  return {
    dispensadas: Array.isArray(guardado.dispensadas) ? guardado.dispensadas.filter(Boolean) : [],
    generos: Array.isArray(guardado.generos) ? guardado.generos.filter(Boolean) : [],
  };
}

// Devolve o que ficou gravado, para quem chamou poder desenhar sem uma
// segunda leitura. Sem espaço, desiste em silêncio: perder um "não tenho
// interesse" é menos grave que estourar o armazenamento da estante.
export function gravarPreferencias(userId, preferencias) {
  if (!userId) return vazio;
  const limpo = {
    // Teto para a lista não crescer para sempre num aparelho. As mais
    // antigas saem primeiro: dispensar é sobre o que está sendo mostrado
    // agora, e o catálogo de seis meses atrás já mudou.
    dispensadas: (preferencias.dispensadas || []).slice(-200),
    generos: (preferencias.generos || []).slice(0, QUANTOS_ESCOLHIDOS),
  };
  escreverJson(chave(userId), limpo);
  return limpo;
}
