// ---------- O feed: agrupar antes de mostrar ----------
// A tabela `atividades` guarda um evento por vez que algo acontece. A
// tela não mostra um por um — mostra o que dá para ler.
//
// ---------- por que agrupar, se não existe evento por capítulo ----------
// A regra clássica ("quem lê 12 capítulos numa noite geraria 12 posts")
// não se aplica aqui, porque não geramos evento por capítulo: ver o
// cabeçalho de supabase/atividades.sql. Não gerar protege melhor do que
// agrupar depois.
//
// O volume neste app nasce de OUTRO lugar: adicionar obras em lote.
// Importar uma lista, ou passar a tarde cadastrando o que já se lia,
// vira dezenas de `adicionou` no mesmo dia. Sem agrupamento, uma pessoa
// nova enterra o feed de todo mundo no dia em que se cadastra.
//
// ---------- o que se agrupa e o que não ----------
// Só os eventos de VOLUME, e só do mesmo autor, mesmo tipo, mesmo dia:
//
//   adicionou  entra em lote por natureza
//   favoritou  idem — dá para favoritar dez de uma vez
//
// Os outros ficam um por linha, de propósito. "Finalizou 3 obras hoje"
// esconde justamente o que interessa: QUAIS. Terminar uma obra é o
// evento mais raro e mais comentável do app, e amontoá-lo com outros
// dois é jogar fora o motivo de o feed existir.
//
// ---------- o dia é o do relógio de quem lê ----------
// Sempre `diaLocal`, nunca `toISOString().slice(0,10)`. Um evento das
// 22h de terça no Brasil já é quarta em UTC — e o agrupamento por dia
// partiria a noite de alguém em dois. Ver lib/datas.js.

import { diaLocal } from "./datas";
import { trechoDaResenha } from "./resenhas";

// Os tipos que se acumulam. Os outros nunca se juntam.
export const AGRUPAVEIS = new Set(["adicionou", "favoritou"]);

// ---------- O QUE O FEED CARREGA, e nada além disso ----------
// O feed voltou ao app com uma regra nova, pedida pelo dono: ele mostra
// "somente o que cada um viu ou tá vendo, sem ter post além disso".
//
// Esta lista é essa frase escrita em código, e ela é FECHADA:
//
//   iniciou    está vendo — começou a ler/assistir
//   releu      está vendo de novo
//   finalizou  viu — terminou
//
// Tudo o mais que a tabela `atividades` guarda fica de fora, e cada
// exclusão é a mesma decisão vista de um ângulo:
//
//   postou     texto livre; é o "post além disso" em pessoa
//   repostou   empresta a linha do tempo para um post livre alheio
//   listou     é sobre uma COLEÇÃO, não sobre o que se viu
//   avaliou    juízo sobre a obra, não o ato de vê-la
//   resenhou   idem, e é um texto — um post com outro nome
//   favoritou  fala de gosto
//   adicionou  é a fila, não a leitura
//
// A LEITURA é filtrada em dois lugares de propósito: no `paginaDoFeed`
// (que pede ao banco só estes tipos, para a página não vir cheia de
// linha que seria jogada fora) e aqui, como guarda — uma página vinda de
// cache, de um teste ou de um caminho novo não tem como contrabandear um
// post para dentro da tela.
export const TIPOS_DO_FEED = ["iniciou", "releu", "finalizou"];

const DO_FEED = new Set(TIPOS_DO_FEED);

// ---------- e o que ninguém lê também não é GRAVADO ----------
// Na primeira versão desta regra os tipos de fora continuavam sendo
// gravados "para o histórico" — linhas que nenhuma tela e nenhuma
// função do banco liam, crescendo a tabela (e a fila offline) à toa.
//
// Agora só vai para o banco o que alguém consome:
//
//   iniciou, releu, finalizou  o feed (a lista acima)
//   adicionou, avaliou         a `recalcular_em_alta()`, que monta o
//                              For you — ela conta `iniciou`,
//                              `finalizou`, `adicionou` e `avaliou`
//                              (supabase/em-alta.sql). Tirar estes dois
//                              esvaziaria a descoberta.
//
// `favoritou`, `resenhou`, `listou`, `postou` e `repostou` param de
// nascer. A favorita e a resenha continuam gravadas na OBRA, e a lista
// em `colecoes` — o que some é só o anúncio que ninguém mais via. Linhas
// antigas desses tipos: supabase/limpar-atividades-sem-leitor.sql.
export const TIPOS_GRAVADOS = [...TIPOS_DO_FEED, "adicionou", "avaliou"];

