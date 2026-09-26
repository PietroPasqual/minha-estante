// ---------- Releitura: o fim de uma leitura e o começo da próxima ----------
//
// O app não tinha fluxo de status nenhum: dava para estar em "Finalizado"
// e continuar clicando no −, e não havia como dizer "já li isto três
// vezes" a não ser rebaixando o capítulo à mão e perdendo a informação.
//
// Aqui ficam as três regras, todas puras, para poderem ser testadas sem
// banco e sem tela:
//
//   1. chegouAoFim  -> quando bater no último, a obra finaliza sozinha
//   2. capTravado   -> obra finalizada não mexe mais no capítulo
//   3. reler        -> volta ao começo e GUARDA a data
//
import { tipoDe } from "./helpers";

// O dado mora em `obras.releituras`, uma lista de datas ISO — uma por
// vez que o botão Reler foi usado. Ver supabase/releituras.sql para o
// motivo de ser lista e não contador.

// A coluna pode simplesmente não existir: quem não rodou o
// releituras.sql tem obras sem esse campo, e o app precisa continuar
// funcionando. Tudo aqui trata ausência como "nunca releu".
export function datasDeReleitura(obra) {
  const bruto = obra && obra.releituras;
  if (!Array.isArray(bruto)) return [];
  // Só texto: o CHECK do banco garante isso, mas o cache local do
  // navegador (`cache:obras:<user_id>`) pode ser de uma versão anterior,
  // e uma data inválida virava "Invalid Date" na tela.
  return bruto.filter((d) => typeof d === "string" && d.trim() !== "");
}

// Quantas vezes esta obra foi RElida. Zero para quem leu só uma vez.
export const vezesRelida = (obra) => datasDeReleitura(obra).length;

// ---------- A outra ponta: quando cada leitura TERMINOU ----------
// Mora em `obras.finalizacoes`, lista irmã do `releituras`:
// `finalizacoes[i]` é o fim da leitura i+1. Ver supabase/finalizacoes.sql
// para por que é lista e não um `finalizada_em` só.
//
// Vale a mesma cautela do `releituras`: quem não rodou o SQL tem obras
// sem esse campo, e o cache local do navegador pode ser de uma versão
// anterior. Ausência é tratada como "não sei quando terminou".
export function datasDeFim(obra) {
  const bruto = obra && obra.finalizacoes;
  if (!Array.isArray(bruto)) return [];
  return bruto.filter((d) => typeof d === "string" && d.trim() !== "");
}

const carimbo = (quando) => {
  const d = quando instanceof Date ? quando : new Date(quando);
  return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
};

// ---------- A porta única por onde `finalizacoes` cresce ----------
// Há vários caminhos para uma obra virar "Finalizado": bater no último
// capítulo, o <select> do card, a barra de seleção em lote e o
// formulário. Carimbar em cada um deles é como o `tipo` sumiu da
// consulta de atividade — uma hora alguém acrescenta mais um. (Já foram
// cinco: o quadro tinha o dele, e some sem mexer nesta porta, que é o
// ponto de haver uma só.)
//
// Então a regra é uma função só: recebe a obra COMO ESTÁ e os campos
// que vão ser gravados, e devolve os campos com o carimbo quando (e só
// quando) a mudança atravessa para "finalizado".
//
// Atravessar é o ponto. Quem já estava em "Finalizado" e é marcado
// como "Finalizado" de novo — arrastar dentro da mesma coluna, marcar
// dez obras em lote onde metade já acabou — não terminou nada agora, e
// ganharia uma data falsa a cada clique.
export function carimbarFim(obra, campos, quando = new Date()) {
  if (!campos || campos.status !== "finalizado") return campos;
  if (obra && obra.status === "finalizado") return campos;
  // O teto de 100 é o do CHECK do banco. Bater nele é clique preso, e é
  // melhor parar de carimbar do que ver a gravação inteira recusada e a
  // obra não ir para "Finalizado".
  return { ...campos, finalizacoes: [...datasDeFim(obra), carimbo(quando)].slice(-100) };
}

// O par do carimbo, para o Desfazer do toast. Não é "tira o último": é
// "volta a ser exatamente o que era", que é a única forma de o desfazer
// não deixar rastro quando o carimbo nem chegou a acontecer.
export const semCarimbo = (obra, status) => ({ status, finalizacoes: datasDeFim(obra) });

