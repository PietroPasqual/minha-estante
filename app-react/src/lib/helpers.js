import { prefereTemaEscuro } from "./media";
import { escrever, ler, remover } from "./armazenamento";
// ---------- Constantes e utilitários ----------
// Espelham o app antigo, mas sem SVG em string: os ícones agora são
// componentes React (veja components/Icons.jsx).

// ---------- Os cinco status ----------
// A ORDEM aqui não é enfeite: a barra de seleção monta os botões de
// mover em lote com `Object.keys(STATUS)`, e as abas da estante seguem
// a mesma sequência. `em_pausa` entra ANTES de "finalizado" porque é
// onde ela cai na história de uma obra.
//
// O quadro kanban montava as colunas daqui também, e era dele que vinha
// a segunda metade da justificativa: a coluna ficava o mais perto
// possível de "lendo", que era de onde se arrastava para ela. O quadro
// saiu (ver `VIEWS` no uiSlice.js) e esse motivo saiu junto — a ordem
// fica pelo primeiro, que basta.
//
// `em_pausa`, e não `pausada`: `obras.pub_status` já usa 'pausada' para
// dizer que a OBRA está em hiato no mundo (o autor parou de publicar).
// Este aqui fala de VOCÊ — parou de ler, pretende voltar. Dois valores
// iguais em colunas diferentes da mesma tabela seria confusão barata de
// evitar agora e cara de desfazer depois. Ver lib/publicacao.js.
//
// E "abandonada" não entra: já existe, como a tag reservada `_arquivada`
// (lib/arquivo.js). Desistir e pausar são coisas diferentes, e só uma
// faltava.
//
// ---------- `dropado`, e por que não é a `_arquivada` ----------
// A frase acima valia enquanto "desisti" não tinha lugar na estante. O
// dono pediu que tivesse: "Dropado" é "comecei e decidi parar", e a
// obra CONTINUA à vista — nas abas, no card, na estante pública, nas
// estatísticas. A `_arquivada` é o contrário: tira a obra da estante. As
// duas convivem, e uma não substitui a outra (ver supabase/
// status-dropado.sql e o item 42 do PENDENTE.md).
//
// Ele vale para todas as mídias porque `STATUS` é um objeto só para os
// seis tipos. Um status por tipo seria um segundo sistema de status, e
// o app já pagou caro por regra espalhada.
//
// ---------- onde o Dropado entra na ordem ----------
// Lendo, Fila, Em pausa, Dropado, Finalizado — pedido do dono. Entre Em
// pausa e Finalizado pelo mesmo motivo que pôs `em_pausa` ali: é onde
// ele cai na história de uma obra. Pausar, dropar e finalizar são as
// três saídas de "Lendo", da mais reversível para a menos.
//
// `comecar` continua sendo o VALOR do banco; só o rótulo virou "Fila".
// Trocar o valor pediria migrar toda linha de toda estante, backup
// antigo incluso, para mudar uma palavra da tela.
export const STATUS = {
  lendo: { label: "Lendo" },
  comecar: { label: "Fila" },
  em_pausa: { label: "Em pausa" },
  dropado: { label: "Dropado" },
  finalizado: { label: "Finalizado" },
};