const GRAVADOS = new Set(TIPOS_GRAVADOS);

/** @param {string|null|undefined} tipo */
export const vaiParaOBanco = (tipo) => GRAVADOS.has(tipo);

/**
 * Deixa passar só o que alguém viu ou está vendo.
 *
 * Roda ANTES do `agruparFeed`, e não dentro dele: agrupar é sobre
 * VOLUME (ver o cabeçalho lá em cima) e continua valendo para quem
 * quiser agrupar qualquer lista de eventos. Misturar as duas regras na
 * mesma função faria uma mudança de produto — o que o feed mostra —
 * passar a mexer numa peça que só sabe de datas e de contagem.
 *
 * @param {Array<{tipo?: string}|null|undefined>|null|undefined} eventos
 */
export function somenteLeituras(eventos) {
  return (Array.isArray(eventos) ? eventos : []).filter((e) => e && DO_FEED.has(e.tipo));
}

// ---------- O que se publica por padrão ----------
// A mesma lista do DEFAULT em supabase/feed-preferencias.sql, e as duas
// concordam de propósito: quem tem `feed_tipos` nulo (perfil antigo,
// coluna ainda não criada, resposta que não veio) publica exatamente o
// que o banco daria a quem acabou de se cadastrar.
//
// Só dois, e o motivo de cada exclusão está no cabeçalho daquele
// arquivo. O resumo: `avaliou` é juízo e não fato, `adicionou` é o
// volume, `favoritou` fala de gosto, e releitura é íntima.
export const TIPOS_PADRAO = ["iniciou", "finalizou"];

// Publicar é opt-in. `null`/ausente cai no padrão; lista vazia é uma
// escolha legítima ("não publicar nada") e NÃO cai no padrão — por isso
// a checagem é de Array e não de valor-verdade.
//
// `postou` e `repostou` são a exceção: os outros tipos nascem de uma
// mudança AUTOMÁTICA (mudar status, dar nota…) e a preferência decide
// se ela vira post. Publicar e repostar nascem de um BOTÃO — a pessoa
// já decidiu publicar ao apertar o botão, e escondê-lo sem aviso atrás
// de um interruptor que ela nem lembra que existe seria pior do que não
// ter o interruptor.
export function podePublicar(tipo, feedTipos) {
  if (tipo === "postou" || tipo === "repostou") return true;
  const lista = Array.isArray(feedTipos) ? feedTipos : TIPOS_PADRAO;
  return lista.includes(tipo);
}

