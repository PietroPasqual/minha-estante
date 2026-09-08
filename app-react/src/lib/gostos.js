import { escreverJson, lerJson } from "./armazenamento";
import { generosMaisLidos, generosMelhorAvaliados } from "./estatisticas";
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
 * @returns {{ genero: string, motivo: string, base: string }[]}
 */
export function generosParaVoce(obras, escolhidos = []) {
  // O que a pessoa escolheu vem primeiro, e sem concorrência: ela acabou
  // de dizer o que quer, e a estante dela é justamente o que ainda não
  // existe quando essa escolha é feita.
  const marcados = (escolhidos || []).filter(Boolean).map((genero) => ({
    genero,
    motivo: `Porque você escolheu ${genero}`,
    base: "escolhido",
  }));
  if (marcados.length) return marcados.slice(0, QUANTOS_GENEROS);

  const porNota = generosMelhorAvaliados(obras).map((g) => ({
    genero: g.genero,
    motivo: `Porque você avaliou bem obras de ${g.genero}`,
    base: "notas",
  }));
  if (porNota.length) return porNota.slice(0, QUANTOS_GENEROS);

  // Sem nota suficiente, o que sobra é a contagem — e a frase muda junto,
  // porque ter cinco de um gênero não é o mesmo que gostar deles.
  return generosMaisLidos(obras)
    .filter((g) => g.n >= MINIMO_NA_ESTANTE)
    .map((g) => ({
      genero: g.genero,
      motivo: `Porque você tem ${g.n} obras de ${g.genero}`,
      base: "estante",
    }))
    .slice(0, QUANTOS_GENEROS);
}

// ---------- em que tipo recomendar ----------
// Os tipos que a fonte de candidatos cobre de verdade (ver
// `popularesPorGenero`). A recomendação sai em TODOS os que a estante
// tiver — mangá e anime juntos, se a estante tiver os dois — e não só no
// mais frequente; travar num só era a queixa que esta lista resolve.
// Quem só tem série e filme não recebe recomendação de anime com
// rótulo de série: recebe a seleção alternativa, que a tela identifica
// como tal.
export const TIPOS_RECOMENDAVEIS = ["manga", "anime", "livro"];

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

// ---------- a franquia, para não recomendar a mesma coisa cinco vezes ----------
// "Fate/stay night", "Fate/Zero" e "Fate/Apocrypha" são três respostas à
// mesma pergunta. Sem corte, o gênero favorito de alguém devolve a
// franquia inteira e a seção vira uma prateleira só.
//
// A chave é a primeira palavra do título normalizado. É grosseira de
// propósito: dá para errar para menos (duas obras diferentes que começam
// igual perdem uma), e errar para menos aqui custa um card; errar para
// mais custa a seção inteira falando de uma coisa só.
export const franquiaDe = (titulo) => normalizar(titulo).split(" ")[0] || "";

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
    generos: (preferencias.generos || []).slice(0, QUANTOS_GENEROS),
  };
  escreverJson(chave(userId), limpo);
  return limpo;
}