// `re*` são para o fluxo de releitura: "Reler" num dorama está errado, e
// "leitura" também. Ficam aqui junto do `verbo` porque é o mesmo
// problema — o app fala de mangá e de série com as mesmas palavras, e
// quase todas as que servem para um soam estranhas para o outro.
//
//   infinitivo o diário                   -> "começou a LER" / "a VER"
//   reVerbo   o botão do card             -> "Reler" / "Rever"
//   reTitulo  o cabeçalho do histórico    -> "Quantas vezes você já leu"
//   reNome    cada linha da lista         -> "3ª leitura" / "3ª vez"
//   rePassado o resumo do perfil          -> "Releu 3 obras" / "Reviu 3 obras"
// Alinhada à mão, e o `prettier-ignore` existe para continuar assim.
// Esta tabela é lida por COLUNA — "dorama usa ep. ou cap.?", "quais
// tipos têm temporada?" — e uma propriedade por linha transformaria
// seis linhas de resposta imediata em setenta e duas de rolagem.
// ---------- `unidadeLonga` diz a POSIÇÃO, `rotuloTotal` diz o TODO ----------
// Eram a mesma palavra, e para filme isso saía errado nos dois sentidos:
// o botão pedia "Buscar minutos e capa" e o campo do fim dizia "Minuto
// final". A duração de um filme não é um minuto — é a soma deles.
//
// `unidadeLonga` fica com a posição ("Minuto atual", "Capítulo inicial"),
// que é onde ela sempre esteve certa. `rotuloTotal` é o nome do fim da
// obra, e é o que aparece no botão de busca e no campo do total.
//
// Ele já vem com a palavra "final" embutida em vez de ser montado por
// concatenação, porque "Duração final" não existe — é só "Duração".
//
// ---------- livro conta PÁGINA, e não capítulo ----------
// Decisão do dono, depois de ver a busca de livro funcionando: ninguém
// diz "estou no capítulo 12" de um romance, diz a página. É a mesma
// forma que o `filme` já usava — ele guarda MINUTOS na coluna `chapter`,
// com `minutos: true` de marca —, então `paginas: true` segue o
// precedente.
//
// A coluna do banco continua sendo `chapter` nos três casos. Ela nunca
// significou "capítulo" de verdade: significa "a unidade de progresso
// deste tipo", e é este mapa que diz qual é.
//
// Duas consequências ficam registradas, e nenhuma é nova:
//
//   A contagem de "capítulos lidos" das estatísticas soma o `delta` de
//   qualquer tipo, então ela já misturava minutos de filme. Página entra
//   na mesma imprecisão — não numa nova.
//
//   Livro que já estava na estante teve o número reinterpretado: quem
//   marcou "capítulo 5" passa a ler "página 5". Não há migração possível
//   sem adivinhar o que a pessoa quis dizer, e adivinhar seria pior.
// prettier-ignore
export const TIPOS = {
  manga:  { label: "Mangá/Manhwa", emoji: "📚", unidade: "cap.", unidadeLonga: "Capítulo", rotuloTotal: "Capítulo final", temporadas: false, verbo: "Lendo", infinitivo: "ler",
            reVerbo: "Reler", reTitulo: "Quantas vezes você já leu", reNome: "leitura", rePassado: "Releu" },
  serie:  { label: "Série/TV",     emoji: "📺", unidade: "ep.",  unidadeLonga: "Episódio", rotuloTotal: "Episódio final", temporadas: true,  verbo: "Vendo", infinitivo: "ver",
            reVerbo: "Rever", reTitulo: "Quantas vezes você já viu", reNome: "vez",     rePassado: "Reviu" },
  dorama: { label: "Dorama",       emoji: "🎭", unidade: "ep.",  unidadeLonga: "Episódio", rotuloTotal: "Episódio final", temporadas: true,  verbo: "Vendo", infinitivo: "ver",
            reVerbo: "Rever", reTitulo: "Quantas vezes você já viu", reNome: "vez",     rePassado: "Reviu" },
  anime:  { label: "Anime",        emoji: "🌸", unidade: "ep.",  unidadeLonga: "Episódio", rotuloTotal: "Episódio final", temporadas: true,  verbo: "Vendo", infinitivo: "ver",
            reVerbo: "Rever", reTitulo: "Quantas vezes você já viu", reNome: "vez",     rePassado: "Reviu" },
  filme:  { label: "Filme",        emoji: "🎬", unidade: "min",  unidadeLonga: "Minuto", rotuloTotal: "Duração", temporadas: false, verbo: "Vendo", infinitivo: "ver", minutos: true,
            reVerbo: "Rever", reTitulo: "Quantas vezes você já viu", reNome: "vez",     rePassado: "Reviu" },
  livro:  { label: "Livro",        emoji: "📖", unidade: "pág.", unidadeLonga: "Página", rotuloTotal: "Páginas", temporadas: false, verbo: "Lendo", infinitivo: "ler", paginas: true,
            reVerbo: "Reler", reTitulo: "Quantas vezes você já leu", reNome: "leitura", rePassado: "Releu" },
};