// Em qual leitura ela está: 1 na primeira, 2 depois de um Reler.
export const leituraAtual = (obra) => vezesRelida(obra) + 1;

// "1ª", "2ª", "3ª"… em português não tem irregularidade nenhuma, então
// não vale tabela.
export const ordinal = (n) => `${Math.max(1, Math.floor(Number(n) || 1))}ª`;

// O selo do card. Nulo na primeira leitura: um "1ª vez" em toda obra da
// estante seria ruído, e o que interessa é justamente o que destoa.
export function seloDeReleitura(obra) {
  const n = leituraAtual(obra);
  return n > 1 ? `${ordinal(n)} vez` : null;
}

// ---------- 1. O fim ----------
// Só finaliza sozinha quem TEM um total conhecido. Obra sem
// `last_chapter` (a maioria dos manhwas em lançamento) nunca dispara
// isto — não há fim para bater.
//
// E nunca redispara em obra já finalizada: sem essa guarda, cada clique
// no + de uma obra terminada mostraria o aviso "finalizada!" de novo.
export function chegouAoFim(obra, novoCap) {
  if (!obra || obra.status === "finalizado") return false;
  const fim = Number(obra.last_chapter);
  if (!(fim > 0)) return false;
  const atual = Number(obra.chapter) || 0;
  const novo = Number(novoCap);
  if (!isFinite(novo)) return false;
  // Precisa ATRAVESSAR a linha. Quem já estava em 228/228 e digitou 228
  // de novo não acabou de terminar nada — e veria o aviso à toa.
  return novo >= fim && atual < fim;
}

// ---------- 1a. Marcar "Finalizado" leva o progresso até o fim ----------
// Relato do dono: quem marca a obra como finalizada ficava "no capítulo
// 1 ou minuto 1". E ficava mesmo — o `mudarStatus` gravava só
// `{ status }`, então a obra ia para a coluna Finalizados carregando o
// número onde a pessoa parou de clicar no `+`.
//
// Isso não é só feio: é dado INCOERENTE. "Terminei" e "estou no
// capítulo 1" não podem ser verdade ao mesmo tempo, e várias telas leem
// o número, não o status — a soma da estante, o quadro "Lidos", o
// ranking, a prévia do link. Uma obra terminada valendo 1 capítulo
// puxava todas elas para baixo.
//
// ---------- as quatro guardas, e cada uma tem um caso real ----------
//
//   1. só na TRAVESSIA para finalizado. Quem já estava lá e é marcado de
//      novo (lote com obras já terminadas) não terminou nada agora —
//      mesma disciplina do `carimbarFim` logo acima.
//
//   2. só quem NÃO mandou capítulo junto. O formulário da obra grava
//      `chapter` e `status` na mesma gravação, com os dois valores que a
//      pessoa acabou de digitar. Completar por cima ali seria apagar o
//      que ela escreveu na linha de cima.
//
//   3. só quem TEM total conhecido. Sem `last_chapter` não existe "o
//      fim" — é o caso da maioria dos manhwas em lançamento, e inventar
//      um número seria pior que deixar como está. Nesses a obra vai para
//      Finalizados com o número onde estava, como antes.
//
//   4. nunca REBAIXA. Quem está em 210 de 206 (acontece: o total vem de
//      uma API que atrasa) fica em 210. Mesma regra do `limitarAoTotal`
//      logo abaixo, e pelo mesmo motivo — puxar para baixo apagaria
//      leitura de verdade.
//
// ---------- o que isto NÃO faz, e é de propósito ----------
// Não mexe na meta da semana nem no histórico de leituras. Quem chama
// (`mudarStatus`, `aplicarEmLote`) não passa por `mexerNaMeta` nem por
// `registrarNoHistorico`, e não pode passar: catalogar uma obra que você
// terminou em 2019 jogaria 357 capítulos na meta DESTA semana. E não dá
// para distinguir "acabei de ler os últimos 356" de "estou registrando
// coisa antiga" — na dúvida, o erro que infla o placar de alguém é o
// pior dos dois. Há teste cobrando isso nos dois lugares.
export function completarProgresso(obra, campos) {
  if (!campos || campos.status !== "finalizado") return campos;
  if (obra && obra.status === "finalizado") return campos;
  if (campos.chapter != null) return campos;
  const fim = Number(obra && obra.last_chapter);
  if (!(fim > 0)) return campos;
  const atual = Number(obra && obra.chapter) || 0;
  if (atual >= fim) return campos;
  return { ...campos, chapter: fim };
}