// ---------- A porta única por onde nasce um evento ----------
// Mesma disciplina do `carimbarFim` em lib/releitura.js, pelo mesmo
// motivo: as mudanças de obra entram por vários caminhos (o card, o
// formulário, o lote), e espalhar "publique isto aqui" por
// todos eles garante que o próximo caminho a existir vai esquecer.
//
// Recebe a obra COMO ESTÁ e os campos que vão ser gravados; devolve os
// eventos que aquela mudança merece. Pura: não sabe de rede, de
// preferência nem de usuário.
export function eventosDe(antes, campos) {
  if (!antes || !campos) return [];
  const eventos = [];
  const evento = (tipo, dados) => eventos.push({ tipo, obra_id: antes.id, dados: dados || {} });

  // `iniciou` é a SAÍDA de "começar", não a entrada em "lendo": quem
  // volta de "em pausa" para "lendo" não começou nada — retomou. Sem
  // essa distinção, pausar e despausar uma obra viraria um "começou a
  // ver" no feed de todo mundo a cada vez.
  if (campos.status === "lendo" && antes.status === "comecar") evento("iniciou");
  // Pelo mesmo motivo, Dropado → Lendo também não é `iniciou`: é
  // retomar. E dropar em si não vira evento nenhum — anunciar "dropou"
  // pediria um tipo novo no `atividades_tipo_check` do banco, e a lista
  // fechada do feed (acima) é "o que cada um viu ou está vendo". Parar
  // não é nenhum dos dois.

  // Atravessar para finalizado, exatamente como o `carimbarFim`: quem
  // já estava lá e é marcado de novo (arrastar dentro da coluna, lote
  // com obras já terminadas) não terminou nada agora.
  if (campos.status === "finalizado" && antes.status !== "finalizado") evento("finalizou");

  // A nota. Só quando MUDA e só quando vira número — apagar a nota não
  // é avaliar, e regravar a mesma nota não é avaliar de novo.
  if ("rating" in campos) {
    const nova = Number(campos.rating);
    if (nova > 0 && nova !== Number(antes.rating)) evento("avaliou", { nota: nova });
  }

  // Favoritar sim, desfavoritar não. Tirar da lista é o tipo de gesto
  // que ninguém quer anunciado.
  if (campos.favorite === true && antes.favorite !== true) evento("favoritou");

  // Releitura: a lista cresceu. O número é o da leitura que começa
  // agora, que é o tamanho da lista + 1.
  if (Array.isArray(campos.releituras)) {
    const antesN = Array.isArray(antes.releituras) ? antes.releituras.length : 0;
    if (campos.releituras.length > antesN) evento("releu", { n: campos.releituras.length + 1 });
  }

  // Resenha: só na PRIMEIRA vez que o campo deixa de estar vazio — a
  // mesma disciplina do favoritou. Reescrever ou completar uma resenha
  // que já existia é edição, não um post novo; sem essa guarda, cada
  // ajuste de frase spammaria o feed de novo.
  if (campos.resenha && !antes.resenha) {
    evento("resenhou", {
      trecho: trechoDaResenha(campos.resenha),
      spoiler: !!campos.resenha_spoiler,
    });
  }

  return eventos;
}

// ---------- O evento de publicar uma lista ----------
// Porta única, como o `eventosDe`. Não fica junto dele porque não há
// obra nenhuma envolvida: `eventosDe` recebe "a obra antes" e "os campos
// que vão ser gravados", e aqui não existe nem um nem outro.
//
// `obra_id` fica nulo, e é isso que torna este evento diferente de todos
// os outros — ver o filtro em `agruparFeed`.
export function eventoDeLista(nome) {
  if (!nome) return [];
  return [{ tipo: "listou", obra_id: null, colecao: nome, dados: {} }];
}

// ---------- O evento de repostar ----------
// Igual ao `eventoDeLista`: sem "antes" nem obra, e por isso separado
// do `eventosDe`. `legenda` vazia é o repost simples (um toque); com
// texto é o "citar" — mesma coluna, mesmo teto de 280 de toda legenda
// do app. Ver supabase/repost.sql para o porquê de `repost_de` ser uma
// referência ao original, e não uma cópia dele.
export function eventoDeRepost(originalId, legenda) {
  if (!originalId) return [];
  const limpo = (legenda || "").trim();
  return [
    {
      tipo: "repostou",
      obra_id: null,
      repost_de: originalId,
      dados: limpo ? { legenda: limpo } : {},
    },
  ];
}

// ---------- O evento de nascimento ----------
// Separado do `eventosDe` porque não há "antes": a obra acabou de
// existir. E é UM evento, nunca dois — a obra adicionada já em leitura
// gera `iniciou` e não `adicionou` + `iniciou`, senão toda obra nova
// ocuparia duas linhas do feed dizendo a mesma coisa.
export function eventoDeCriacao(obra) {
  if (!obra || !obra.id) return [];
  // Obra que já nasce Dropada é o registro de uma desistência, e anunciar
  // "começou a ler" para os amigos seria o contrário do que aconteceu.
  // Nem `adicionou`: ele alimenta o "Em alta" como sinal de interesse, e
  // uma obra largada não é interesse. Ver o `eventosDe` acima.
  if (obra.status === "dropado") return [];
  const tipo = obra.status === "comecar" ? "adicionou" : "iniciou";
  return [{ tipo, obra_id: obra.id, dados: {} }];
}