// ---------- a cor da lombada é a da MÍDIA ----------
// Cada tipo recebe um dos oito marcos da sequência, sempre o mesmo, em
// todos os modos da estante (grade, lista e compacto). A cor diz o que é a
// obra antes de o nome ser lido, e a nota não entra. Os marcos já são
// escolhidos para ler sobre a superfície (ver index.css).
export const LOMBADA = {
  manga: "var(--marco-1)",
  serie: "var(--marco-5)",
  dorama: "var(--marco-8)",
  anime: "var(--marco-7)",
  filme: "var(--marco-3)",
  livro: "var(--marco-4)",
};
export const lombadaDe = (it) => LOMBADA[it && it.tipo] || LOMBADA.manga;

export const ABAS = [
  { id: "todos", label: "Todos" },
  { id: "lendo", label: "Lendo" },
  { id: "comecar", label: "Fila" },
  { id: "em_pausa", label: "Em pausa" },
  { id: "dropado", label: "Dropados" },
  { id: "finalizado", label: "Finalizados" },
  { id: "favoritos", label: "★ Favoritos" },
];

export const VAZIO = {
  todos: [
    "Estante vazia.",
    "Toque em + para adicionar mangá, série, dorama, anime, filme ou livro.",
    "(⊙_⊙)",
  ],
  lendo: [
    "Nada em leitura por aqui.",
    "Adicione a obra que você está acompanhando agora.",
    "(＞﹏＜)",
  ],
  comecar: [
    "Sua fila está vazia.",
    "Salve aqui os títulos que você quer começar depois.",
    "(・_・;)",
  ],
  em_pausa: [
    "Nada em pausa.",
    "Parou uma obra no meio e pretende voltar? Mova ela para cá — ela sai da aba Lendo sem sair da estante.",
    "(￣～￣;)",
  ],
  dropado: [
    "Nada dropado.",
    "Começou uma obra e decidiu parar? Marque como Dropado — ela continua na estante, com o progresso onde você parou.",
    "(╯°□°)╯",
  ],
  finalizado: [
    "Nenhuma obra finalizada ainda.",
    "Quando terminar uma leitura, mova ela para cá.",
    "(￣^￣)ゞ",
  ],
  favoritos: [
    "Nenhum favorito marcado.",
    "Toque na ★ de qualquer obra para destacá-la aqui.",
    "(☆ω☆)",
  ],
  busca: ["Nada encontrado", "Nenhuma obra com esse filtro nesta aba.", "(¬_¬ )"],
  arquivo: [
    "Arquivo vazio.",
    "Obras arquivadas ficam guardadas aqui, fora da estante.",
    "(－_－) zzZ",
  ],
};

// Formata capítulo (tira decimal desnecessário).
export const fmtChap = (n) => (n === null || n === undefined || isNaN(n) ? "0" : String(Number(n)));

// Config do tipo de mídia de uma obra (cai em mangá se inválido).
export const tipoDe = (it) => TIPOS[it && it.tipo] || TIPOS.manga;

// ---------- A unidade de um CONJUNTO de obras ----------
// A pasta, a barra da estante e a estante pública somavam o `chapter` de
// todas as obras e escreviam "cap." em cima. Numa pasta de anime saía
// "30 cap.", e o card logo abaixo dizia "EP." — o mesmo número com dois
// nomes.
//
// Pior que o rótulo é a conta: somar capítulo de mangá com episódio de
// anime e MINUTO de filme dá um número que não quer dizer nada. Então
// aqui o total é separado por unidade, e cada parte sai com o nome
// certo. Estante só de mangá continua vendo uma linha só, como antes.
//
// A ordem vem de TIPOS, não da estante: assim "cap. · ep." não vira
// "ep. · cap." só porque você adicionou uma obra nova.
export function somaPorUnidade(obras) {
  const totais = new Map();
  for (const o of obras || []) {
    const { unidade } = tipoDe(o);
    const n = Number(o && o.chapter) || 0;
    if (n > 0) totais.set(unidade, (totais.get(unidade) || 0) + n);
  }
  const ordem = [...new Set(Object.values(TIPOS).map((t) => t.unidade))];
  return ordem
    .filter((u) => totais.has(u))
    .map((unidade) => ({ unidade, total: totais.get(unidade) }));
}