// ---------- 1b. O teto: o total é o fim da linha ----------
// O `+` não tinha teto. `chegouAoFim` cobre o caso normal — atravessou
// o total, a obra finaliza e a trava abaixo segura o resto —, mas ele
// tem duas portas de saída, e nas duas o número seguia subindo sem
// limite: quem usa o Desfazer do "🏁 Chegou ao fim" (que existe porque
// a API às vezes está atrasada) e quem já estava ACIMA do total, onde a
// travessia nunca acontece — 210 de 206 continuava indo para 211, 212.
//
// Relato do dono: "tem como subir o número do episódio e cap
// infinitamente". Escolha dele, quando perguntado: travar no total, e
// aumentar o TOTAL na mão quando sair capítulo novo (é um campo do
// formulário da obra).
//
// ---------- e o teto nunca REBAIXA ninguém ----------
// `Math.min(valor, fim)` puro puxaria para 206 uma obra que já está em
// 210 — no primeiro `+`, o número CAIRIA quatro capítulos, apagando
// leitura de quem já estava lá em cima antes desta regra existir. O
// teto é `max(fim, atual)`: quem está acima do total fica onde está, e
// só não sobe mais.
//
// Sem total conhecido não há teto nenhum, que é o caso da maioria dos
// manhwas em lançamento — lá o número sobe para sempre, como sempre.
export function limitarAoTotal(obra, valor) {
  const pedido = Number(valor);
  if (!isFinite(pedido)) return valor;
  const fim = Number(obra && obra.last_chapter);
  if (!(fim > 0)) return pedido;
  return Math.min(pedido, Math.max(fim, Number(obra.chapter) || 0));
}

// O que dizer para quem esbarrou no teto. Diz o número e diz a saída —
// um aviso que só proíbe manda a pessoa procurar sozinha.
export function avisoDeTeto(obra) {
  const t = tipoDe(obra);
  // `unidadeLonga` e não `unidade`: "206 cap. cadastrados" sai como
  // telegrama, e o aviso é uma frase. O plural é o "s" solto porque as
  // quatro unidades o aceitam (capítulos, episódios, páginas, minutos),
  // e a frase evita adjetivo depois do número — "cadastrados" concorda
  // com capítulo e briga com página.
  return `Você já está no total cadastrado (${obra.last_chapter} ${t.unidadeLonga.toLowerCase()}s). Aumente o total ao editar a obra.`;
}

// ---------- 2. A trava do capítulo ----------
// Obra finalizada não mexe mais no capítulo: nem o −, nem o +, nem
// digitar. Não é capricho — é o que faz a contagem de releitura valer
// alguma coisa. Sem a trava, "reler" seria rebaixar o número à mão, e
// aí ninguém saberia se você releu ou se só corrigiu um erro de clique.
//
// Esta olha só para o status, não para COMO a obra chegou nele. Quem
// olha para isso é a `statusTravado`, logo abaixo.
export const capTravado = (obra) => !!obra && obra.status === "finalizado";

// ---------- 2b. A trava do STATUS ----------
// A saída da trava de cima era mudar o status — tirar a obra de
// "Finalizado" pelo <select> ou pelo formulário. Esta função fecha essa
// saída,
// e por isso o comentário do `capTravado` mudou junto: o que ele
// descrevia como "a saída de sempre" deixou de existir para uma parte
// das obras.
//
// ---------- e só para uma parte, de propósito ----------
// A trava vale para quem terminou porque ACABARAM os capítulos. Há dois
// jeitos de uma obra virar "Finalizado" e só um é este:
//
//   bateu no último   `chegouAoFim`, que exige `last_chapter` conhecido.
//                     É este caso.
//
//   marcou à mão      o <select> do card, o lote, o formulário —
//                     inclusive em obra SEM `last_chapter`,
//                     que é a maioria dos manhwas em lançamento.
//
// Se a trava olhasse só o status, uma obra sem total conhecido marcada
// por engano ficaria presa, e a única saída seria o Reler — que grava
// uma releitura FALSA e suja o diário, o feed e as estatísticas. Uma
// trava que obriga a mentir sobre o que se leu não é uma trava boa.
//
// ---------- as duas saídas, e como as duas caem daqui ----------
//   RELER          zera o capítulo e devolve o status para "lendo". Nos
//                  dois casos o `>=` deixa de valer, e destrava.
//
//   MAIS CAPÍTULO  saiu capítulo novo e `last_chapter` cresceu acima do
//                  que você leu. Também destrava, pela mesma conta.
//
// Não há terceira, e não há caso especial: a mesma comparação responde
// as duas. É o que impede a regra de divergir de si mesma quando alguém
// acrescentar a próxima tela que muda status.
export function statusTravado(obra) {
  if (!obra || obra.status !== "finalizado") return false;
  const fim = Number(obra.last_chapter);
  // Sem total conhecido não há "acabaram os capítulos" — não foi assim
  // que esta obra chegou em finalizado.
  if (!(fim > 0)) return false;
  return (Number(obra.chapter) || 0) >= fim;
}