// Uma linha do feed. `eventos` traz sempre o conjunto — mesmo com um
// só —, para a tela não precisar de dois caminhos de renderização.
const linha = (eventos) => ({
  id: eventos[0].id,
  user_id: eventos[0].user_id,
  tipo: eventos[0].tipo,
  quando: eventos[0].created_at,
  dia: diaLocal(eventos[0].created_at),
  eventos,
  n: eventos.length,
});

// ---------- Agrupa uma página de eventos ----------
// Espera a lista JÁ ordenada do mais recente para o mais antigo, que é
// como o banco devolve (ver o índice em atividades.sql). Não reordena:
// reordenar aqui esconderia um erro de consulta em vez de deixá-lo
// aparecer.
//
// Agrupa só o que está ENCOSTADO. Dois `adicionou` do mesmo dia com um
// `finalizou` no meio continuam duas linhas — juntá-los teria de mover
// um evento para fora do lugar dele na ordem, e a linha do tempo
// deixaria de ser uma linha do tempo.
// ---------- a obra que a RLS escondeu ----------
// Isto era um `obras!inner` na consulta, e o join fazia o banco sumir com
// o evento cuja obra a política esconde — senão ele voltaria com
// `obras: null` e viraria uma linha muda no feed.
//
// O `inner` teve de sair quando nasceu o `listou`, que NÃO é sobre uma
// obra: com ele, todo evento de `obra_id` nulo era descartado pelo
// próprio join, e a lista publicada nunca chegaria ao feed de ninguém.
//
// Então a regra desceu para cá, e a diferença está na segunda metade:
// evento SEM obra passa (não há o que esconder); evento COM obra só
// passa se a obra veio junto.
//
// E ela mora no agrupamento, não na consulta, de propósito: filtrar
// antes faria a página voltar mais curta que o `limite`, e o `temMais` e
// o `cursorDe` leem a página CRUA para decidir o que vem depois. Filtrar
// lá encurtaria o feed sem motivo e, pior, faria o cursor pular as
// linhas escondidas de novo a cada página.
const obraVisivel = (e) => !e.obra_id || !!e.obras;

// O mesmo problema, um andar acima: `repost_de` aponta para OUTRO
// evento, e a RLS dele pode escondê-lo de quem olha (o autor original
// deixou de ser seu amigo, fechou o perfil…). Sem isto, um repost
// viraria "Fulano repostou" apontando para nada — pior que não
// aparecer, porque promete um conteúdo que a tela não tem como mostrar.
const originalVisivel = (e) => !e.repost_de || !!e.original;

export function agruparFeed(eventos) {
  const lista = (Array.isArray(eventos) ? eventos : []).filter(
    (e) => e && e.created_at && obraVisivel(e) && originalVisivel(e)
  );
  const linhas = [];
  let atual = null;

  for (const ev of lista) {
    const podeJuntar =
      atual &&
      AGRUPAVEIS.has(ev.tipo) &&
      atual[0].tipo === ev.tipo &&
      atual[0].user_id === ev.user_id &&
      diaLocal(atual[0].created_at) === diaLocal(ev.created_at);

    if (podeJuntar) {
      atual.push(ev);
    } else {
      atual = [ev];
      linhas.push(atual);
    }
  }
  return linhas.map(linha);
}

// ---------- O cursor ----------
// Paginação por (created_at, id) e nunca por offset. Offset relê e
// descarta as linhas puladas — a página 10 custa dez vezes a página 1 —
// e ainda pula ou repete item quando alguém publica entre uma página e
// outra, que num feed acontece o tempo todo.
//
// O `id` entra junto porque `created_at` EMPATA: uma importação em lote
// grava várias linhas no mesmo instante. Medido contra PostgreSQL 16
// com 25 eventos, seis deles empatados: com o id no cursor, 25 de 25
// vistas e nenhuma repetida; só com `created_at`, 20 de 25 — as cinco
// que sumiram eram as empatadas na borda da página.
//
// Sai do ÚLTIMO EVENTO, não da última linha: a linha agrupada
// representa vários, e usar o primeiro deles mandaria o banco devolver
// de novo os outros do mesmo grupo.
export function cursorDe(eventos) {
  const lista = Array.isArray(eventos) ? eventos : [];
  const ultimo = lista[lista.length - 1];
  if (!ultimo || !ultimo.created_at || !ultimo.id) return null;
  return { created_at: ultimo.created_at, id: ultimo.id };
}