// "210 cap. · 130 ep." — vazio quando ninguém leu nada ainda, para a
// linha não mostrar um "0 cap." que não informa nada.
export const totalLido = (obras) => frasePorUnidade(somaPorUnidade(obras));

// ---------- a mesma frase, a partir de somas já feitas ----------
// O ranking passou a somar no BANCO (resumo_dos_amigos), e o que volta
// de lá é tipo → total. A unidade continua sendo decisão de tela: esta
// tabela é a única que sabe que "manga" se conta em "cap." e "filme" em
// "min", e duplicá-la no SQL faria as duas divergirem no dia em que um
// tipo novo aparecesse.
/**
 * @param {Record<string, number>} porTipo
 * @returns {string}
 */
export function totalLidoDeTipos(porTipo) {
  const totais = new Map();
  for (const [tipo, n] of Object.entries(porTipo || {})) {
    const unidade = (TIPOS[tipo] || TIPOS.manga).unidade;
    const soma = Number(n) || 0;
    if (soma > 0) totais.set(unidade, (totais.get(unidade) || 0) + soma);
  }
  // A ordem vem de TIPOS, igual ao `somaPorUnidade`.
  const ordem = [...new Set(Object.values(TIPOS).map((t) => t.unidade))];
  return frasePorUnidade(
    ordem.filter((u) => totais.has(u)).map((unidade) => ({ unidade, total: totais.get(unidade) }))
  );
}

const frasePorUnidade = (partes) =>
  partes.map(({ unidade, total }) => `${fmtChap(total)} ${unidade}`).join(" · ");

// "Lendo" vira "Vendo" em séries/animes/filmes.
export const statusLabel = (it, k) => {
  if (k === "lendo") return tipoDe(it).verbo || "Lendo";
  return STATUS[k] ? STATUS[k].label : k;
};

// ---------- O que o amigo está fazendo com a obra ----------
// A frase da atividade e do chat era um `status === "finalizado" ?
// "finalizou" : "está lendo"` — escrito duas vezes, em componentes
// diferentes. Com três status isso já mentia: obra na FILA aparecia
// como "está lendo". Com "em pausa" mentiria de novo.
// Alinhada à mão: com os verbos e os emojis em coluna dá para conferir
// de um relance que os cinco status têm frase própria — que é
// justamente o bug que esta tabela veio consertar.
//
// A Fila mudou de rótulo e NÃO de frase: "quer começar" continua
// dizendo o que a obra na fila é, e "está na fila" leria como fila de
// banco. O Dropado ganha "dropou", no pretérito como "pausou" e
// "finalizou" — é uma decisão que a pessoa tomou, não um estado.
// prettier-ignore
export const ATIVIDADE = {
  lendo:      { verbo: "está lendo",   emoji: "📖" },
  comecar:    { verbo: "quer começar", emoji: "🔖" },
  em_pausa:   { verbo: "pausou",       emoji: "⏸" },
  dropado:    { verbo: "dropou",       emoji: "🛑" },
  finalizado: { verbo: "finalizou",    emoji: "🏁" },
};

// "Fulano está lendo Round 6" para um dorama é o mesmo erro do "cap."
// num anime. Antes o verbo não variava porque a consulta da atividade
// não trazia a coluna `tipo`; agora traz (socialService.obrasDeVarios).
//
// A obra é OPCIONAL: sem ela o verbo é o de leitura, que é o que a tela
// mostrava antes. Só "lendo" muda — "quer começar", "pausou", "dropou"
// e "finalizou" servem igual para mangá e para série.
//
// Status estranho (backup antigo, linha importada) cai em "está lendo",
// que é o que a tela mostrava antes para qualquer coisa.
export const atividadeDe = (status, obra = null) => {
  const base = ATIVIDADE[status] || ATIVIDADE.lendo;
  if (!obra || base.verbo !== ATIVIDADE.lendo.verbo) return base;
  return tipoDe(obra).verbo === "Vendo" ? { verbo: "está vendo", emoji: "📺" } : base;
};