// O que dizer para quem tenta mudar. Fica aqui, e não nas telas, pelo
// mesmo motivo do `acaoDeSeguir`: são TRÊS telas oferecendo a mudança, e
// três textos escritos à mão divergem.
//
// O verbo vem do tipo: o card já dizia "use Reler para começar de novo"
// fixo, e num dorama isso está errado do mesmo jeito que "3ª leitura".
export function avisoDeStatusTravado(obra) {
  const t = tipoDe(obra);
  return `Você chegou ao fim — use ${t.reVerbo} para começar de novo, ou espere sair ${t.unidade} novo.`;
}

// ---------- 2c. Dropado exige progresso ----------
// "Dropado" é "comecei e decidi parar". Obra que nunca foi começada não
// tem como ser dropada — o lugar dela é a Fila (ou o Excluir). Sem esta
// guarda, o botão do lote viraria um jeito de jogar a fila inteira em
// Dropado, e o status perderia o sentido que o separa de Fila.
//
// Progresso é `chapter > 0` e, quando a obra tem capítulo inicial, pelo
// menos ter CHEGADO nele. A régua é a mesma do `reler` acima: uma obra
// que começa no capítulo 5 e está em 4 (que é onde o Reler a deixa)
// ainda não leu nada desta leitura.
//
// ---------- o que esta guarda NÃO faz ----------
// Não mexe no capítulo. A saída "fácil" seria pôr 1 no lugar do 0 e
// deixar passar — é alterar progresso em silêncio, que é justamente o
// que o app se recusa a fazer em todo o resto deste arquivo. Quem
// chama mostra `avisoDeDropadoSemProgresso` e não grava nada.
export function temProgresso(obra) {
  const cap = Number(obra && obra.chapter) || 0;
  if (!(cap > 0)) return false;
  const inicio = Number(obra && obra.first_chapter);
  return !(inicio > 0) || cap >= inicio;
}

// Recebe a obra COMO ESTÁ e os campos que vão ser gravados, no molde do
// `carimbarFim`. Os campos vencem a obra: o formulário manda `chapter`
// e `first_chapter` que a pessoa acabou de digitar, e é o número da
// tela que tem de valer.
//
// Só na TRAVESSIA, como o carimbo: obra que já está em Dropado e baixou
// para 0 pelo − (o que a regra dos botões permite) não pode ficar
// presa no formulário na hora de corrigir o nome. A guarda impede a
// ENTRADA sem progresso, e não pune quem já está dentro.
export function dropadoSemProgresso(obra, campos) {
  if (!campos || campos.status !== "dropado") return false;
  if (obra && obra.status === "dropado") return false;
  return !temProgresso({ ...(obra || {}), ...campos });
}

// O texto fica aqui pelo mesmo motivo do `avisoDeStatusTravado`: são
// três telas oferecendo a mudança (o <select>, o formulário, o lote), e
// três frases escritas à mão divergem. Diz as duas saídas, porque um
// aviso que só proíbe manda a pessoa procurar sozinha.
//
// A unidade entra entre parênteses e em minúscula para não brigar com
// o gênero: "o capítulo", mas "a página".
export function avisoDeDropadoSemProgresso(obra) {
  const t = tipoDe(obra);
  return `Dropado é para o que você começou e parou. Ainda não começou? Use Fila. Se já começou, registre o progresso (${t.unidadeLonga.toLowerCase()} atual) antes de marcar Dropado.`;
}