// Se a página veio cheia, há mais para buscar. Vem da contagem de
// EVENTOS e não de linhas: vinte eventos que viraram três linhas ainda
// são uma página cheia, e parar aí deixaria o feed curto sem motivo.
export const temMais = (eventos, limite) => (eventos || []).length >= limite;

// ---------- A frase de cada linha ----------
// Devolve o que vem DEPOIS do nome de quem fez, e um aviso de se o nome
// da obra entra em seguida:
//
//   { acao: "terminou",          comObra: true  }  -> "Ana terminou Berserk"
//   { acao: "adicionou 12 obras", comObra: false }  -> "Ana adicionou 12 obras"
//
// A linha agrupada se basta: "adicionou 12 obras Berserk" não é frase.
// Os nomes das doze aparecem embaixo, se a tela quiser.
//
// Fica aqui e não no componente pelo mesmo motivo do diário: a escolha
// entre "ler" e "ver" é a regra que o resto do app já aplica, e assim
// ela tem teste sem precisar de tela.
export function fraseDoFeed(linha, tipoDaObra) {
  const t = tipoDaObra || {};
  const n = linha.n || 1;
  const dados = (linha.eventos && linha.eventos[0] && linha.eventos[0].dados) || {};

  if (n > 1) {
    // Só `adicionou` e `favoritou` chegam aqui — ver AGRUPAVEIS.
    const verbo = linha.tipo === "favoritou" ? "favoritou" : "adicionou";
    return { acao: `${verbo} ${n} obras`, comObra: false };
  }

  switch (linha.tipo) {
    case "iniciou":
      return { acao: `começou a ${t.infinitivo || "ler"}`, comObra: true };
    case "finalizou":
      return { acao: "terminou", comObra: true };
    case "avaliou":
      // A nota é o assunto da linha; sem ela sobraria "avaliou", que não
      // conta nada que o feed já não tenha contado.
      return { acao: `deu ${dados.nota} para`, comObra: true };
    case "releu": {
      // `n` aqui é o da RELEITURA e vem do `dados` — não confundir com o
      // `linha.n`, que é quantos eventos a linha juntou.
      const vez = Number(dados.n) > 1 ? `${Math.floor(dados.n)}ª` : "2ª";
      return { acao: `começou a ${vez} ${t.reNome || "leitura"} de`, comObra: true };
    }
    case "listou": {
      // O assunto é a COLEÇÃO, não uma obra — por isso o nome entra na
      // própria frase e o `comObra` é falso. Deixar o nome de fora daria
      // "Ana publicou uma lista", que não diz qual.
      const nome = linha.eventos && linha.eventos[0] && linha.eventos[0].colecao;
      return { acao: nome ? `publicou a lista ${nome}` : "publicou uma lista", comObra: false };
    }
    case "favoritou":
      return { acao: "favoritou", comObra: true };
    case "adicionou":
      return { acao: "adicionou", comObra: true };
    case "resenhou":
      return { acao: "resenhou", comObra: true };
    // Post livre: sem obra e sem verbo — o texto (em `dados.legenda`) É
    // o post, não uma legenda em cima de uma frase. `acao` vazia diz à
    // tela para não desenhar a linha "Fulano ___".
    case "postou":
      return { acao: "", comObra: false };
    // Repost: a frase é só "repostou", sem obra — o CONTEÚDO é o
    // original, desenhado à parte pelo FeedCard num cartão aninhado
    // (ele não passa por `fraseDoFeed` de novo; a tela monta uma linha
    // sintética com os dados do original e usa este mesmo switch).
    case "repostou":
      return { acao: "repostou", comObra: false };
    default:
      // Tipo que o banco aceita e esta versão do app ainda não conhece
      // (conquistou). Melhor uma linha sem graça do que uma linha em
      // branco no meio do feed.
      return { acao: "mexeu em", comObra: true };
  }
}