// Tempo relativo curto ("agora", "há 2h", "há 3 d").
export const tempoRel = (iso) => {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min}min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h}h`;
  return `há ${Math.floor(h / 24)} d`;
};

// Domínio do link, sem "www." (mostrado no botão Ler).
export const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch (e) {
    return "link";
  }
};

// Porcentagem lida, considerando o capítulo inicial.
export const progressoDe = (it) => {
  if (!it.last_chapter) return null;
  const ini = Number(it.first_chapter) || 0;
  const fim = Number(it.last_chapter);
  const span = fim - ini;
  const atual = Number(it.chapter || 0);
  const pct =
    span > 0 ? Math.max(0, Math.min(100, ((atual - ini) / span) * 100)) : atual >= fim ? 100 : 0;
  return pct;
};

// Normaliza o @nick: minúsculas, sem acento, só letras/números/underline.
export const limparNick = (v) =>
  String(v || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 20);

// Tema: lê, aplica e alterna (mesma chave do app atual).
export const temaAtual = () => ler("me-theme") || (prefereTemaEscuro() ? "dark" : "light");

export const aplicarTema = (t) => {
  document.documentElement.setAttribute("data-theme", t);
  escrever("me-theme", t);
  avisarTema();
};

// ---------- a terceira escolha: acompanhar o aparelho ----------
// "sistema" não grava tema nenhum: tira a chave e o `data-theme`, e o
// `@media (prefers-color-scheme: dark)` do index.css — o mesmo bloco que
// já valia para quem nunca tocou no botão — decide sozinho, inclusive
// quando o aparelho troca de modo com o app aberto.
export const EVENTO_TEMA = "estanty:tema";
const avisarTema = () => {
  try {
    window.dispatchEvent(new Event(EVENTO_TEMA));
  } catch {
    /* sem janela (teste de servidor): ninguém para avisar */
  }
};

/** @returns {"light" | "dark" | "sistema"} */
export const preferenciaTema = () => {
  const t = ler("me-theme");
  return t === "light" || t === "dark" ? t : "sistema";
};

/** @param {"light" | "dark" | "sistema"} p */
export const aplicarPreferenciaTema = (p) => {
  if (p !== "sistema") return aplicarTema(p);
  document.documentElement.removeAttribute("data-theme");
  remover("me-theme");
  avisarTema();
};

// Normaliza nomes para comparar obras entre estantes diferentes
// ("Solo Leveling!" e "solo leveling" viram a mesma chave).
export const normalizar = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// ---------- o nome que a pessoa vê de si mesma ----------
// A mesma cadeia de reserva estava escrita em três lugares, e em DUAS
// ordens diferentes: o `Masthead` prefere o `perfil.display_name` e o
// `HeroCard` prefere o do `user`. Nada garante que os dois campos sejam
// iguais — quem troca o nome em Configurações grava no perfil —, então
// as duas telas podem mostrar nomes diferentes ao mesmo tempo.
//
// A ordem daqui é a do `Masthead`, e não é escolha ao acaso: o rodapé do
// rail fica ao LADO dele na mesma tela, e dois nomes diferentes lado a
// lado seriam o defeito mais visível dos dois.
//
// O `HeroCard` fica como está de propósito — trocá-lo é mudar o que uma
// tela já mostra, e isso não é deste item. Fica anotado aqui para quem
// for unificar os três.
export const nomeDeExibicao = (perfil, user) =>
  perfil?.display_name || user?.user_metadata?.display_name || "Leitor";

// A inicial do avatar, quando não há foto. Em maiúscula e uma letra só.
// `[...nome]` e não `nome[0]`: um nome que comece com emoji ou letra
// fora do latim tem primeiro CARACTERE de dois bytes, e cortar por
// índice devolveria meio símbolo.
export const inicialDe = (nome) => [...String(nome || "?").trim()][0]?.toUpperCase() || "?";
