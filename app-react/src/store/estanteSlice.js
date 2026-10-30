// ---------- Fatia: estante ----------
// O coração do app: as obras, o capítulo, o status, a releitura, o
// arquivo e as gravações no banco. É a maior das cinco fatias porque é
// a maior parte do produto — não porque ficou o que sobrou.
//
// TODA ESCRITA PASSA POR `salvarCampos`
// Ela decide entre gravar agora, enfileirar (offline ou obra ainda sem
// id real) ou desfazer na tela. O `reverterObra` existe por causa do
// último caso: quando o banco RECUSA a gravação, a tela já estava
// mostrando o valor novo — sem desfazer, o app avisava do erro e
// continuava exibindo o que o servidor não tem, e o valor sumia sozinho
// no carregamento seguinte, parecendo perda de dado.
//
// AS REFERÊNCIAS SÃO PRESERVADAS POR `lib/obras.js`
// Nenhuma ação aqui monta o array de obras na mão. É o que sustenta a
// memoização do Card, e passou de disciplina a mecanismo — ver o
// cabeçalho daquele arquivo e `lib/referencias.test.js`.
//
// AS DUAS VARIÁVEIS DE MÓDULO
// `pendenteCap` agrupa cliques rápidos no +/− numa gravação só (avançar
// 10 capítulos eram 10 requisições). `confirmTimer` é o "Confirmar?" da
// exclusão. Ficam fora do estado do Zustand de propósito: nenhuma tela
// precisa redesenhar quando elas mudam.

import * as estanteService from "../services/estanteService";
import { guardaDeConta } from "../lib/conta";

import {
  CONFIRMADO,
  PENDENTE,
  NOTA_NAO_SALVA,
  RECUSADO,
  TEMPORARIO,
  podePublicarResultado,
  resumoGravacoes,
} from "../lib/resultado-gravacao";
import { NotaNaoSalva } from "../services/estanteService";
import * as capaService from "../services/capaService";
import { lerMeta, ajustarLeitura, gravarMeta, semanaAtual } from "../lib/meta";
import * as metaService from "../services/metaService";
import { registrarLeituraNoBanco, leiturasRecentes } from "../services/statsService";
import { notasDaComunidade } from "../services/notasService";
import { publicarAtividades } from "../services/feedService";
import { conferirVarias, buscarCapasDe } from "../services/capitulosService";
import { semCapa, aplicarCapas, resumoDasCapas } from "../lib/capas";
import { calcularStreak, melhorStreak } from "../lib/streak";
import { esquecerOrdem } from "../lib/ordem-estavel";
import { anotarCapEmVoo, esquecerCapsEmVoo } from "../lib/capitulo-em-voo";
import { cruzouMarco } from "../lib/marcos";
import { novidadesDe, aplicarConferida, marcarComoVisto, limparNovidade } from "../lib/novidades";
import {
  estaArquivada,
  soAtivas,
  alternarArquivo as calcularTagsArquivo,
  TAG_ARQUIVO,
} from "../lib/arquivo";
import { trocarObra, porObra, trocarVarias, semObra, inserirObra } from "../lib/obras";
import { chaveDaMidia, obraDaMidia } from "../lib/vinculoCatalogo";
import { vincular } from "../services/midiasService";
import {
  chegouAoFim,
  limitarAoTotal,
  avisoDeTeto,
  capTravado,
  statusTravado,
  avisoDeStatusTravado,
  reler as calcularReleitura,
  leituraAtual,
  carimbarFim,
  completarProgresso,
  semCarimbo,
} from "../lib/releitura";
import { eventosDe, eventoDeCriacao, podePublicar, vaiParaOBanco } from "../lib/feed";
import { lerCache, gravarCache, gravarObrasNoCache } from "../lib/cache";
import { avisarNovidades, jaConferiuHoje, marcarConferidaHoje } from "../lib/notificacao";
import {
  estaOffline,
  erroDeRede,
  idTemporario,
  idRealDe,
  idOperacao,
  ehTemporario,
} from "../lib/fila";
import { filaExecutar, filaAplicar, filaRemoverOperacao, observarConfirmacoes } from "../lib/fila";
import { escrever, ler } from "../lib/armazenamento";

// O banco não conhece a coluna: quem não rodou `releituras.sql` ou
// `finalizacoes.sql`. O código do PostgREST é o do PostgreSQL
// (42703, undefined_column), mas a mensagem também é conferida porque
// nem todo caminho de erro do supabase-js preenche o `code`.
const colunaDesconhecida = (e) =>
  String(e && e.code) === "42703" || /releituras|finalizacoes/.test(String(e && e.message));

// Não deixa a confirmação de uma edição antiga reabrir o estado antigo
// depois de outra intenção na mesma obra. A revisão da fila protege o
// armazenamento; esta identidade protege as continuações da interface.
const ultimaGravacao = new Map();
async function gravarAtualizacao(get, id, campos, oque, opcional, identidade) {
  const dono = get().user?.id || null;
  const minha = guardaDeConta(get);
  const opId = identidade || idOperacao();
  const chave = JSON.stringify([dono, id]);
  const chaves = Object.keys(campos).map((campo) => `${chave}:${campo}`);
  for (const campo of chaves) ultimaGravacao.set(campo, opId);
  const atual = () => chaves.every((campo) => ultimaGravacao.get(campo) === opId);
  const operacao = { t: "update", id, fields: campos, opId, opcional };
  const duravel = get().enfileirar(operacao, dono);
  if (!dono || estaOffline() || ehTemporario(id)) return duravel ? PENDENTE : TEMPORARIO;

  const resultado = await filaExecutar(
    opId,
    async (op) => {
      const enviar = async (fields, permitirOpcionais) => {
        try {
          await estanteService.atualizarObra(id, fields);
          return { resultado: CONFIRMADO };
        } catch (e) {
          if (e instanceof NotaNaoSalva) {
            if (minha()) get().mostrarToast("A obra foi salva, mas a anotação não. Tente de novo.");
            return { resultado: NOTA_NAO_SALVA };
          }
          if (erroDeRede(e) || estaOffline()) {
            if (minha() && duravel)
              get().mostrarToast("Sem conexão — alteração guardada no aparelho.");
            return { resultado: PENDENTE, erro: e };
          }
          if (!minha()) return { resultado: RECUSADO };
          if (permitirOpcionais && colunaDesconhecida(e)) {
            const { releituras, finalizacoes, ...essencial } = fields;
            return enviar(essencial, false);
          }
          // Uma recusa antiga não pode reverter a intenção mais nova.
          if (atual()) {
            get().mostrarToast(`Não foi possível salvar o ${oque}.`);
            await get().reverterObra(id, opId);
          }
          return { resultado: RECUSADO };
        }
      };
      return enviar(op.fields, op.opcional);
    },
    dono,
    duravel ? undefined : operacao
  );
  if (minha()) get().atualizarFila();
  if (!atual() || resultado === "substituido") return RECUSADO;
  return resultado === PENDENTE && !duravel ? TEMPORARIO : resultado;
}

// Obra que ainda pode ganhar capítulo novo. Ver o bloco no
// `conferirNovidades` para por que a finalizada em lançamento entra.
const emConferida = (o) =>
  o.status === "lendo" || (o.status === "finalizado" && o.pub_status === "lancamento");

let confirmTimer = null;
const CHAVE_MARCO = "streak:marco";

const pendenteCap = {}; // id -> gravação de capítulo aguardando (agrupa cliques)
// Conta + identidade com uma adição EM VOO. O título segura a busca
// antes do vínculo; o id resolvido faz busca e listas dividirem a trava.
const adicionandoDoCatalogo = new Set();
const travaDoCatalogo = (userId, identidade) => JSON.stringify([userId, identidade]);

function avisarObraExistente(get, midia) {
  const obra = obraDaMidia(get().obras, midia);
  if (!obra) return false;
  get().mostrarToast("Essa obra já está na sua estante.", null, 5000, {
    label: "Abrir",
    onClick: () => get().irParaObra(obra),
  });
  return true;
}

// A conferência e o vínculo ficam em `adicionarDoCatalogo`, sob a mesma
// trava. Esta parte grava no banco ou na fila com a guarda de conta
// capturada ANTES do vínculo; não inicia uma nova identidade de sessão.
async function adicionarMidia(get, { midia, nome, user, minha, jaVisto = false }) {
  const tipo = midia.tipo || "manga";
  const tmp = idTemporario();
  let tentado = false;
  const agora = new Date().toISOString();

  const obra = {
    id: idRealDe(tmp),
    created_at: agora,
    updated_at: agora,
    user_id: user.id,
    name: nome,
    tipo,
    chapter: 0,
    status: "comecar",
    cover_url: midia.capa_url || null,
    // ---------- "Já assisti": o filme que se cataloga depois ----------
    // Quase ninguém registra um filme minuto a minuto: ele é catalogado
    // DEPOIS de visto. Com `jaVisto`, a obra nasce Finalizada, carimbada
    // como qualquer obra terminada (lib/releitura.js).
    ...(jaVisto ? carimbarFim(null, { status: "finalizado" }) : {}),
    // Nulo é valor legítimo: a estante inteira funciona sem vínculo.
    midia_id: midia.midia_id || null,
  };

  // ---------- sem rede, vai para a gaveta ----------
  // O mesmo caminho do formulário: id temporário, obra na tela e a
  // fila manda quando a conexão voltar. Sem isto, quem tocou em
  // "Adicionar" no metrô veria um "não foi possível" e perderia a
  // obra — e o app inteiro é construído para não perder o que a
  // pessoa fez offline.
  const guardarNaFila = () => {
    if (!get().enfileirar({ t: "insert", tmp, obra, tentado }, user.id)) return;
    if (!minha()) return;
    const local = { ...obra, id: tmp, created_at: agora, updated_at: agora };
    get().definirObras(inserirObra(get().obras, local));
    // ---------- o aviso do aparelho não é o aviso do servidor ----------
    // Os dois textos são diferentes de propósito: "Adicionado na Fila"
    // afirma que está guardado LÁ, e aqui ainda não está. A
    // obra existe, é a mesma, dá para abrir e mexer — o que falta é o
    // envio, e é isso que a segunda metade da frase promete.
    get().mostrarToast("Sem conexão — salvo no aparelho, envio quando voltar.", null, 6000, {
      label: "Ver na estante",
      onClick: () => get().irParaObra(local),
    });
    // id temporário: `publicarNoFeed` reconhece e enfileira, e a fila
    // só solta o evento depois que o insert devolver o id real.
    get().publicarNoFeed(eventoDeCriacao(local));
  };
  if (estaOffline()) {
    guardarNaFila();
    return;
  }

  // A resposta pode chegar depois de a pessoa ter saído e entrado com
  // outra conta — e aí este `definirObras` poria a obra de quem saiu
  // na estante de quem entrou, e o cache guardaria a mistura. Ver
  // lib/conta.js.
  try {
    tentado = true;
    const nova = await estanteService.criarObra(obra);
    if (!minha()) return;
    get().definirObras(inserirObra(get().obras, nova));
    // ---------- o aviso diz ONDE a obra foi parar ----------
    // "foi para sua fila de leitura" descrevia a mesma coisa com um
    // nome que não existia em tela nenhuma: a aba se chamava "Começar".
    // Agora ela se chama "Fila" (ver STATUS em lib/helpers.js), e o
    // aviso segue o nome da aba — é nela que a obra está. O atalho
    // existe porque adicionar de uma seção que NÃO é a estante deixa a
    // pessoa longe do que ela acabou de guardar — e voltar na mão é
    // seção, aba e rolagem.
    get().mostrarToast(jaVisto ? "Marcado como assistido" : "Adicionado na Fila", null, 5000, {
      label: "Ver na estante",
      onClick: () => get().irParaObra(nova),
    });
    // O mesmo evento que uma obra criada pelo formulário gera — e é o
    // que faz a tira alimentar o "Em alta esta semana" de volta.
    get().publicarNoFeed(eventoDeCriacao(nova));
  } catch (e) {
    // Rede que caiu no meio é a mesma história do offline: a obra vai
    // para a fila em vez de virar um aviso e sumir.
    if (erroDeRede(e)) guardarNaFila();
    else if (minha()) get().mostrarToast("Não foi possível adicionar a obra.");
  }
}