// ---------- 3. O recomeço ----------
// Devolve o que muda na obra, não a obra inteira: quem grava é o store,
// e é ele que sabe lidar com a coluna que talvez não exista.
//
// O capítulo volta para ANTES do primeiro: numa obra que começa no
// capítulo 5, zerar para 5 diria "já li o 5", e zerar para 0 faria o +
// levar ao capítulo 1, que não existe. `first_chapter - 1` acerta os
// dois casos — e vira 0 quando não há capítulo inicial, que é o normal.
export function reler(obra, quando = new Date()) {
  const inicio = Number(obra && obra.first_chapter);
  const chapter = inicio > 0 ? inicio - 1 : 0;
  const d = quando instanceof Date ? quando : new Date(quando);
  const data = isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();

  return {
    chapter,
    status: "lendo",
    // O teto de 100 é o mesmo do CHECK do banco. Bater nele significa
    // clique preso, não uso — e é melhor parar de contar do que ver a
    // gravação ser recusada e a obra não voltar para "Lendo".
    releituras: [...datasDeReleitura(obra), data].slice(-100),
  };
}

// ---------- A porta única para data de leitura ----------
// Existem DUAS fontes para "quando eu li isto", e elas não se falam:
//
//   `leituras`         uma linha por avanço, com timestamp. Privada.
//   `obras.releituras` um array de datas, uma por vez que se releu.
//
// Nenhum caminho do código escreve nas duas — o que é pior que
// contradição, porque não dá para detectar divergência comparando.
// Estas funções são a ÚNICA porta por onde a tela lê data de leitura, e
// existem para conciliar as duas num lugar só.
//
// ---------- por que a 1ª leitura não pode ser o `created_at` ----------
// Ele é a data do REGISTRO, não da leitura, e erra em dois casos reais:
//
//   RESTAURAR BACKUP  `backupService` tira o `created_at` do arquivo
//     (está em CAMPOS_INTERNOS) mas MANTÉM o `releituras`. Ao restaurar,
//     as releituras voltam com as datas de 2025 e o `created_at` vira
//     hoje — e a tela mostrava "2ª leitura em 01/01/2025" acima de
//     "1ª leitura em 06/08/2026". A primeira depois da segunda.
//
//   OBRA CRIADA OFFLINE  o `created_at` é `default now()` do SERVIDOR.
//     Adicionar na sexta sem rede e sincronizar na segunda faz a 1ª
//     leitura começar na segunda.
//
// A saída não custa coluna nova nem migração: a 1ª leitura começou no
// MENOR instante que se conhece da obra.
//
// ---------- e por que devolve `exato` ----------
// Quando o menor instante é o próprio `created_at`, nada o contradiz e a
// tela pode dizer "começou em 10/01/2025".
//
// Quando o menor é uma releitura ou uma leitura ANTERIOR ao registro, o
// que se sabe é outra coisa: o `created_at` está provadamente errado, e
// aquela data é um LIMITE SUPERIOR — a leitura começou em algum momento
// antes dela, não nela. Dizer "começou em 01/03/2025" seria afirmar o
// que não se sabe; a tela diz "começou antes de 01/03/2025".
//
// É a mesma distinção que `lib/tmdb.js` faz com `aprox`: número que veio
// somado não é o mesmo que número oficial, e a tela mostra o "~".
export function inicioDaPrimeira(obra, leituras = []) {
  const instante = (v) => {
    if (!v) return null;
    const t = new Date(v).getTime();
    return isNaN(t) ? null : t;
  };

  const registro = instante(obra && obra.created_at);

  const anteriores = [];
  // a 1ª releitura só pode ter acontecido DEPOIS da 1ª leitura
  datasDeReleitura(obra).forEach((d) => {
    const t = instante(d);
    if (t !== null) anteriores.push(t);
  });
  // e o 1º término idem. Vale pelo mesmo motivo do backup restaurado:
  // `backupService` tira o `created_at` do arquivo mas mantém as duas
  // listas, então uma obra restaurada pode ter término em 2025 e
  // registro hoje. Terminar antes de começar não existe.
  datasDeFim(obra).forEach((d) => {
    const t = instante(d);
    if (t !== null) anteriores.push(t);
  });
  // e a leitura mais antiga registrada idem
  (Array.isArray(leituras) ? leituras : []).forEach((l) => {
    const t = instante(l && l.created_at);
    if (t !== null) anteriores.push(t);
  });

  const menorEvento = anteriores.length ? Math.min(...anteriores) : null;

  // nada se sabe da obra: a linha aparece sem data em vez de sumir
  if (registro === null && menorEvento === null) return null;

  // o registro é a menor data conhecida, e nada o contradiz
  if (registro !== null && (menorEvento === null || registro <= menorEvento)) {
    return { quando: new Date(registro).toISOString(), exato: true };
  }

  // há evento ANTES do registro: o `created_at` está errado, e o que
  // sobra é um teto — começou antes disto
  return { quando: new Date(menorEvento).toISOString(), exato: false };
}