export const criarEstanteSlice = (set, get) => ({
  // --- dados ---
  obras: [],
  // Só memória: a URL entra aqui quando o navegador confirma que a
  // imagem falhou. O valor é a própria URL para uma troca posterior
  // deixar de ser marcada automaticamente.
  capasQuebradas: {},

  carregando: true,
  setObras: (obras) => get().definirObras(obras),
  // Estas chaves estavam sob um comentário `// --- UI ---` que não valia:
  // nenhuma delas é de interface. O rótulo errado quase levou as nove
  // junto quando a fatia de tela foi extraída, e derrubou a suíte
  // inteira. Agora cada grupo diz o que é, e as três primeiras linhas
  // abaixo já apontam para onde elas vão nos próximos passos.

  // --- histórico de leitura (sequência 🔥 e mapa de calor) ---
  leituras: [], // histórico recente (sequência e mapa de calor)

  streak: { atual: 0, hojeLido: false },
  melhor: 0,

  // ---------- o degrau recém-cruzado, para a tela comemorar ----------
  // Fica `null` quase sempre. Vira um número no instante em que a
  // sequência passa por um marco, e volta a `null` assim que a animação
  // termina — quem apaga é o próprio componente, por `limparMarco`.
  //
  // A chave guardada no aparelho é o que impede a festa de recomeçar a
  // cada abertura: sem ela, o `antes` viria do banco com a sequência já
  // completa e o cruzamento pareceria novo de novo.
  marcoNovo: null,

  limparMarco: () => set({ marcoNovo: null }),
  novidades: {}, // obraId -> capítulos novos desde a última conferida
  conferindo: null, // { feitas, total, nome } enquanto confere
  // { feitas, total, nome } enquanto o lote de capas roda, e `null`
  // fora dele. É o mesmo formato do `conferindo` de propósito: as duas
  // telas mostram a mesma barra, e um formato só evita dois jeitos de
  // dizer "vai em 40 de 700".
  preenchendoCapas: null,
  // Vira `true` quando a pessoa aperta "Parar". O lote confere isto
  // antes de cada obra. É estado do store, e não um `useRef` da tela,
  // porque quem lê é o serviço — e porque fechar Configurações no meio
  // não pode deixar um lote correndo sem ninguém para pará-lo.
  pararCapas: false,
  // --- a nota que os OUTROS deram (midia_id -> { media, n }) ---
  // Sem cache no aparelho de propósito, ao contrário de `obras` e
  // `leituras`: é uma média que muda com o que os outros fazem, e
  // guardá-la deixaria o card mostrando um número velho como se fosse o
  // de agora. Ela chega depois da estante e não segura nada — se não
  // chegar, o selo simplesmente não existe.
  notasComunidade: {},
  // --- meta semanal ---
  meta: lerMeta(),

  atualizarMeta: () => {
    const meta = lerMeta();
    set({ meta });
    get().empurrarMeta(meta);
  },

  // ---------- o aparelho anda na frente, o banco vem atrás ----------
  // A barra não pode esperar a rede para se mexer: quem marca capítulo
  // vê o número subir na hora, e é o `registrarLeitura` local que faz
  // isso. Esta função só leva o resultado para a tabela, e falhar aqui
  // não pode atrapalhar nada — offline é caso de uso do app, não erro.
  // Devolve a promessa já engolida (nunca rejeita) em vez de `undefined`:
  // quem chama pode ignorar, como o `registrarLeitura` faz, mas o teste
  // consegue esperar por ela — sem isso a falha de rede não é observável
  // e a guarda do `catch` fica sem quem a defenda.
  empurrarMeta: (meta) => {
    const userId = get().user?.id;
    if (!userId) return Promise.resolve();
    return metaService.salvarMeta(userId, meta).catch(() => {});
  },

  // ---------- e a costura entre os dois ----------
  // Chamada uma vez, ao entrar. Três casos:
  //
  //   sem linha no banco      sobe o que o aparelho tem (primeira vez, ou
  //                           conta que usava a versão antiga)
  //   semana diferente        o banco está velho: a semana virou desde a
  //                           última gravação, e o `lidos` de lá é de
  //                           outra semana. Vale o daqui, que o
  //                           `lerMeta` já zerou.
  //   mesma semana            fica o MAIOR `lidos`. Não é escolha
  //                           estética: o número só cresce, e quem tem o
  //                           maior é quem viu mais capítulos — o
  //                           aparelho que ficou offline lendo, ou o
  //                           outro em que a pessoa leu ontem. Somar
  //                           contaria duas vezes o que os dois já
  //                           tinham; pegar o do banco jogaria fora o
  //                           que este aparelho registrou offline.
  //
  // O `alvo` é diferente: é uma configuração, não um contador. Vale o do
  // banco quando existe, porque é o último que a pessoa escolheu em
  // qualquer aparelho.
  sincronizarMeta: async () => {
    const userId = get().user?.id;
    if (!userId) return;
    const minha = guardaDeConta(get);
    let doBanco = null;
    let semRede = false;
    try {
      doBanco = await metaService.buscarMeta(userId);
    } catch {
      // sem rede, ou a tabela ainda não criada: o app segue com o
      // aparelho, que é exatamente como ele funcionava antes
      semRede = true;
    }
    if (!minha()) return;
    const local = lerMeta();
    // Mesmo sem resposta o estado passa a valer o do aparelho: o logout
    // apaga as chaves `meta:` (lib/cache.js) mas não recria a store, então
    // entrar de novo pode encontrar em memória a meta de quem saiu.
    if (semRede) {
      set({ meta: local });
      return;
    }
    if (!doBanco) {
      set({ meta: local });
      get().empurrarMeta(local);
      return;
    }
    const semana = semanaAtual();
    const mesmaSemana = doBanco.semana === semana;
    const juntas = {
      alvo: doBanco.alvo ?? local.alvo,
      semana,
      lidos: mesmaSemana ? Math.max(local.lidos, doBanco.lidos ?? 0) : local.lidos,
    };
    set({ meta: gravarMeta(juntas) });
    // só volta ao banco quando o resultado difere do que está lá — senão
    // toda abertura do app escreveria uma linha igual
    if (!mesmaSemana || juntas.lidos !== doBanco.lidos || juntas.alvo !== doBanco.alvo)
      get().empurrarMeta(juntas);
  },
  // Atualiza a estante E o cache de uma vez. Usar isto em vez de
  // set({ obras }) evita que o cache fique parado no momento do
  // carregamento — era o que fazia o app reabrir com números antigos.
  definirObras: (obras) => {
    set({ obras });
    const { user } = get();
    if (user) gravarObrasNoCache(user.id, obras);
  },

  // ---------- marcar (ou desmarcar) TODAS as anotações de uma vez ----------
  // O caminho normal continua sendo obra a obra, no formulário. Este
  // existe para quem já decidiu sobre a estante inteira — e o de
  // desmarcar é o mais importante dos dois: é a saída de quem publicou
  // demais e quer tudo fechado agora, sem abrir cinquenta obras.
  //
  // ---------- o banco primeiro, a tela depois ----------
  // O resto da estante pinta antes e desfaz no erro (`salvarCampos`),
  // porque lá o custo de errar é um número piscando. Aqui é quem lê o
  // texto: uma tela que diz "publicado" antes da confirmação do banco
  // pode estar dizendo o contrário da verdade sobre privacidade, e
  // ninguém volta para conferir. Então espera.
  //
  // Só depois de o banco confirmar é que as obras da tela recebem a
  // marca nova, e por `definirObras` para o cache do aparelho não ficar
  // para trás.
  marcarTodasAsNotas: async (publica) => {
    const { user, obras, mostrarToast } = get();
    if (!user) return 0;
    const quantas = await estanteService.marcarTodasAsNotas(user.id, publica);
    // `notes` e não a marca: obra sem texto não tem linha para mudar, e
    // dizer que ela mudou faria a contagem do toast mentir.
    set({
      obras: obras.map((o) => (o.notes ? { ...o, notes_publica: !!publica } : o)),
    });
    get().definirObras(get().obras);
    if (mostrarToast) {
      mostrarToast(
        quantas === 0
          ? "Nada a mudar: nenhuma anotação estava nesse estado."
          : publica
            ? `${quantas} ${quantas === 1 ? "anotação aparece" : "anotações aparecem"} no seu perfil.`
            : `${quantas} ${quantas === 1 ? "anotação saiu" : "anotações saíram"} do seu perfil.`
      );
    }
    return quantas;
  },

  // O erro visual não grava nada no banco. Ele apenas torna essa obra
  // elegível para o botão de recuperação em Configurações. A conferência
  // contra a obra atual impede um erro atrasado de marcar uma URL trocada.
  registrarCapaQuebrada: (id, url) => {
    if (!id || !url) return;
    const atual = get().obras.find((o) => o.id === id);
    if (!atual || atual.cover_url !== url) return;
    const quebradas = get().capasQuebradas;
    if (quebradas[id] === url) return;
    set({ capasQuebradas: { ...quebradas, [id]: url } });
  },

  // Uma indisponibilidade momentânea não pode condenar a URL até o fim da
  // sessão. O onLoad confirma que ela voltou, mas só limpa a marca se a
  // obra e o registro ainda apontarem exatamente para aquele endereço.
  confirmarCapaFuncionando: (id, url) => {
    if (!id || !url) return;
    const atual = get().obras.find((o) => o.id === id);
    const quebradas = get().capasQuebradas;
    if (!atual || atual.cover_url !== url || quebradas[id] !== url) return;
    const proximas = { ...quebradas };
    delete proximas[id];
    set({ capasQuebradas: proximas });
  },

  // --- ações de dados ---
  carregarObras: async () => {
    const { user } = get();
    if (!user) return;
    // A ordem da tela é congelada enquanto você mexe nela (ver
    // `lib/ordem-estavel.js`). Uma carga é começo de tudo — inclusive
    // troca de conta —, então o retrato antigo não vale mais. Pelo mesmo
    // motivo, nenhum capítulo de antes daqui continua "em voo".
    esquecerOrdem();
    esquecerCapsEmVoo();
    // A resposta desta carga pode chegar depois de a pessoa ter saído e
    // entrado com outra conta. Ver lib/conta.js.
    const minha = guardaDeConta(get);

    // mostra o que já se sabe enquanto a rede responde
    const salvas = lerCache("obras", user.id);
    if (salvas && salvas.length) {
      set({ obras: salvas, novidades: novidadesDe(salvas), carregando: false });
    } else {
      set({ carregando: true });
    }

    // ---------- a sequência entra JUNTO com a estante ----------
    // Este bloco morava lá embaixo, dentro do `try`, DEPOIS do
    // `await listarObras`. O 🔥 do cabeçalho tem cache próprio e não
    // depende de obra nenhuma — mas estava esperando uma ida ao servidor
    // que não era dele, e por isso aparecia um tempo depois do resto da
    // página, piscando na cara de quem já estava lendo a tela.
    //
    // `lerCache` é síncrono (localStorage), então isto acontece no mesmo
    // quadro que a estante guardada. Na primeira visita de um aparelho
    // não há cache e o número não existe ainda — aí ele entra quando a
    // busca de verdade responder, e não há o que adiantar.
    //
    // `Array.isArray` e não `if (guardadas)`: este bloco está FORA do
    // try/catch de propósito (precisa rodar antes do await), e por isso
    // uma exceção aqui escapa de `carregarObras` depois de
    // `carregando: true` — deixando o esqueleto girando para sempre, que
    // é o pior defeito que este app já teve. `calcularStreak` faz
    // `.forEach` no que receber, e cache corrompido ou de uma versão
    // antiga não é lista. Conferir o tipo mata o caminho da exceção em
    // vez de escondê-la num catch.
    const guardadas = lerCache("leituras", user.id);
    if (Array.isArray(guardadas)) {
      set({
        leituras: guardadas,
        streak: calcularStreak(guardadas),
        melhor: melhorStreak(guardadas),
      });
    }

    const inicio = get().obras;
    const confirmacoes = observarConfirmacoes(user.id);
    try {
      const recebidas = await estanteService.listarObras(user.id);
      // Sem isto, a estante de quem saiu aparecia na sessão de quem
      // entrou — desfazendo, sozinha, a limpeza que o `setUser` faz.
      if (!minha()) return;
      const antesPorId = new Map(inicio.map((o) => [o.id, o]));
      const atuaisPorId = new Map(get().obras.map((o) => [o.id, o]));
      const durante = confirmacoes
        .aplicar(recebidas)
        .filter((o) => !antesPorId.has(o.id) || atuaisPorId.has(o.id))
        .map((o) => {
          const antes = antesPorId.get(o.id),
            atual = atuaisPorId.get(o.id);
          if (!antes || !atual || antes === atual) return o;
          const mudaram = Object.fromEntries(
            Object.entries(atual).filter(([k, v]) => v !== antes[k])
          );
          return { ...o, ...mudaram };
        });
      const novas = get().obras.filter(
        (o) => !antesPorId.has(o.id) && !durante.some((d) => d.id === o.id)
      );
      const obras = filaAplicar([...novas, ...durante], user.id);
      set({ obras, novidades: novidadesDe(obras) });
      gravarObrasNoCache(user.id, obras);

      // Histórico de leituras: 6 meses de dados só para a sequência e o
      // mapa de calor. O cache já foi lido lá em cima, antes do await; a
      // busca real espera a tela assentar para não competir com o que o
      // usuário quer ver primeiro.
      const buscarHistorico = () =>
        leiturasRecentes()
          .then((leituras) => {
            // A consulta usa a sessão; uma resposta tardia não deve
            // alimentar a tela nem o cache depois da troca de conta.
            if (!minha()) return;
            gravarCache("leituras", user.id, leituras);
            set({ leituras, streak: calcularStreak(leituras), melhor: melhorStreak(leituras) });
          })
          .catch(() => {});

      // A média dos outros usuários, para o selo do card. Só as obras
      // ligadas ao catálogo têm o que perguntar — quem foi cadastrado à
      // mão não tem `midia_id`, e mandar `null` faria a lista inteira
      // ser um pedido por nada.
      //
      // O `.catch` existe porque o serviço só engole o erro que o
      // PostgREST devolve; uma queda de rede no meio vira exceção, e
      // aqui ela não pode escapar — a estante já está na tela e nada
      // disto vale um toast.
      const buscarNotas = () => {
        const midias = get()
          .obras.map((o) => o.midia_id)
          .filter(Boolean);
        if (!midias.length) return;
        return notasDaComunidade(midias)
          .then((notasComunidade) => minha() && set({ notasComunidade }))
          .catch(() => {});
      };

      const depoisDaTela = () => {
        if (!minha()) return;
        buscarHistorico();
        buscarNotas();
      };

      if (typeof requestIdleCallback === "function")
        requestIdleCallback(depoisDaTela, { timeout: 3000 });
      else setTimeout(depoisDaTela, 1200);
    } catch (e) {
      if (minha()) get().mostrarToast("Erro ao carregar a estante.");
    } finally {
      confirmacoes.encerrar();
      if (minha()) set({ carregando: false });
    }
  },

  // Confere nas APIs se saíram capítulos novos nas obras em andamento.
  // ---------- quem entra na conferida ----------
  // Era só `status === "lendo"`. Passou a incluir a obra FINALIZADA que
  // ainda está em lançamento, e sem isso metade da trava de status não
  // funcionaria: `statusTravado` destrava quando `last_chapter` cresce
  // acima do que você leu, e `last_chapter` só cresce por aqui. Obra
  // finalizada nunca era conferida, então aquele destravamento nunca
  // aconteceria sozinho — a trava fecharia e não abriria mais.
  //
  // `pub_status` é o que separa os dois casos, e a distinção importa: a
  // obra cuja PUBLICAÇÃO acabou não vai ganhar capítulo nunca mais, e
  // conferi-la para sempre é gastar a API à toa. Quem continua saindo é
  // exatamente quem pode destravar.
  //
  // Fica como função e não como duas cópias do filtro porque são DOIS
  // lugares que precisam da mesma lista — este e o `conferirSeNecessario`
  // —, e eles já divergiram uma vez: a porta automática só olhava mangá
  // enquanto a ação conferia mangá e anime.
  conferirNovidades: async () => {
    const minha = guardaDeConta(get);
    const { conferindo } = get();
    if (conferindo) return;

    // Mangá e anime são os dois tipos com fonte boa (MangaDex/AniList).
    // Série, dorama, filme e livro passam pelo AniList também, mas a
    // cobertura é fraca demais para valer a espera de 350ms por obra —
    // seria uma barra de progresso longa para quase nada.
    const alvo = soAtivas(get().obras).filter(
      (o) => emConferida(o) && (o.tipo === "manga" || o.tipo === "anime")
    );
    if (!alvo.length) {
      get().mostrarToast("Nenhum mangá ou anime em leitura para conferir.");
      return;
    }

    set({ conferindo: { feitas: 0, total: alvo.length, nome: "" } });
    try {
      const resultados = await conferirVarias(
        alvo,
        (feitas, total, nome) => minha() && set({ conferindo: { feitas, total, nome } })
      );
      if (!minha()) return;
      const { novidades, atualizar } = aplicarConferida(alvo, resultados);

      // grava no banco e no estado o que mudou: o total e/ou a situação
      // da publicação (uma obra pode ter só um dos dois para atualizar)
      let gravacoes = [];
      if (atualizar.length) {
        // um índice em vez de um find() por obra: com a estante grande
        // isto era uma varredura da lista de atualizações para cada obra
        const porId = new Map(atualizar.map(({ id, ...campos }) => [id, campos]));
        get().definirObras(trocarVarias(get().obras, porId));
        gravacoes = await Promise.all(
          atualizar.map(({ id, ...campos }) => get().salvarCampos(id, campos, "dados da obra"))
        );
      }

      if (!minha()) return;
      set({ novidades });
      marcarConferidaHoje();
      avisarNovidades(novidades, get().obras); // notificação do sistema
      const n = Object.keys(novidades).length;
      const aviso =
        n === 0
          ? "Nenhum capítulo novo por enquanto."
          : n === 1
            ? "1 obra com capítulo novo!"
            : `${n} obras com capítulos novos!`;
      get().mostrarToast(
        gravacoes.some((r) => r !== CONFIRMADO) ? `${aviso} ${resumoGravacoes(gravacoes)}` : aviso
      );
    } catch (e) {
      if (minha()) get().mostrarToast("Não foi possível conferir agora.");
    } finally {
      if (minha()) set({ conferindo: null });
    }
  },

  // Confere sozinho ao abrir o app, no máximo uma vez por dia.
  //
  // A porta aqui precisa aceitar os MESMOS tipos que o `conferirNovidades`
  // confere — mangá e anime. Ela só olhava mangá, e a diferença passava
  // despercebida porque o botão da barra cobria o buraco: quem só tinha
  // anime em leitura nunca ganhava a conferida automática, mas podia
  // pedir à mão. Com o botão fora, uma porta mais estreita que a ação
  // viraria anime sem conferida nenhuma.
  conferirSeNecessario: () => {
    if (jaConferiuHoje()) return;
    const alvo = soAtivas(get().obras).filter(
      (o) => emConferida(o) && (o.tipo === "manga" || o.tipo === "anime")
    );
    if (!alvo.length) return;
    setTimeout(() => get().conferirNovidades(), 4000); // deixa a tela carregar antes
  },

  // ---------- o lote de capas ----------
  // Procura capa para toda obra sem imagem utilizável: ausente, antiga
  // do MangaDex ou confirmada como quebrada pelo navegador. Quem decide
  // o alvo e o que gravar é o `lib/capas.js`; a rede é do `buscarCapasDe`.
  //
  // Nasceu de um caso real: 700 obras importadas do AniList numa noite
  // de internet ruim, parte sem capa, e um botão 🔎 que conserta uma de
  // cada vez.
  //
  // ---------- a gravação vem DEPOIS, e de uma vez ----------
  // O `conferirNovidades` grava assim e pelo mesmo motivo: um
  // `salvarCampos` por obra durante a varredura seriam 700 idas ao banco
  // intercaladas com 700 idas à rede, e a barra de progresso passaria a
  // medir as duas coisas somadas. Aqui a varredura é só leitura, e o
  // banco leva uma rajada no fim.
  preencherCapas: async () => {
    if (get().preenchendoCapas) return;
    const minha = guardaDeConta(get);

    const alvo = semCapa(get().obras, get().capasQuebradas);
    if (!alvo.length) {
      get().mostrarToast("Todas as obras já têm capa funcionando.");
      return;
    }

    // Fotografia exata do início. O lote pode levar minutos, então a
    // gravação no fim só troca uma URL quebrada se ela ainda for a mesma.
    const origens = Object.fromEntries(alvo.map((o) => [o.id, o.cover_url || null]));

    set({ preenchendoCapas: { feitas: 0, total: alvo.length, nome: "" }, pararCapas: false });
    try {
      const { capas, tentadas, parou } = await buscarCapasDe(
        alvo,
        (feitas, total, nome) => minha() && set({ preenchendoCapas: { feitas, total, nome } }),
        () => !minha() || get().pararCapas
      );
      if (!minha()) return;

      // `get().obras` agora, e não o `alvo` de minutos atrás: o lote é
      // longo, e nesse tempo a capa pode ter mudado à mão ou por outro
      // aparelho (`useRealtimeObras`). A URL fotografada no início é a
      // guarda que impede a busca antiga de sobrescrever essa escolha.
      const atualizar = aplicarCapas(get().obras, capas, origens);

      let gravacoes = [];
      if (atualizar.length) {
        const porId = new Map(atualizar.map(({ id, ...campos }) => [id, campos]));
        get().definirObras(trocarVarias(get().obras, porId));

        // A URL nova já está na tela; tirar o registro antigo evita que o
        // cartão de Configurações conte a obra como quebrada até o
        // próximo onError. Se a gravação falhar e a URL velha voltar, o
        // próprio componente a marca de novo.
        const reparadas = new Set(atualizar.map(({ id }) => String(id)));
        set({
          capasQuebradas: Object.fromEntries(
            Object.entries(get().capasQuebradas).filter(([id]) => !reparadas.has(String(id)))
          ),
        });

        gravacoes = await Promise.all(
          atualizar.map(({ id, ...campos }) => get().salvarCampos(id, campos, "capa"))
        );
      }

      if (minha())
        get().mostrarToast(
          gravacoes.some((r) => r !== CONFIRMADO)
            ? resumoGravacoes(gravacoes)
            : resumoDasCapas({ achadas: atualizar.length, tentadas, parou })
        );
    } catch (e) {
      if (minha()) get().mostrarToast("Não foi possível procurar as capas agora.");
    } finally {
      if (minha()) set({ preenchendoCapas: null, pararCapas: false });
    }
  },

  // O botão "Parar". Não interrompe a obra que já saiu para a rede: ela
  // termina e conta. O que já foi encontrado até aqui é gravado — parar
  // não desfaz nada.
  pararDePreencherCapas: () => set({ pararCapas: true }),

  // Marca as novidades de uma obra como vistas (ao ler ou abrir).
  // Abre a escolha de amigo para recomendar uma obra.

  // Aplica a mesma mudança em todas as obras marcadas.
  aplicarEmLote: async (campos, descricao) => {
    const minha = guardaDeConta(get);
    const { selecionadas, obras } = get();
    if (!selecionadas.length) return;

    set({ selecionadas: [] });

    const porId = new Map(obras.map((o) => [o.id, o]));

    // ---------- a trava, em lote ----------
    // Só quando a mudança MEXE no status: marcar dez obras como favorita
    // não tem nada a ver com a trava, e filtrar sempre esconderia obras
    // de uma operação que as aceita.
    //
    // Aplica no que dá e conta o resto. Recusar as dez porque três estão
    // travadas seria punir as sete; e pular em silêncio deixaria a
    // pessoa achando que funcionou em todas.
    //
    // Dropado não tem guarda aqui: vale com ou sem progresso (pedido do
    // dono, 27/09 — ver o item 42 do PENDENTE.md). Quem marcou dez obras
    // como dropadas largou as dez, tenha lido ou não.
    const alvos = campos.status
      ? selecionadas.filter((id) => !statusTravado(porId.get(id)))
      : selecionadas;
    const barradas = selecionadas.length - alvos.length;

    if (!alvos.length) {
      get().mostrarToast(
        barradas === 1
          ? "A obra chegou ao fim — use Reler para começar de novo."
          : `As ${barradas} obras chegaram ao fim — use Reler para começar de novo.`
      );
      return;
    }

    // Cada obra ganha a SUA mudança, não a mesma para todas: o carimbo
    // de fim depende do que já havia em cada uma. Marcar dez obras como
    // "Finalizado" quando quatro já estavam carimbaria as quatro de
    // novo — e um `trocarTodas` com um objeto só não teria como saber.
    //
    // O `completarProgresso` entra pelo mesmo motivo e no mesmo lugar:
    // marcar dez obras como Finalizado pela barra de seleção tem de
    // deixar as dez coerentes, senão o comportamento passa a depender de
    // por onde a pessoa marcou.
    const mapa = {};
    for (const id of alvos)
      mapa[id] = completarProgresso(porId.get(id), carimbarFim(porId.get(id), campos));
    get().definirObras(trocarVarias(obras, mapa));

    // as gravações não dependem umas das outras: vão juntas em vez de
    // uma de cada vez (10 obras eram 10 esperas em fila)
    const resultados = await Promise.all(
      alvos.map((id) => get().salvarOpcional(id, mapa[id], descricao))
    );
    if (!minha()) return;
    const resultadoPorId = new Map(alvos.map((id, i) => [id, resultados[i]]));
    const aceitas = alvos.filter((id) => podePublicarResultado(resultadoPorId.get(id)));
    // Pendências não anunciam um fato remoto antes da própria alteração.
    const publicar = () => {
      if (!minha()) return;
      for (const resultado of [CONFIRMADO, PENDENTE]) {
        const eventos = aceitas
          .filter((id) => resultadoPorId.get(id) === resultado)
          .flatMap((id) => eventosDe(porId.get(id), mapa[id]));
        get().publicarNoFeed(eventos, resultado === PENDENTE);
      }
    };
    const feitas = resumoGravacoes(resultados);
    const aviso = barradas
      ? `${feitas.slice(0, -1)} — ${barradas} já no fim ficaram de fora.`
      : feitas;

    // ---------- o Desfazer, quando o lote SALTOU o progresso ----------
    // Mesmo motivo do `mudarStatus`: o salto leva o capítulo ao total e
    // a obra TRANCA. Em lote isso é pior, porque são várias de uma vez e
    // a segunda passagem pela barra recusa todas ("já no fim ficaram de
    // fora") — sem saída que não seja um Reler falso em cada uma.
    //
    // A volta é o objeto ORIGINAL de cada obra, guardado em `porId`
    // antes de qualquer gravação. Não é "tira o carimbo": é "volta a ser
    // o que era", que é a única forma de não deixar rastro.
    const saltaram = aceitas.filter((id) => {
      const antes = porId.get(id);
      return mapa[id].chapter != null && mapa[id].chapter !== antes.chapter;
    });
    if (!saltaram.length) {
      publicar();
      get().mostrarToast(aviso);
      return;
    }

    // O post espera a janela do Desfazer fechar, como no
    // `finalizarSozinha`: publicar na hora e tentar voltar atrás depois
    // não dá — uma vez no ar, o post não tem como sumir.
    const timer = setTimeout(publicar, 5200);

    const voltas = {};
    for (const id of saltaram) {
      const antes = porId.get(id);
      voltas[id] = { ...semCarimbo(antes, antes.status), chapter: antes.chapter };
    }
    get().mostrarToast(aviso, () => {
      if (!minha()) return;
      clearTimeout(timer);
      get().fecharToast();
      get().definirObras(trocarVarias(get().obras, voltas));
      for (const id of saltaram) get().salvarOpcional(id, voltas[id], "status");
    });
  },

  // ---------- etiquetar em lote ----------
  // Não cabe no `aplicarEmLote`: lá a MESMA mudança vai para todas, e a
  // tag tem de SOMAR à lista de cada obra, que é diferente em cada uma.
  // Obra que já tem a tag não muda (e não grava nada).
  etiquetarEmLote: async (texto) => {
    const tag = String(texto || "")
      .trim()
      .replace(/^#/, "")
      .toLowerCase();
    const minha = guardaDeConta(get);
    const { selecionadas, obras } = get();
    if (!tag || !selecionadas.length) return;
    set({ selecionadas: [] });
    const mapa = {};
    for (const o of obras)
      if (selecionadas.includes(o.id) && !(o.tags || []).includes(tag))
        mapa[o.id] = { tags: [...(o.tags || []), tag] };
    const ids = Object.keys(mapa);
    if (!ids.length) {
      get().mostrarToast(`Todas já tinham #${tag}.`);
      return;
    }
    get().definirObras(trocarVarias(obras, mapa));
    const resultados = await Promise.all(ids.map((id) => get().salvarCampos(id, mapa[id], "tags")));
    if (!minha()) return;
    get().mostrarToast(resumoGravacoes(resultados));
  },

  // Arquivar/desarquivar (usa uma tag reservada, sem coluna nova no banco).
  alternarArquivo: async (id) => {
    const minha = guardaDeConta(get);
    const obra = get().obras.find((o) => o.id === id);
    if (!obra) return;
    const tags = calcularTagsArquivo(obra); // função da lib, não esta ação
    const arquivando = !estaArquivada(obra);
    get().definirObras(trocarObra(get().obras, id, { tags }));
    const resultado = await get().salvarCampos(id, { tags }, "arquivamento");
    if (!minha()) return resultado;
    if (resultado === CONFIRMADO)
      get().mostrarToast(
        arquivando ? `"${obra.name}" foi arquivada.` : `"${obra.name}" voltou para a estante.`
      );
    else if (resultado === PENDENTE)
      get().mostrarToast("Sem conexão — alteração guardada no aparelho, aguardando envio.");
    return resultado;
  },

  // Arquiva tudo que estiver marcado.
  arquivarSelecionadas: async () => {
    const minha = guardaDeConta(get);
    const { selecionadas, obras } = get();
    if (!selecionadas.length) return;
    set({ selecionadas: [] });

    // um índice das obras: com muitas marcadas, o find() por id fazia uma
    // varredura da estante inteira para cada seleção
    const porId = new Map(obras.map((o) => [o.id, o]));
    const paraArquivar = selecionadas
      .map((id) => porId.get(id))
      .filter((o) => o && !estaArquivada(o))
      .map((o) => ({ id: o.id, tags: [...(o.tags || []), TAG_ARQUIVO] }));

    if (!paraArquivar.length) {
      get().mostrarToast("Essas obras já estavam arquivadas.");
      return;
    }

    // atualiza a tela de uma vez só, depois envia tudo em paralelo
    // id -> MUDANÇA (e não id -> tags): `trocarVarias` espalha o valor
    // sobre a obra, e um array espalhado viraria `{ 0: "_arquivada" }`.
    const mapa = Object.fromEntries(paraArquivar.map((x) => [x.id, { tags: x.tags }]));
    get().definirObras(trocarVarias(get().obras, mapa));
    const resultados = await Promise.all(
      paraArquivar.map((x) => get().salvarCampos(x.id, { tags: x.tags }, "arquivamento"))
    );
    if (minha()) get().mostrarToast(resumoGravacoes(resultados, "arquivada"));
    return resultados;
  },

  verNovidade: (id) => {
    const obra = get().obras.find((o) => o.id === id);
    if (!obra) return;
    limparNovidade(id, obra.last_chapter);
    const n = { ...get().novidades };
    delete n[id];
    set({ novidades: n });
  },

  // Primeira vez: guarda o estado atual para as próximas comparações.
  iniciarNovidades: () => {
    marcarComoVisto(get().obras);
  },

  mudarCap: (id, delta) => {
    const obra = get().obras.find((o) => o.id === id);
    if (!obra) return;
    // Obra finalizada não mexe mais no capítulo. É a trava que faz a
    // contagem de releitura valer alguma coisa — ver lib/releitura.js.
    if (capTravado(obra)) return;
    const antes = Number(obra.chapter) || 0;
    // O teto do total, e o piso do zero. Ver `limitarAoTotal` em
    // lib/releitura.js para o porquê de ele não rebaixar quem já
    // passou.
    const pedido = Math.max(0, antes + delta);
    const novo = limitarAoTotal(obra, pedido);
    if (novo === antes) {
      // Nada mudou. Se foi o teto que segurou, diga — um `+` que não
      // faz nada e não explica é o mesmo botão quebrado de sempre. O
      // aviso não aparece quando a obra ACABOU de chegar ao fim: lá
      // quem fala é o "🏁 Chegou ao fim", com o Desfazer junto.
      if (pedido > novo) get().mostrarToast(avisoDeTeto(obra));
      return;
    }
    get().definirObras(trocarObra(get().obras, id, { chapter: novo }));
    // O aviso do realtime volta para cá com atraso; até ele trazer ESTE
    // número, o `chapter` que chegar é eco velho. Ver
    // lib/capitulo-em-voo.js.
    anotarCapEmVoo(id, novo);
    if (delta > 0) {
      const h = new Date().getHours();
      if (h < 5) escrever("achv:coruja", "1"); // conquista Coruja
    }
    if (delta > 0 && get().novidades[id]) get().verNovidade(id);
    get().agendarSalvarCap(id, novo, antes);
    // A meta da semana anda pelo movimento do capítulo — para cima e
    // para baixo. Ver `ajustarLeitura` em lib/meta.js.
    get().mexerNaMeta(id, novo - antes);
    // depois de agendar: o `obra` daqui ainda é o de ANTES, que é
    // justamente o que `chegouAoFim` precisa para saber se a linha foi
    // atravessada agora ou já tinha sido
    if (chegouAoFim(obra, novo)) get().finalizarSozinha(id);
  },

  // ---------- a meta semanal segue o capítulo, e não o clique ----------
  // "Quando eu coloco e tiro, o contador semanal contabiliza" — o `+`
  // somava e o `−` não devolvia. A regra (e o porquê de ela não olhar
  // para a leva de cliques) está em `ajustarLeitura`, no lib/meta.js;
  // aqui fica só a costura com a tela e com o banco.
  mexerNaMeta: (id, delta) => {
    if (!delta) return;
    const antes = get().meta.lidos;
    const meta = ajustarLeitura(id, delta);
    if (meta.lidos === antes) return; // a obra não tinha o que devolver
    set({ meta });
    get().empurrarMeta(meta);
  },

  // Agrupa cliques rápidos no +/− numa única gravação.
  // Sem isso, avançar 10 capítulos = 10 requisições ao banco.
  //
  // ---------- por que `inicial`, e não somar os deltas pedidos ----------
  // Era `delta: p.delta + delta` — a soma dos deltas PEDIDOS, não do que
  // de fato mudou. No capítulo 0, um "−" é travado (o capítulo não pode
  // ficar negativo) e não muda nada na tela, mas ainda somava -1 no
  // grupo; o "+" seguinte então fechava o grupo em 0 mesmo tendo
  // avançado de verdade (0 → 1) — e `registrarNoHistorico` descarta
  // delta que não é positivo, então a leitura sumia do histórico (a
  // sequência 🔥 e o mapa de calor) mesmo com o capítulo salvo certo e a
  // meta semanal contada certa.
  //
  // Guardar o valor de ANTES do primeiro clique do grupo (e medir o
  // delta contra ELE, no fim) é imune a qualquer travamento no meio:
  // não importa quantas vezes o número quicou, só importa onde começou
  // e onde terminou.
  agendarSalvarCap: (id, novo, antes) => {
    const p = pendenteCap[id];
    if (p) clearTimeout(p.timer);
    const inicial = p ? p.inicial : antes;
    const opId = idOperacao();
    const leituraId = p?.leituraId || idOperacao();
    const quando = p?.quando || new Date().toISOString();
    const prontoEm = Date.now() + 450;
    // A intenção existe antes de esperar o timer ou a rede, inclusive
    // se a página for descartada sem disparar pagehide.
    get().enfileirar({ t: "update", id, fields: { chapter: novo }, opId, prontoEm });
    if (novo > inicial)
      get().enfileirar({
        t: "leitura",
        id,
        delta: novo - inicial,
        quando,
        opId: leituraId,
        prontoEm,
      });
    else filaRemoverOperacao(leituraId, get().user?.id);
    pendenteCap[id] = {
      valor: novo,
      inicial,
      opId,
      leituraId,
      quando,
      timer: setTimeout(() => get().gravarCapPendente(id), 450),
    };
  },

  // ---------- Registrar a leitura sem perder o "quando" ----------
  // `registrarNoHistorico` e não `registrarLeitura`: este arquivo já
  // importa um `registrarLeitura` do lib/meta, que é outra coisa (a meta
  // SEMANAL, guardada no aparelho). Dois nomes iguais no mesmo arquivo,
  // um chamado por `get()` e outro solto, é armadilha para quem lê.
  // Era `registrarLeituraNoBanco(...).catch(() => {})`: falhou, sumiu.
  // Quem lia 30 capítulos no metrô via `obras.chapter` subir 30 pela
  // fila, e `leituras` não ganhava NADA — a sequência 🔥 e o mapa de
  // calor já mentiam por causa disso.
  //
  // Agora a leitura entra na mesma fila do capítulo, carregando o
  // instante em que aconteceu. Sem esse carimbo ela cairia no dia da
  // sincronização, e o mapa de calor mostraria a leitura de sexta na
  // segunda-feira.
  //
  // Continua sem travar nada: se falhar por qualquer outro motivo, o
  // capítulo já foi gravado e o histórico é o que se perde — nessa
  // ordem, nunca o contrário.
  registrarNoHistorico: (id, delta, apenasFila = false, identidade = {}) => {
    if (!(delta > 0)) return;
    const quando = identidade.quando || new Date().toISOString();
    const opId = identidade.opId || idOperacao();

    // ---------- a sequência tem de subir NA HORA ----------
    // O capítulo já subia na hora, porque `mudarCap` faz um
    // `definirObras` otimista. A leitura não tinha esse gêmeo: ela ia
    // para o banco (ou para a fila) e só voltava para a tela no
    // `leiturasRecentes()` da abertura seguinte. Resultado relatado:
    // "li um capítulo e não atualizou a streak, tive que atualizar a
    // página".
    //
    // A mesma linha que vai para o banco entra aqui, com o mesmo
    // carimbo. `calcularStreak` e o mapa de calor leem `delta` e
    // `created_at`, e é só disso que eles precisam.
    //
    // Vale igual offline: é justamente aí que a espera seria maior, e
    // não faria sentido a sequência ficar esperando a rede voltar para
    // reconhecer o que a pessoa leu.
    const leituras = [{ obra_id: id, delta, created_at: quando }, ...get().leituras];
    const streak = calcularStreak(leituras);

    // ---------- o marco é comemorado ao ser CRUZADO ----------
    // Escolha do usuário: a animação toca no momento da mudança, e não
    // toda vez que o app abre estando acima do degrau — o segundo vira
    // ruído em duas semanas.
    //
    // Por isso a comparação é entre o ANTES e o DEPOIS. E por isso o
    // marco comemorado é GUARDADO: sem isso, fechar e reabrir o app no
    // mesmo dia recomeçaria a festa, já que o `antes` viria do banco
    // com a sequência já completa.
    const cruzado = cruzouMarco(get().streak.atual, streak.atual);
    if (cruzado && Number(ler(CHAVE_MARCO) || 0) < cruzado) {
      escrever(CHAVE_MARCO, cruzado);
      set({ marcoNovo: cruzado });
    }

    set({ leituras, streak, melhor: melhorStreak(leituras) });
    // e no cache também, senão recarregar a página antes da próxima
    // busca real devolveria a sequência antiga — que é exatamente a
    // queixa, só que ao contrário
    const dono = get().user;
    if (dono) gravarCache("leituras", dono.id, leituras);

    const guardou = get().enfileirar({ t: "leitura", id, delta, quando, opId }, dono?.id);
    if (!guardou || apenasFila || estaOffline() || ehTemporario(id)) return;
    const minha = guardaDeConta(get);
    filaExecutar(
      opId,
      async () => {
        try {
          await registrarLeituraNoBanco(id, delta, quando, opId);
          return { resultado: CONFIRMADO };
        } catch (e) {
          return { resultado: erroDeRede(e) ? PENDENTE : RECUSADO, erro: e };
        }
      },
      dono?.id
    ).then(() => {
      if (minha()) get().atualizarFila();
    });
  },

  // ---------- Publicar no feed ----------
  // Nunca trava nada e nunca avisa de erro. Um evento social que não
  // sai é um evento social que não sai; o capítulo, a nota e o status
  // já foram gravados antes de chegar aqui. Nessa ordem, sempre.
  //
  // O filtro por preferência acontece AQUI e não no banco: o que a
  // pessoa não quer publicar não deve nem virar linha, e uma política
  // que recusasse o insert faria o app tentar e apanhar toda vez.
  publicarNoFeed: (eventos, apenasFila = false) => {
    const dono = get().user?.id || null;
    // `vaiParaOBanco` antes da preferência: um tipo que ninguém lê não
    // vira linha nem entra na fila offline, esteja o interruptor como
    // estiver (ver TIPOS_GRAVADOS em lib/feed.js).
    const quando = new Date().toISOString();
    const lista = (eventos || [])
      .filter(
        (e) =>
          vaiParaOBanco(e.tipo) && podePublicar(e.tipo, get().perfil && get().perfil.feed_tipos)
      )
      .map((e) => ({ ...e, id: idOperacao(), quando }));
    if (!lista.length) return;

    const enfileirar = () =>
      lista.forEach((e) => get().enfileirar({ t: "atividade", ...e, opId: e.id }, dono));

    if (apenasFila || estaOffline() || lista.some((e) => e.obra_id && ehTemporario(e.obra_id))) {
      enfileirar();
      return;
    }
    try {
      publicarAtividades(lista).catch((e) => {
        // Rede caiu no meio: a fila tenta de novo, com o horário certo.
        // Qualquer OUTRO erro morre aqui de propósito — o mais provável
        // é a tabela ainda não existir (quem não rodou o
        // atividades.sql), e insistir seria apanhar a cada clique.
        if (erroDeRede(e)) enfileirar();
      });
    } catch (e) {
      enfileirar();
    }
  },

  // ---------- Oferece legenda antes de publicar "começou"/"terminou" ----------
  // Só o PRIMEIRO evento capturável da leva (iniciou ou finalizou) —
  // qualquer evento além desse publica direto, sem esperar: uma legenda
  // só faz sentido para UM post por vez, e este caminho nunca recebe
  // mais de um mesmo assim (quem muda várias obras de uma vez usa o
  // lote, que chama `publicarNoFeed` direto — ver `aplicarEmLote`).
  //
  // Sem rede, sem preferência ligada, ou com a obra ainda sem id real
  // não há o que oferecer: publica na hora, como sempre.
  //
  // A legenda entra ANTES do insert, nunca depois — não existe policy
  // de UPDATE em atividades.sql, de propósito (ver o comentário lá: um
  // evento é o registro de um fato). O toast segura a publicação por
  // alguns segundos; se ninguém tocar, o post sai puro, exatamente como
  // saía antes deste recurso existir.
  publicarComLegenda: (eventos) => {
    const minha = guardaDeConta(get);
    const feedTipos = get().perfil && get().perfil.feed_tipos;
    const podeCapturar = (e) =>
      (e.tipo === "iniciou" || e.tipo === "finalizou") &&
      podePublicar(e.tipo, feedTipos) &&
      !estaOffline() &&
      !ehTemporario(e.obra_id);

    const alvo = (eventos || []).find(podeCapturar);
    if (!alvo) {
      get().publicarNoFeed(eventos);
      return;
    }

    const resto = eventos.filter((e) => e !== alvo);
    if (resto.length) get().publicarNoFeed(resto);

    const obra = get().obras.find((o) => o.id === alvo.obra_id);
    const verbo = alvo.tipo === "iniciou" ? "Começou a ler" : "Terminou";
    const frase = obra ? `${verbo} "${obra.name}"` : verbo;

    // trava simples: o toast (timeout) e o modal (onPublicar) são as
    // duas portas para o mesmo post, e só a primeira a chegar vale
    let decidido = false;
    const publicar = (legenda) => {
      if (decidido || !minha()) return;
      decidido = true;
      const evento = legenda ? { ...alvo, dados: { ...alvo.dados, legenda } } : alvo;
      get().publicarNoFeed([evento]);
    };

    const timer = setTimeout(() => publicar(null), 6000);
    get().mostrarToast(`📣 ${frase} — compartilhe uma legenda.`, null, 6000, {
      label: "Adicionar legenda",
      onClick: () => {
        if (!minha()) return;
        clearTimeout(timer);
        get().fecharToast();
        get().abrirLegenda({ frase, onPublicar: publicar });
      },
    });
  },

  // Grava uma pendência específica agora (usada pelo timer e pelo flush).
  gravarCapPendente: async (id, apenasFila = false) => {
    const minha = guardaDeConta(get);
    const p = pendenteCap[id];
    if (!p) return;
    clearTimeout(p.timer);
    delete pendenteCap[id];
    get().registrarNoHistorico(id, p.valor - p.inicial, true, {
      opId: p.leituraId,
      quando: p.quando,
    });
    if (apenasFila) {
      get().enfileirar({ t: "update", id, fields: { chapter: p.valor }, opId: p.opId });
      return;
    }
    await get().salvarCampos(id, { chapter: p.valor }, "capítulo", p.opId);
    if (minha()) await get().sincronizar({ silencioso: true });
  },

  // Descarrega tudo que está esperando. Chamado ao esconder/fechar a
  // página: sem isso, clicar no + e sair na mesma hora perderia o capítulo.
  gravarCapsPendentes: ({ apenasFila = false } = {}) => {
    Object.keys(pendenteCap).forEach((id) => get().gravarCapPendente(id, apenasFila));
  },

  // Define o capítulo digitado direto no card (grava na hora, sem esperar).
  definirCap: async (id, valor) => {
    const minha = guardaDeConta(get);
    const obra = get().obras.find((o) => o.id === id);
    if (!obra) return;
    if (capTravado(obra)) return; // mesma trava do +/−
    // O mesmo teto do +, porque é o mesmo número: digitar 500 numa obra
    // de 206 é a outra porta para a lista de capítulos inventados.
    const pedido = Math.max(0, Number(valor) || 0);
    const novo = limitarAoTotal(obra, pedido);
    // O aviso do teto sai antes do resto e só quando ninguém mais vai
    // falar: se o valor cortado ainda atravessa o fim, quem aparece é o
    // "🏁 Chegou ao fim" lá embaixo.
    if (pedido > novo && !chegouAoFim(obra, novo)) get().mostrarToast(avisoDeTeto(obra));

    // cancela uma gravação agrupada pendente desta obra: senão o timer
    // dispararia depois e sobrescreveria o valor digitado. `antes` é o
    // valor de QUANDO O GRUPO COMEÇOU, não o `obra.chapter` da tela —
    // que já está com o valor otimista dos cliques em voo. Sem essa
    // distinção, digitar o mesmo número que os cliques pendentes já
    // produziram (fechando o grupo por aqui em vez de pelo timer)
    // mediria o delta contra o valor errado.
    const p = pendenteCap[id];
    const antes = p ? p.inicial : Number(obra.chapter) || 0;
    if (p) {
      clearTimeout(p.timer);
      delete pendenteCap[id];
    }

    // nada mudou: nem em tela, nem no que ainda estava pendente
    if (novo === Number(obra.chapter) && !p) return;

    const delta = novo - antes;
    const naTela = Number(obra.chapter) || 0;
    get().definirObras(trocarObra(get().obras, id, { chapter: novo }));
    anotarCapEmVoo(id, novo); // mesmo eco do +, mesmo remédio
    // Contra o que está NA TELA, e não contra o início da leva: os
    // cliques que levaram até aqui já mexeram na meta um por um, e medir
    // o delta inteiro contaria de novo o que eles contaram. O histórico
    // (logo abaixo) continua medindo contra o início da leva, porque lá
    // o que interessa é a leitura inteira, numa linha só.
    get().mexerNaMeta(id, novo - naTela);
    if (delta > 0)
      get().registrarNoHistorico(
        id,
        delta,
        false,
        p ? { opId: p.leituraId, quando: p.quando } : {}
      );
    else if (p) filaRemoverOperacao(p.leituraId, get().user?.id);
    const resultado = await get().salvarCampos(id, { chapter: novo }, "capítulo");
    if (minha() && podePublicarResultado(resultado) && chegouAoFim(obra, novo))
      await get().finalizarSozinha(id);
    return resultado;
  },

  // ---------- Chegou no fim: finaliza sozinha ----------
  // COM Desfazer, e isso não é enfeite. O total vem de uma API, e a API
  // às vezes está atrasada: o MangaDex dizia que Lookism tinha 618
  // capítulos enquanto a obra continuava saindo. Sem o desfazer, marcar
  // o capítulo 618 jogaria a obra em "Finalizado" e travaria o +, e a
  // saída seria mexer no status à mão sem entender o que houve.
  finalizarSozinha: async (id) => {
    const minha = guardaDeConta(get);
    const obra = get().obras.find((o) => o.id === id);
    if (!obra || obra.status === "finalizado") return;
    const anterior = obra.status;

    // As duas mudanças saem daqui, da obra COMO ELA ESTÁ agora: a de ir
    // e a de voltar. Calcular o desfazer depois seria calculá-lo em
    // cima da obra já carimbada.
    const fim = carimbarFim(obra, { status: "finalizado" });
    const volta = semCarimbo(obra, anterior);

    get().definirObras(trocarObra(get().obras, id, fim));
    const resultado = await get().salvarOpcional(id, fim, "status");
    if (!minha() || !podePublicarResultado(resultado)) return resultado;
    // O post só sai depois que a janela do Desfazer (5s — é o `ms`
    // padrão de `mostrarToast` quando há `desfazer`) passa. Publicar na
    // hora e tentar voltar atrás se a pessoa desfizer não dava: uma vez
    // no ar, o post não tem como sumir — não existe policy de UPDATE em
    // atividades.sql, e o insert nem devolve o id de volta para tentar
    // apagar (pode até ter ido para a fila offline, sem id nenhum
    // ainda). Então ele simplesmente não nasce até a janela fechar —
    // mesma ideia do convite de legenda em `publicarComLegenda`.
    const timer = setTimeout(() => {
      if (minha()) get().publicarNoFeed(eventosDe(obra, fim), resultado === PENDENTE);
    }, 5200);
    // "Chegou ao fim" serve para mangá, série e filme igualmente —
    // "finalizada" pediria concordância diferente em cada tipo.
    get().mostrarToast(
      resultado === PENDENTE
        ? `🏁 Chegou ao fim de "${obra.name}" — guardado no aparelho, aguardando envio.`
        : `🏁 Chegou ao fim de "${obra.name}"!`,
      () => {
        if (!minha()) return;
        clearTimeout(timer);
        get().fecharToast();
        get().definirObras(trocarObra(get().obras, id, volta));
        get().salvarOpcional(id, volta, "status");
      },
      // Um pouco mais de tempo que o padrão: agora há duas coisas para
      // ler e escolher no aviso.
      7000,
      // ---------- terminou: a nota e a resenha, na hora ----------
      // Ver ConclusaoModal.jsx. O Desfazer continua no mesmo aviso.
      { label: "Dar nota", onClick: () => (get().fecharToast(), get().abrirConclusao(obra)) }
    );
    return resultado;
  },

  // ---------- Reler ----------
  // A saída da trava, e o que faz a contagem existir. Zera o capítulo,
  // devolve a obra para "Lendo" e guarda a data desta releitura.
  reler: async (id) => {
    const minha = guardaDeConta(get);
    const obra = get().obras.find((o) => o.id === id);
    if (!obra) return;

    // qualquer gravação de capítulo em voo é de ANTES do recomeço:
    // deixá-la disparar depois sobrescreveria o zero
    const p = pendenteCap[id];
    if (p) {
      clearTimeout(p.timer);
      delete pendenteCap[id];
    }

    const mudanca = calcularReleitura(obra);
    get().definirObras(trocarObra(get().obras, id, mudanca));
    // O Reler zera o capítulo, e o eco do valor antigo desfaria o
    // recomeço na tela de quem acabou de pedir.
    anotarCapEmVoo(id, mudanca.chapter);
    const resultado = await get().salvarReleitura(id, mudanca);
    if (!minha() || !podePublicarResultado(resultado)) return resultado;
    get().mostrarToast(
      resultado === PENDENTE
        ? "Sem conexão — releitura guardada no aparelho, aguardando envio."
        : `"${obra.name}" — ${leituraAtual(mudanca)}ª vez começando agora.`
    );
    get().publicarNoFeed(eventosDe(obra, mudanca), resultado === PENDENTE);
    return resultado;
  },

  // ---------- Gravar com colunas que talvez não existam ----------
  // `releituras` e `finalizacoes` só existem depois de rodar os SQL de
  // mesmo nome. Sem elas o PostgREST recusa a gravação INTEIRA (código
  // 42703) — e o estrago não é perder a data: é a obra não voltar para
  // "Lendo" nem ir para "Finalizado", porque o `status` ia no mesmo
  // pacote.
  //
  // Então: tenta com tudo; se o banco disser que não conhece a coluna,
  // tira as opcionais e grava o resto. Perde-se o registro, não a ação.
  salvarOpcional: async (id, mudanca, oque, identidade) =>
    gravarAtualizacao(get, id, mudanca, oque, true, identidade),

  salvarReleitura: async (id, mudanca) => get().salvarOpcional(id, mudanca, "releitura"),

  toggleFavorito: async (id) => {
    const minha = guardaDeConta(get);
    const obra = get().obras.find((o) => o.id === id);
    if (!obra) return;
    const favorite = !obra.favorite;
    get().definirObras(trocarObra(get().obras, id, { favorite }));
    const resultado = await get().salvarCampos(id, { favorite }, "favorito");
    if (minha() && podePublicarResultado(resultado))
      get().publicarNoFeed(eventosDe(obra, { favorite }), resultado === PENDENTE);
    return resultado;
  },

  // Mesma forma do favorito: aplica na tela, grava, e só publica se
  // `eventosDe` decidir que é a primeira vez (ver o guard em lib/feed.js).
  // Editar uma resenha existente passa por aqui de novo e não gera um
  // segundo post — é a mesma chamada tanto para escrever quanto para
  // corrigir depois.
  salvarResenha: async (id, campos) => {
    const minha = guardaDeConta(get);
    const obra = get().obras.find((o) => o.id === id);
    if (!obra) return;
    get().definirObras(trocarObra(get().obras, id, campos));
    const resultado = await get().salvarCampos(id, campos, "resenha");
    if (!minha()) return RECUSADO;
    if (podePublicarResultado(resultado))
      get().publicarNoFeed(eventosDe(obra, campos), resultado === PENDENTE);
    return resultado;
  },

  // O <select> do card. Passa pelo carimbo como todo mundo: terminar
  // por aqui conta tanto quanto terminar batendo no último capítulo.
  //
  // O terceiro argumento (`{ legenda: true }`) existe porque nem todo
  // chamador quer o convite de legenda. Enquanto o quadro existiu, ele
  // era o exemplo: um gesto de arrastar é rápido de propósito, e um
  // toast no meio do arraste era a última coisa que quem arrastou
  // esperava ver. O quadro saiu; a distinção fica, porque o lote e o
  // formulário continuam chamando sem ela.
  mudarStatus: async (id, status, { legenda: podeLegenda = false } = {}) => {
    const minha = guardaDeConta(get);
    const obra = get().obras.find((o) => o.id === id);

    // ---------- a trava mora AQUI, não só nas telas ----------
    // O <select> do card e os chips do formulário dá para desabilitar,
    // mas desabilitar a TELA nunca foi garantia: enquanto o quadro
    // existiu, o arraste não tinha como ser desabilitado (não existe
    // "botão desabilitado" para um gesto), e foi ele que mostrou por que
    // a trava precisa morar aqui. Como todos os caminhos desembocam
    // nesta função, é ela que segura.
    //
    // As telas continuam desabilitando o que podem, pelo motivo de
    // sempre: oferecer o que vai ser recusado é pior do que não
    // oferecer. Mas quem garante é esta linha.
    if (statusTravado(obra)) {
      get().mostrarToast(avisoDeStatusTravado(obra));
      return;
    }

    // ---------- marcar "Finalizado" leva o progresso até o fim ----------
    // Sem isto a obra ia para Finalizados no capítulo onde a pessoa
    // parou de clicar no `+` — "terminei" e "estou no capítulo 1" ao
    // mesmo tempo. As guardas (só na travessia, só com total conhecido,
    // nunca rebaixando) estão no `completarProgresso`.
    //
    // Repare no que NÃO acontece aqui: nem `mexerNaMeta` nem
    // `registrarNoHistorico`. Marcar como finalizada não é ler agora —
    // ver o cabeçalho da função na `lib/releitura.js`.
    const mudanca = completarProgresso(obra, carimbarFim(obra, { status }));
    get().definirObras(trocarObra(get().obras, id, mudanca));
    const resultado = await get().salvarOpcional(id, mudanca, "status");
    if (!minha() || !podePublicarResultado(resultado)) return resultado;
    const eventos = eventosDe(obra, mudanca);
    const publicar = () => {
      if (minha()) get().publicarNoFeed(eventos, resultado === PENDENTE);
    };

    // ---------- quando o salto acontece, o Desfazer vem junto ----------
    // E ele não é enfeite, pelo mesmo motivo do `finalizarSozinha`. O
    // salto leva o capítulo ao total, e aí o `statusTravado` passa a
    // valer — a obra TRANCA. O cabeçalho dele diz, em letras, que
    // marcar à mão não deveria trancar: "uma trava que obriga a mentir
    // sobre o que se leu não é uma trava boa".
    //
    // Sem esta saída, um clique errado no <select> seria definitivo, e
    // o jeito de voltar seria o Reler — que grava uma releitura FALSA,
    // suja o diário, o feed e as estatísticas. E o formulário não
    // resolve: ele lê o capítulo GRAVADO de propósito, para baixar o
    // número à mão não virar uma terceira saída da trava.
    //
    // A troca é a mesma que o `finalizarSozinha` faz: quem ganha o
    // Desfazer abre mão do convite de legenda, porque o post só pode
    // nascer depois que a janela fechar. Quando NÃO houve salto, nada
    // muda — o convite continua como sempre foi.
    const saltou = mudanca.chapter != null && mudanca.chapter !== obra.chapter;
    if (!saltou) {
      if (podeLegenda && resultado === CONFIRMADO) get().publicarComLegenda(eventos);
      else publicar();
      return resultado;
    }

    const volta = { ...semCarimbo(obra, obra.status), chapter: obra.chapter };
    const timer = setTimeout(publicar, 5200);
    // Sem unidade na frase, pelo mesmo motivo do `finalizarSozinha`
    // logo acima: ela serve a mangá, série e filme igualmente, e a
    // unidade certa de cada um já está no card ao lado do número.
    get().mostrarToast(
      resultado === PENDENTE
        ? `🏁 Chegou ao fim de "${obra.name}" — guardado no aparelho, aguardando envio.`
        : `🏁 Chegou ao fim de "${obra.name}" — progresso em ${mudanca.chapter}.`,
      () => {
        if (!minha()) return;
        clearTimeout(timer);
        get().fecharToast();
        get().definirObras(trocarObra(get().obras, id, volta));
        get().salvarOpcional(id, volta, "status");
      },
      7000,
      { label: "Dar nota", onClick: () => (get().fecharToast(), get().abrirConclusao(obra)) }
    );
  },

  // Grava campos de uma obra, caindo para a fila quando não dá.
  salvarCampos: async (id, campos, oque, identidade) =>
    gravarAtualizacao(get, id, campos, oque, false, identidade),

  // Recoloca na tela o que o banco realmente tem para uma obra.
  reverterObra: async (id, ignorarOp) => {
    const minha = guardaDeConta(get);
    try {
      const real = await estanteService.lerObra(id);
      if (!minha()) return;
      // `lerObra` consulta só obras; a anotação vem de obras_notas.
      const atual = get().obras.find((o) => o.id === id);
      // Desfaz só a escrita recusada; outra intenção posterior continua
      // sobreposta, inclusive se entrou enquanto esta leitura aguardava.
      const conciliada =
        real &&
        filaAplicar([{ notes: atual?.notes, ...real }], get().user?.id, ignorarOp).find(
          (o) => o.id === id
        );
      get().definirObras(
        conciliada ? porObra(get().obras, id, conciliada) : semObra(get().obras, id)
      );
    } catch (e) {
      // sem resposta agora: a tela fica como está e o próximo
      // carregamento acerta. Insistir aqui só empilharia erro em cima
      // de erro.
    }
  },

  salvarObra: async (dados) => {
    const { user, formAberto } = get();
    const minha = guardaDeConta(get);
    const editando = formAberto && formAberto.id;
    // A identidade nasce antes do primeiro envio e acompanha qualquer fallback.
    const tmp = editando ? null : idTemporario();
    const agora = new Date().toISOString();
    const obra = editando
      ? null
      : { ...dados, user_id: user.id, id: idRealDe(tmp), created_at: agora, updated_at: agora };

    // ---------- o formulário é a última porta ----------
    // As outras (o + do card, o <select> e o lote) já
    // passavam pelo carimbo de fim e pelo feed; esta não passava, e o
    // sintoma era mudo: mudar o status para "Finalizado" pelo
    // formulário gravava o status e não gravava a data. Exatamente o
    // que os comentários de `carimbarFim` e `eventosDe` avisam que
    // acontece quando a regra não tem porta única.
    const antes = editando ? get().obras.find((o) => o.id === formAberto.id) : null;

    const campos = editando ? carimbarFim(antes, dados) : dados;

    // Editar sem rede tem de virar UPDATE na fila. Enfileirar um insert
    // (o que acontecia) criava uma cópia da obra quando a conexão
    // voltava, e a edição sumia da original.
    const guardarEdicao = (id) => {
      const guardou = get().enfileirar({ t: "update", id, fields: campos }, user.id);
      if (!minha() || !guardou) return false;
      set({ formAberto: null });
      get().definirObras(trocarObra(get().obras, id, campos));
      get().mostrarToast("Sem conexão — alteração guardada no aparelho, aguardando envio.");
      get().publicarNoFeed(eventosDe(antes, campos), true);
      return true;
    };

    // obra criada offline ainda não existe no banco: o update se funde
    // ao insert que está esperando na fila
    if (editando && (estaOffline() || ehTemporario(formAberto.id))) {
      return guardarEdicao(formAberto.id);
    }

    try {
      if (editando) {
        // `salvarOpcional` e não `atualizarObra` direto: `campos` pode
        // levar `finalizacoes`, e quem não rodou o SQL teria a gravação
        // INTEIRA recusada — a obra nem mudaria de status.
        const resultado = await get().salvarOpcional(formAberto.id, campos, "obra");
        if (!minha() || resultado === RECUSADO || resultado === TEMPORARIO) return false;
        const semNota = resultado === NOTA_NAO_SALVA;
        set({ formAberto: null });
        // A tela não pode mostrar uma anotação que o banco não tem: ela
        // pareceria guardada, e some no próximo carregamento.
        get().definirObras(
          trocarObra(get().obras, formAberto.id, semNota ? { ...campos, notes: null } : campos)
        );
        if (resultado === CONFIRMADO) get().mostrarToast("Obra atualizada.");
        if (podePublicarResultado(resultado))
          get().publicarNoFeed(eventosDe(antes, campos), resultado === PENDENTE);
        return true;
      } else {
        if (estaOffline()) {
          if (!get().enfileirar({ t: "insert", tmp, obra }, user.id)) return false;
          set({ formAberto: null });
          get().definirObras([
            { ...obra, id: tmp, created_at: agora, updated_at: agora },
            ...get().obras,
          ]);
          get().mostrarToast("Sem conexão — salvo no aparelho, envio quando voltar.");
          // id temporário: `publicarNoFeed` reconhece e enfileira, e a
          // fila só solta o evento depois que o insert devolver o id real
          get().publicarNoFeed(eventoDeCriacao({ ...obra, id: tmp }));
          return true;
        }
        const nova = await estanteService.criarObra(obra);
        if (!minha()) return false;
        set({ formAberto: null });
        // `inserirObra` e não `[nova, ...obras]`: o aviso do Realtime
        // pode ter chegado antes desta resposta e já ter posto a obra na
        // lista. Ver lib/obras.js.
        get().definirObras(inserirObra(get().obras, nova));
        get().mostrarToast("Obra adicionada.");
        get().publicarNoFeed(eventoDeCriacao(nova));
        return true;
      }
    } catch (e) {
      // ---------- a obra foi, a anotação não ----------
      // Precisa vir ANTES do teste de rede: não é falha de conexão, e
      // cair no ramo de baixo enfileiraria a obra de novo — gravando
      // duas vezes o que já está gravado.
      if (e instanceof NotaNaoSalva) {
        if (!minha()) return false;
        set({ formAberto: null });
        // `inserirObra` e não `trocarObra`: numa CRIAÇÃO a obra ainda
        // não está na lista, e `trocarObra` devolve a lista intacta
        // quando não acha o id — a obra ficava gravada no banco e
        // invisível na tela até o próximo carregamento.
        get().definirObras(inserirObra(get().obras, { ...e.obra, notes: null }));
        get().mostrarToast("A obra foi salva, mas a anotação não. Tente de novo.");
        return true;
      } else if (!erroDeRede(e)) {
        if (!minha()) return false;
        get().mostrarToast("Não foi possível salvar.");
        return false;
      } else if (editando) {
        return guardarEdicao(formAberto.id);
      } else {
        // Uma falha tardia ainda pertence a quem começou a gravação.
        // Guarda a pendência lá, sem fechar o formulário da conta nova
        // nem repor na tela/cache dela a obra da conta anterior.
        if (!get().enfileirar({ t: "insert", tmp, obra, tentado: true }, user.id)) return false;
        if (!minha()) return false;
        set({ formAberto: null });
        get().definirObras(
          inserirObra(get().obras, { ...obra, id: tmp, created_at: agora, updated_at: agora })
        );
        get().mostrarToast("Sem conexão — salvo no aparelho, envio quando voltar.");
        return true;
      }
    }
  },

  // Copia uma obra da estante do amigo para a sua, guardando de quem veio.
  importarDoAmigo: async (obra, deQuem) => {
    const { user, obras } = get();
    if (obras.some((o) => (o.name || "").toLowerCase() === (obra.name || "").toLowerCase())) {
      get().mostrarToast("Essa obra já está na sua estante.");
      return;
    }
    try {
      const nova = await estanteService.criarObra({
        user_id: user.id,
        name: obra.name,
        tipo: obra.tipo || "manga",
        chapter: 0,
        status: "comecar",
        cover_url: obra.cover_url || null,
        link: obra.link || null,
        last_chapter: obra.last_chapter ?? null,
        tags: obra.tags || [],
        compartilhada_de: deQuem,
      });
      get().definirObras(inserirObra(get().obras, nova));
      get().mostrarToast(`"${obra.name}" foi para sua fila de leitura.`);
    } catch (e) {
      get().mostrarToast("Não foi possível importar a obra.");
    }
  },

  // ---------- Adiciona à sua estante uma obra da tira de populares ----------
  // A tira mostra MÍDIA (a linha do catálogo), e a estante guarda OBRA
  // (a sua cópia). Esta função é a ponte entre as duas, e é o único
  // lugar do app onde uma obra nasce já com `midia_id` sem passar pelo
  // formulário.
  //
  // ---------- quem decide se a obra já está aí ----------
  // O `lib/vinculoCatalogo.js`, e não este arquivo: a tira faz a MESMA
  // pergunta para desenhar o botão, e duas cópias da comparação são duas
  // chances de responder diferente sobre a mesma obra. O cabeçalho de lá
  // explica por que o `midia_id` vem primeiro, por que o nome ainda conta
  // (756 das 886 obras do banco de hoje não têm vínculo) e por que ele só
  // conta acompanhado do tipo.
  //
  // ---------- o total NÃO é copiado, e isso é decisão ----------
  // O cartão mostra a mediana de `last_chapter` entre quem tem a obra,
  // e é um bom número para LER. Gravá-lo como o total DA PESSOA é outra
  // coisa: a mediana erra em obra em lançamento (medido: 11 onde o
  // valor mais fresco era 19), e um total errado marca a obra como
  // terminada quando ela não está. O botão de buscar capítulos pergunta
  // ao catálogo e acerta; aqui fica nulo, como em qualquer obra nova.
  adicionarDoCatalogo: async (midia, { jaVisto = false } = {}) => {
    const { user } = get();
    if (!midia || !user) return;
    // Antes do PRIMEIRO await: vincular também espera rede. Capturar
    // só antes do insert passaria a proteger a conta que acabou de entrar.
    const minha = guardaDeConta(get);

    const nome = (midia.titulo || "").trim();

    // ---------- falta o indispensável: sobra o formulário ----------
    // O indispensável é o TÍTULO, e só ele: sem nome não há obra nenhuma
    // para criar. Antes isto era um `return` mudo — o botão piscava e não
    // acontecia nada, que é a pior resposta possível, porque a pessoa
    // toca de novo achando que errou o alvo.
    //
    // O caminho de saída é o de sempre: o formulário, aberto já com o que
    // se sabe da mídia (nome, tipo e capa). Perder esses três seria fazer
    // a pessoa digitar de novo o que a tela tem à vista.
    //
    // ---------- e o VÍNCULO não é indispensável ----------
    // Ele já foi: esta ação nasceu servindo à tira das populares, onde o
    // `midia_id` sempre existe, e recusava mídia sem ele. A busca no
    // catálogo trouxe o outro caso — um resultado do AniList ou do TMDB
    // ainda não tem linha em `midias` —, e recusá-lo contrariaria a regra
    // que o `midiasService` escreve no próprio cabeçalho: NADA pode
    // impedir alguém de salvar uma obra; vínculo é enfeite, e a estante
    // funciona inteira sem ele (756 das 886 obras de hoje não têm).
    //
    // Então mídia sem vínculo entra, e o vínculo é buscado logo abaixo,
    // sob demanda, quando dá.
    if (!nome) {
      get().mostrarToast("Faltam dados dessa obra para adicionar.", null, 6000, {
        label: "Cadastrar",
        onClick: () =>
          get().abrirForm({
            name: nome,
            tipo: midia.tipo || "manga",
            cover_url: midia.capa_url || "",
            status: "comecar",
          }),
      });
      return;
    }

    // ---------- dois toques rápidos, duas obras ----------
    // As duas chamadas leem `obras` ANTES de qualquer resposta chegar, e
    // as duas passam pela conferência de repetido. `obras` não tem
    // unicidade em (user_id, midia_id), então os dois inserts entram e a
    // estante fica com a obra duplicada. A tela também desabilita o
    // botão enquanto espera, mas a trava mora aqui: ela vale para
    // qualquer um que chame esta ação, hoje ou depois.
    //
    // A chave é a IDENTIDADE da mídia, e não o `midia_id` cru: resultado
    // de busca não tem id, e `has(undefined)` deixaria a trava aberta
    // justamente no caminho mais lento (o que ainda vai vincular).
    const trava = travaDoCatalogo(user.id, chaveDaMidia(midia));
    if (adicionandoDoCatalogo.has(trava)) return;
    if (avisarObraExistente(get, midia)) return;

    // A trava é tomada ANTES do vínculo: ele pode levar até oito segundos
    // (ver `midiasService`), e é a janela mais larga que esta ação tem
    // para receber um segundo toque.
    adicionandoDoCatalogo.add(trava);
    const travas = [trava];
    try {
      // Vincular só na escolha, nunca ao listar. Falha continua sendo
      // `null`, permitindo salvar sem catálogo, inclusive offline.
      const midiaId =
        midia.midia_id ||
        (midia.sugestao ? await vincular(midia.sugestao, midia.tipo || "manga") : null);
      if (!minha()) return;
      const resolvida = { ...midia, midia_id: midiaId };

      // A estante pode ter mudado durante a espera, e o id pode revelar
      // uma obra já salva com outro nome. A conferência inicial não basta.
      if (avisarObraExistente(get, resolvida)) return;
      if (midiaId) {
        const canonica = travaDoCatalogo(user.id, midiaId);
        if (canonica !== trava) {
          if (adicionandoDoCatalogo.has(canonica)) return;
          adicionandoDoCatalogo.add(canonica);
          travas.push(canonica);
        }
      }
      await adicionarMidia(get, { midia: resolvida, nome, user, minha, jaVisto });
    } finally {
      for (const chave of travas) adicionandoDoCatalogo.delete(chave);
    }
  },

  // Primeiro clique pede confirmação; o segundo exclui (com Desfazer de 5s).
  pedirExclusao: (id) => {
    if (get().confirmarId !== id) {
      clearTimeout(confirmTimer);
      set({ confirmarId: id });
      confirmTimer = setTimeout(() => set({ confirmarId: null }), 3000);
      return;
    }
    clearTimeout(confirmTimer);
    // descarta gravação de capítulo pendente: a obra está saindo, não faz
    // sentido gastar uma requisição atualizando algo que será apagado
    const pend = pendenteCap[id];
    if (pend) {
      clearTimeout(pend.timer);
      delete pendenteCap[id];
    }

    // A fotografia da obra, com tudo que está na memória — inclusive a
    // anotação, que não é coluna de `obras`. É ela que volta se o banco
    // recusar.
    const obra = get().obras.find((o) => o.id === id);
    // A exclusão sai daqui a 5,2s. Nesse tempo a pessoa pode ter trocado
    // de conta: ver lib/conta.js.
    const minha = guardaDeConta(get);
    set({ confirmarId: null });
    get().definirObras(semObra(get().obras, id));

    let cancelado = false;
    get().mostrarToast(`"${obra ? obra.name : "Obra"}" excluída.`, () => {
      cancelado = true;
      if (obra) get().definirObras([obra, ...get().obras]);
      get().fecharToast();
    });
    setTimeout(async () => {
      if (cancelado) return;
      // ---------- trocou de conta antes de a exclusão sair ----------
      // Mandar agora seria apagar com as credenciais de quem entrou (a
      // RLS recusaria, mas a tentativa é errada), e enfileirar poria a
      // operação na gaveta da conta errada. Restaurar também não serve:
      // a obra é de outra pessoa, e ela não está na tela.
      //
      // Então nada acontece. A exclusão se perde, e essa é a direção
      // segura: a obra continua no banco e reaparece na próxima abertura
      // de quem é dono dela.
      if (!minha()) return;
      if (estaOffline() || ehTemporario(id)) {
        get().enfileirar({ t: "delete", id });
        return;
      }
      try {
        await estanteService.removerObra(id);
        // a capa que VOCÊ enviou some junto — mas só depois de a obra
        // sair do banco de verdade, e só se nenhuma outra obra sua
        // ainda apontar para o mesmo arquivo
        const capa = obra && obra.cover_url;
        if (capa && !get().obras.some((o) => o.cover_url === capa)) {
          capaService.apagarCapa(capa, get().user?.id);
        }
      } catch (e) {
        if (erroDeRede(e)) {
          get().enfileirar({ t: "delete", id });
          return;
        }
        // ---------- a obra volta para a tela ----------
        // Antes só saía o aviso, e a obra ficava fora da lista até o
        // próximo recarregamento: a pessoa via "não foi possível
        // excluir" numa estante onde a obra já não estava, e ia embora
        // achando que tinha sido excluída.
        //
        // `inserirObra` e não `[obra, ...]`: se um evento de realtime já
        // tiver reposto a linha, ela não pode aparecer duas vezes. É a
        // mesma porta que o `salvarObra` usa, e pelo mesmo motivo.
        get().mostrarToast("Não foi possível excluir. A obra continua na sua estante.");
        if (obra && minha()) get().definirObras(inserirObra(get().obras, obra));
      }
    }, 5200);
  },
});