// ---------- O histórico ----------
// Cada leitura vira uma linha: a 1ª começou quando a obra entrou na
// estante, e cada releitura tem a data em que o botão foi usado.
// Da mais recente para a mais antiga, que é como o resto do histórico
// já se apresenta.
//
// `leituras` é opcional: quem tiver as linhas da tabela em mãos passa,
// e a data da 1ª leitura fica mais precisa. Quem não tiver (o card, o
// perfil) chama sem, e o resultado continua correto — só menos preciso.
export function linhasDeLeitura(obra, leituras = []) {
  const datas = datasDeReleitura(obra);
  const fins = datasDeFim(obra);
  const inicio = inicioDaPrimeira(obra, leituras);
  // `finalizacoes[i]` fecha a leitura i+1. Quem não rodou o
  // finalizacoes.sql, ou terminou a obra antes de rodá-lo, tem a lista
  // curta — e as leituras sem par ficam com `terminou: null`, que a
  // tela mostra como "sem data de término". É o que se sabe.
  const fimDe = (n) => fins[n - 1] || null;
  // "3ª leitura" num dorama está errado do mesmo jeito que "Reler".
  // Em mangá e livro o substantivo existe; nos outros o que serve é
  // "3ª vez", que é o que o selo do card já diz. Ver TIPOS em helpers.
  const nome = tipoDe(obra).reNome;
  // A lista do banco é cronológica; a tela quer o contrário. Inverter
  // SÓ as releituras e depois pôr a primeira no fim — inverter o
  // conjunto inteiro jogaria a 1ª leitura para o topo.
  const linhas = datas
    .map((quando, i) => ({
      n: i + 2, // a 1ª leitura não está na lista
      rotulo: `${ordinal(i + 2)} ${nome}`,
      quando,
      // releitura tem data exata: é o instante em que o botão foi usado
      exato: true,
      terminou: fimDe(i + 2),
    }))
    .reverse();

  linhas.push({
    n: 1,
    rotulo: `1ª ${nome}`,
    terminou: fimDe(1),
    // Derivada, não lida do `created_at` — ver `inicioDaPrimeira`.
    // Sem nenhuma data conhecida (obra ainda não sincronizada) a linha
    // aparece sem data em vez de sumir: a leitura existiu de qualquer
    // jeito, e sumir com ela seria mentir mais do que não saber quando.
    quando: inicio ? inicio.quando : null,
    // `false` quando a data é um teto e não o início — a tela escreve
    // "começou antes de" em vez de "começou em".
    exato: inicio ? inicio.exato : true,
  });
  return linhas;
}

// Soma para o perfil. É a conta de "quantas vezes eu reli", não de
// "quantas obras eu reli" — as duas são interessantes, e a tela mostra
// as duas.
export function totaisDeReleitura(obras) {
  const lista = Array.isArray(obras) ? obras : [];
  let vezes = 0;
  let quantas = 0;
  for (const o of lista) {
    const n = vezesRelida(o);
    if (n > 0) {
      vezes += n;
      quantas++;
    }
  }
  return { vezes, obras: quantas };
}

// A obra mais relida, para o perfil ter o que mostrar além do número.
export function maisRelidas(obras, limite = 3) {
  return (Array.isArray(obras) ? obras : [])
    .map((o) => ({ obra: o, vezes: vezesRelida(o) }))
    .filter((x) => x.vezes > 0)
    .sort(
      (a, b) =>
        b.vezes - a.vezes || String(a.obra.name || "").localeCompare(String(b.obra.name || ""))
    )
    .slice(0, limite);
}
