// @ts-check
import { sb } from "../lib/supabase";
import { ehDuplicata } from "../lib/fila";

/**
 * O banco ainda não tem a função: quem não rodou o SQL.
 *
 * @param {{code?: string, message?: string}|null|undefined} e
 * @returns {boolean}
 */
const funcaoAusente = (e) => !!e && (e.code === "42883" || e.code === "PGRST202");

/** @typedef {import("../tipos/tabelas").Amizade} Amizade */
/** @typedef {import("../tipos/tabelas").Grupo} Grupo */
/** @typedef {import("../tipos/tabelas").ObraVisivel} ObraVisivel */
/** @typedef {import("../tipos/tabelas").ObraDaTrilha} ObraDaTrilha */
/** @typedef {import("../tipos/tabelas").ObraDeProgresso} ObraDeProgresso */
/** @typedef {import("../tipos/tabelas").ObraDoRankingDeMangas} ObraDoRankingDeMangas */

// ---------- Camada de serviço: Social ----------
// Amizades, grupos e leitura da estante de um amigo.

// Dada uma linha de amizade, devolve o "outro lado" (quem não sou eu).
/**
 * @param {Pick<Amizade, "de"|"para">} amizade
 * @param {string} meuId
 * @returns {string}
 */
export const outroLado = (amizade, meuId) => (amizade.de === meuId ? amizade.para : amizade.de);

/** @returns {Promise<Amizade[]>} */
export async function listarAmizades() {
  const { data, error } = await sb.from("amizades").select("*");
  if (error) throw error;
  return data || [];
}

// ---------- as colunas que podem não existir ainda ----------
// `perfis.estante_visivel` nasce no supabase/estante-visivel.sql e
// `perfis.cor_destaque` no supabase/aparencia-perfil.sql. Pedir coluna
// que não existe faz o PostgREST recusar a consulta INTEIRA (42703) — a
// lista de amigos ficaria SEM NOME até alguém rodar o SQL. Mesmo
// desenho do `temCatalogo` mais abaixo, e pelo mesmo motivo: uma
// tentativa perdida por sessão, e nada quebra.
//
// ---------- por que uma lista, e não um interruptor ----------
// Enquanto era só o `estante_visivel`, um booleano bastava. Com três
// colunas opcionais um booleano só tem um efeito ruim: o banco que tem
// o `estante_visivel` mas ainda não tem o `cor_destaque` perderia os
// DOIS no recuo, e a estante do amigo voltaria a cair no padrão
// `amigos` sem precisar.
//
// Então o recuo é por coluna. O 42703 do Postgres diz o nome no texto
// ("column perfis.cor_destaque does not exist"); quando ele não diz,
// caímos para o mínimo de uma vez — é o lado certo de errar, porque o
// mínimo é o que sempre existiu.
const PERFIL_BASE = "user_id,display_name,username,avatar_url,bio";

// ---------- o critério para entrar nesta lista ----------
// Entra o que a ABA SOCIAL desenha, e só. Esta consulta roda para toda
// pessoa que aparece num feed, num comentário ou numa lista de amigos —
// dezenas de linhas de uma vez —, então cada coluna aqui é peso pago
// por todo mundo.
//
// `titulo` entrou quando o selo deixou de ser privado. A Fase 2 traz
// mais cinco pelo mesmo critério: a moldura cerca o avatar em todo
// lugar, as insígnias ficam ao lado do nome, e o status precisa das
// três colunas juntas — o emoji aparece no card, e o PRAZO vem junto
// para a tela poder esconder um status vencido sem esperar recarregar.
//
// Ficam de FORA, e é decisão: `banner_url` (só o mini-perfil e o perfil
// inteiro mostram), `destaques`, `lendo_agora`, `obra_da_vez`,
// `lista_destaque` e `ordem_modulos` — todos de tela de perfil, que já
// tem a `aparenciaDe` mais abaixo para buscá-los de uma pessoa só.
const PERFIL_OPCIONAIS = [
  "estante_visivel",
  "titulo",
  "cor_destaque",
  "moldura",
  "moldura_cor",
  "insignias",
  "status_emoji",
  "status_texto",
  "status_expira_em",
];
let opcionaisVivas = [...PERFIL_OPCIONAIS];

/** @param {unknown} erro */
const semColunaConhecida = (erro) => {
  const e = /** @type {{ code?: string, message?: string }|null} */ (erro);
  // A lista vem da própria PERFIL_OPCIONAIS: escrever os nomes de novo
  // aqui foi o jeito de esquecer um deles quando a lista cresceu.
  const nomes = new RegExp(PERFIL_OPCIONAIS.join("|"));
  return !!e && (e.code === "42703" || nomes.test(e.message || ""));
};

/**
 * @typedef {{ user_id: string, display_name: string|null, username: string|null,
 *             avatar_url: string|null, bio: string|null,
 *             estante_visivel?: string|null, titulo?: string|null,
 *             cor_destaque?: string|null, moldura?: string|null,
 *             moldura_cor?: string|null,
 *             insignias?: string[]|null, status_emoji?: string|null,
 *             status_texto?: string|null,
 *             status_expira_em?: string|null }} LinhaDeNome
 *
 * @param {(colunas: string) => PromiseLike<{ data: unknown, error: unknown }>} consultar
 * @returns {Promise<{ data: LinhaDeNome[], error: unknown }>}
 */
async function comOpcionais(consultar) {
  const colunas = () => [PERFIL_BASE, ...opcionaisVivas].join(",");
  let r = await consultar(colunas());
  // No máximo uma tentativa por coluna opcional, e o laço só continua
  // enquanto ainda há o que desistir — nunca gira à toa.
  while (r.error && opcionaisVivas.length && semColunaConhecida(r.error)) {
    const texto = String(/** @type {{ message?: string }} */ (r.error).message || "");
    const culpada = opcionaisVivas.find((c) => texto.includes(c));
    opcionaisVivas = culpada ? opcionaisVivas.filter((c) => c !== culpada) : [];
    r = await consultar(colunas());
  }
  return { data: /** @type {LinhaDeNome[]} */ (r.data || []), error: r.error };
}

// Nomes/@nicks/fotos das pessoas envolvidas, para exibir nos cards.
/**
 * @param {string[]} ids
 * @returns {Promise<Record<string, import("../tipos/tabelas").NomeDePerfil>>}
 */
export async function nomesDe(ids) {
  if (!ids.length) return {};
  const { data } = await comOpcionais((colunas) =>
    sb.from("perfis").select(colunas).in("user_id", ids)
  );
  /** @type {Record<string, import("../tipos/tabelas").NomeDePerfil>} */
  const mapa = {};
  (data || []).forEach((p) => {
    mapa[p.user_id] = {
      nome: p.display_name || "Leitor",
      nick: p.username || "",
      avatarUrl: p.avatar_url || "",
      bio: p.bio || "",
      // Nulo quando o SQL ainda não foi rodado. Quem lê isto passa o
      // valor por `estanteVisivelDe`, que cai no padrão `amigos` — o
      // mesmo que o banco faz com o `coalesce` da política.
      estanteVisivel: p.estante_visivel || null,
      // ---------- a parte leve da personalização ----------
      // Só o que cabe ao lado de um nome: o selo do título e a cor que
      // pinta o anel do avatar e o próprio selo. Nulo é o padrão em
      // ambos — sem título não sai selo nenhum na aba Social, e sem cor
      // o anel usa a do app.
      titulo: p.titulo || null,
      cor: p.cor_destaque || null,
      moldura: p.moldura || null,
      molduraCor: p.moldura_cor || null,
      insignias: Array.isArray(p.insignias) ? p.insignias : [],
      // ---------- o status vem com o prazo, e não já resolvido ----------
      // Resolver aqui congelaria a resposta no instante da busca: um
      // status que vence às 18h continuaria aparecendo numa aba aberta
      // desde as 17h. Quem desenha compara com o relógio a cada
      // desenho — ver `lib/status.js`.
      //
      // O banco também filtra, na `aparencia_publica`, e os dois não se
      // contradizem: lá o corte é de quem PODE ver o dado, aqui é de
      // quando ele deixa de valer na tela.
      statusEmoji: p.status_emoji || null,
      statusTexto: p.status_texto || null,
      statusExpiraEm: p.status_expira_em || null,
    };
  });
  return mapa;
}

// ---------- a aparência inteira de UMA pessoa ----------
// Separada do `nomesDe` de propósito. Aquele roda para dezenas de ids de
// uma vez (o feed, o ranking, a lista de amigos) e por isso carrega só o
// que cabe ao lado de um nome. A vitrine de destaques só aparece no
// PERFIL e na ESTANTE de alguém — uma pessoa por vez —, e trazê-la no
// `nomesDe` seria baixar quatro uuid por autor de card para não desenhar
// nenhum deles.
//
// Devolve `null` quando não há linha (ou quando a RLS recusou, que do
// lado de cá é a mesma coisa e o certo: quem não pode ver o perfil não
// recebe a aparência dele). E falha em silêncio pelo mesmo motivo das
// listas do perfil — não conseguir a cor não pode derrubar a tela.
//
// ---------- o recuo por coluna, de novo e pelo mesmo motivo ----------
// Com a Fase 2 esta consulta pede dez colunas em vez de três, e um
// banco sem a migração recusaria TODAS por causa de uma. O `nomesDe`
// resolveu isso com a `comOpcionais`; aqui o desenho é o mesmo, com uma
// lista própria — as colunas são outras, e misturá-las faria a aba
// Social perder a cor por causa de uma coluna que só o perfil usa.
const APARENCIA_BASE = "titulo,cor_destaque,destaques";
const APARENCIA_OPCIONAIS = [
  // ---------- por que a visibilidade desce junto (Etapa 9) ----------
  // O mini-perfil decide o que mostrar pelo `podeVerPerfil`, e essa
  // função pergunta a visibilidade DA PESSOA. Sem a coluna aqui ela caía
  // sempre no padrão `amigos`, e um perfil que a pessoa deixou PÚBLICO
  // aparecia fechado para estranhos — a tela sendo mais restritiva do
  // que a escolha de quem é dono dela.
  //
  // Não abre nada: quem chega a ler esta linha já passou pela RLS de
  // `perfis`, e o valor é justamente a regra que ele vai obedecer.
  "visibilidade",
  "banner_url",
  "moldura",
  "moldura_cor",
  "insignias",
  "status_emoji",
  "status_texto",
  "status_expira_em",
  "lendo_agora",
  "obra_da_vez",
  "lista_destaque",
  "ordem_modulos",
  "mostrar_nivel",
];
let aparenciaVivas = [...APARENCIA_OPCIONAIS];

/**
 * @param {string} userId
 * @returns {Promise<import("../tipos/tabelas").AparenciaDePerfil|null>}
 */
export async function aparenciaDe(userId) {
  if (!userId) return null;
  const pedir = () =>
    sb
      .from("perfis")
      .select([APARENCIA_BASE, ...aparenciaVivas].join(","))
      .eq("user_id", userId)
      .maybeSingle();

  let r = await pedir();
  // Uma tentativa perdida por coluna faltando, e só na primeira vez da
  // sessão: `aparenciaVivas` encolhe e fica encolhida.
  while (r.error && aparenciaVivas.length && semColunaDaAparencia(r.error)) {
    const texto = String(r.error.message || "");
    const culpada = aparenciaVivas.find((c) => texto.includes(c));
    // Quando o erro não nomeia a coluna, cai para o mínimo de uma vez —
    // o lado certo de errar, porque o mínimo é o que sempre existiu.
    aparenciaVivas = culpada ? aparenciaVivas.filter((c) => c !== culpada) : [];
    r = await pedir();
  }

  // A asserção é pelo mesmo motivo da `comOpcionais` acima: o `select`
  // é montado em tempo de execução, e o cliente tipado só infere colunas
  // de uma string literal.
  //
  // Em DUAS linhas, e não num cast aninhado numa só: escrito como
  // `/** @type {X} */ (/** @type {unknown} */ (r.data))` o `tsc` perdia o
  // tipo inteiro e passava a acusar TS2339 em TODA propriedade, inclusive
  // nas que existem desde sempre. O sintoma parecia um typedef quebrado e
  // era a forma do cast.
  /** @type {unknown} */
  const cru = r.data;
  const data = /** @type {import("../tipos/tabelas").PerfilLinha|null} */ (cru);
  if (r.error || !data) return null;
  /** @param {unknown} v */
  const texto = (v) => (typeof v === "string" && v ? v : null);
  /** @param {unknown} v @returns {string[]} */
  const lista = (v) => (Array.isArray(v) ? v : []);
  return {
    titulo: texto(data.titulo),
    cor: texto(data.cor_destaque),
    destaques: lista(data.destaques),
    banner: texto(data.banner_url),
    moldura: texto(data.moldura),
    molduraCor: texto(data.moldura_cor),
    insignias: lista(data.insignias),
    statusEmoji: texto(data.status_emoji),
    statusTexto: texto(data.status_texto),
    statusExpiraEm: texto(data.status_expira_em),
    lendoAgora: texto(data.lendo_agora),
    obraDaVez: texto(data.obra_da_vez),
    listaDestaque: texto(data.lista_destaque),
    ordemModulos: lista(data.ordem_modulos),
    // ---------- `!== false`, e não `|| true` ----------
    // A coluna nasce `true` no banco, mas antes da migração ela nem
    // existe e chega `undefined`. Os dois casos querem dizer "mostra".
    // `|| true` diria a mesma coisa aqui, mas mentiria no dia em que
    // alguém guardasse `0` ou `""` — e este é o campo que decide se um
    // número aparece no perfil de outra pessoa.
    mostrarNivel: data.mostrar_nivel !== false,
    // Cru, e não normalizado: quem lê passa pelo `visibilidadeDe`, que é
    // quem conhece a lista fechada e o padrão. Normalizar aqui daria dois
    // lugares decidindo o mesmo.
    visibilidade: texto(data.visibilidade),
  };
}

/** @param {unknown} erro */
const semColunaDaAparencia = (erro) => {
  const e = /** @type {{ code?: string, message?: string }|null} */ (erro);
  const nomes = new RegExp(APARENCIA_OPCIONAIS.join("|"));
  return !!e && (e.code === "42703" || nomes.test(e.message || ""));
};

// Convida alguém pelo @nick.
//
// ---------- por que o `de` vai explícito ----------
// Ele NÃO tem default no banco. Toda outra tabela do app tem
// `default auth.uid()` na coluna do dono (`obras.user_id`,
// `mensagens.de`, `seguidores.seguidor`, `atividades.user_id`…), e a
// `amizades.de` é a única que ficou de fora — é `not null` e mais nada.
//
// Omiti-lo mandava a coluna nula, e a política de insert
// (`with check (auth.uid() = de)`) comparava com nulo: nem verdadeiro
// nem falso, então RECUSA. O convite morria com "new row violates
// row-level security policy for table amizades", que aponta para a
// política — o lugar errado. A política está certa; faltava o valor.
// ---------- quem é o @nick ----------
// A mesma função do banco do convite por @nick: exige sessão, não devolve
// o e-mail e responde "ninguém" quando há bloqueio entre as duas contas
// (ver supabase/definer-privilegio-minimo.sql). É ela que abre o perfil
// pelo endereço `estanty.com.br/<nick>` — ver hooks/usePerfilPorEndereco.js.
/**
 * @param {string} nick
 * @returns {Promise<{ user_id: string, display_name: string|null, username: string|null } | null>}
 */
export async function buscarPorNick(nick) {
  const { data, error } = await sb.rpc("buscar_por_nick", { nick });
  if (error) throw error;
  return (Array.isArray(data) ? data[0] : data) || null;
}

/**
 * @param {string} nick
 * @param {string|null|undefined} meuId
 * @returns {Promise<{ user_id: string, display_name: string|null, username: string|null }>}
 */
export async function convidarPorNick(nick, meuId) {
  const { data, error } = await sb.rpc("buscar_por_nick", { nick });
  if (error) throw error;
  const achado = Array.isArray(data) ? data[0] : data;
  if (!achado) throw new Error(`Ninguém encontrado com o @${nick}.`);
  if (!meuId) throw new Error("Faça login de novo para convidar alguém.");
  if (achado.user_id === meuId) throw new Error("Esse @ é o seu.");
  const { error: e2 } = await sb.from("amizades").insert({ de: meuId, para: achado.user_id });
  if (e2)
    throw new Error(
      /duplicate|unique/i.test(e2.message) ? "Vocês já têm um convite ou amizade." : e2.message
    );
  return achado;
}

/**
 * @param {string} id
 * @returns {Promise<void>}
 */
export async function aceitarAmizade(id) {
  const { error } = await sb.from("amizades").update({ status: "aceita" }).eq("id", id);
  if (error) throw error;
}

/**
 * @param {string} id
 * @returns {Promise<void>}
 */
export async function removerAmizade(id) {
  const { error } = await sb.from("amizades").delete().eq("id", id);
  if (error) throw error;
}

// ---------- grupos ----------

/**
 * @param {string} meuId
 * @returns {Promise<{ grupos: Grupo[], membros: Record<string, string[]> }>}
 */
export async function listarGrupos(meuId) {
  const { data: gm } = await sb.from("grupo_membros").select("grupo_id").eq("user_id", meuId);
  const ids = (gm || []).map((g) => g.grupo_id);
  if (!ids.length) return { grupos: [], membros: {} };

  // as duas consultas seguintes não dependem uma da outra: vão juntas
  const [{ data: grupos }, { data: todos }] = await Promise.all([
    sb.from("grupos").select("*").in("id", ids).order("created_at", { ascending: false }),
    sb.from("grupo_membros").select("grupo_id,user_id").in("grupo_id", ids),
  ]);

  /** @type {Record<string, string[]>} */
  const membros = {};
  (todos || []).forEach((m) => {
    (membros[m.grupo_id] = membros[m.grupo_id] || []).push(m.user_id);
  });
  return { grupos: grupos || [], membros };
}

/**
 * @param {string} nome
 * @param {string} emoji
 * @param {string} meuId
 * @param {string[]} [convidados]
 * @returns {Promise<Grupo>}
 */
export async function criarGrupo(nome, emoji, meuId, convidados = []) {
  // ---------- de uma vez só, quando o banco souber ----------
  // Os dois inserts abaixo são três idas ao servidor, e o terceiro passo
  // é COMPENSAÇÃO: se o insert de membros falhar, o grupo recém-criado é
  // apagado. Só que a compensação também pode falhar — rede caindo entre
  // as duas chamadas, ou a aba fechando — e aí sobra um grupo sem membro
  // nenhum, invisível até para o dono (o `listarGrupos` parte de
  // `grupo_membros`).
  //
  // A função faz os dois na MESMA transação. Ver
  // supabase/criar-grupo-transacional.sql.
  const { data: viaFuncao, error: erroFuncao } = await sb.rpc("criar_grupo", {
    p_nome: nome,
    p_emoji: emoji,
    p_convidados: convidados,
  });
  if (!erroFuncao && viaFuncao) return viaFuncao;
  // Só cai para o caminho antigo quando a função NÃO EXISTE. Um erro de
  // regra — convidado que deixou de ser amigo — precisa subir: tentar de
  // novo pelo caminho antigo daria o mesmo erro depois de já ter criado
  // o grupo.
  if (erroFuncao && !funcaoAusente(erroFuncao)) throw erroFuncao;

  const { data: g, error } = await sb
    .from("grupos")
    .insert({ nome, emoji, dono: meuId })
    .select()
    .single();
  if (error) throw error;
  const linhas = [{ grupo_id: g.id, user_id: meuId, papel: "dono" }].concat(
    convidados.map((uid) => ({ grupo_id: g.id, user_id: uid, papel: "membro" }))
  );
  // ---------- o erro daqui NÃO pode ser engolido ----------
  // O `grupo-so-com-amigos.sql` fechou a política de INSERT: só entra
  // quem é amigo ACEITO do dono (ou o próprio dono). Um convidado que
  // deixou de ser amigo entre carregar a lista e tocar em "criar" faz a
  // RLS recusar — e como é UM insert só, ele cai INTEIRO, o dono
  // incluso.
  //
  // Sem conferir, o que sobrava era um grupo sem nenhum membro: como
  // `listarGrupos` parte de `grupo_membros`, ele nem aparece na tela do
  // dono — fica órfão no banco, e a pessoa vê "Grupo criado!" sem grupo
  // nenhum. Apagar o grupo recém-criado devolve a tela ao que era, e o
  // `throw` deixa o NovoGrupo dizer que não deu.
  const { error: erroMembros } = await sb.from("grupo_membros").insert(linhas);
  if (erroMembros) {
    await sb.from("grupos").delete().eq("id", g.id);
    throw erroMembros;
  }
  return g;
}

// Dono apaga o grupo; membro apenas sai.
/**
 * @param {string} grupoId
 * @param {string} meuId
 * @param {boolean} souDono
 * @returns {Promise<void>}
 */
export async function sairDoGrupo(grupoId, meuId, souDono) {
  if (souDono) {
    const { error } = await sb.from("grupos").delete().eq("id", grupoId);
    if (error) throw error;
  } else {
    const { error } = await sb
      .from("grupo_membros")
      .delete()
      .eq("grupo_id", grupoId)
      .eq("user_id", meuId);
    if (error) throw error;
  }
}

// ---------- estante do amigo (somente leitura) ----------

// As colunas que as telas de amigo realmente mostram. Era select("*"),
// que trazia junto o campo `notes` — a anotação PRIVADA de cada obra. A
// tela não desenha isso, mas o dado chegava ao navegador do amigo, a um
// F12 de distância. O que a interface não mostra também não deve descer.
const COLUNAS_VISIVEIS =
  "id,user_id,name,chapter,last_chapter,status,tipo,cover_url,favorite,rating,tags,updated_at";

// `midia_id` é o vínculo com o catálogo canônico, e é o que vai deixar
// a trilha comparar obras por IDENTIDADE em vez de adivinhar pelo nome.
//
// Só que a coluna existe depois de o `supabase/midias.sql` ser rodado no
// painel — e pedir coluna que não existe faz o PostgREST recusar a
// consulta INTEIRA (código 42703). A estante do amigo e a trilha
// ficariam vazias até alguém rodar o SQL.
//
// Então: pede; se o banco disser que não conhece a coluna, anota e passa
// a pedir sem ela. Uma tentativa perdida por sessão, e nada quebra —
// nem antes de rodar o SQL, nem depois.
let temCatalogo = true;

/** @param {{ code?: string, message?: string }|null|undefined} erro */
const colunaAusente = (erro) =>
  !!erro && (erro.code === "42703" || /midia_id/.test(erro.message || ""));

/** @param {string} colunas */
const comCatalogo = (colunas) => (temCatalogo ? `${colunas},midia_id` : colunas);

// Roda a consulta e, se ela só falhou por causa da coluna nova, tenta
// de novo sem ela.
/**
 * O `data` sai daqui como `unknown`: quem sabe a FORMA é a lista de
 * colunas que cada chamador passa, e ela é texto. Por isso cada um faz
 * a conversão logo abaixo, dizendo qual recorte pediu — e o
 * `colunas-do-banco.test.js` é quem confere que esse texto e o recorte
 * combinam.
 *
 * @param {(com: (colunas: string) => string) => PromiseLike<{ data: unknown, error: unknown }>} consultar
 * @returns {Promise<{ data: unknown, error: unknown }>}
 */
async function tolerandoSemCatalogo(consultar) {
  let r = await consultar(comCatalogo);
  if (r.error && temCatalogo && colunaAusente(r.error)) {
    temCatalogo = false;
    r = await consultar(comCatalogo);
  }
  return r;
}

// ---------- a estante alheia passa pela função, não pela tabela ----------
// `estante_do_perfil` (supabase/estante-visivel.sql) devolve as MESMAS
// colunas do `COLUNAS_VISIVEIS` acima, e por isso o recorte não muda de
// forma. O que muda é quem responde: a função conhece
// `perfis.estante_visivel`, e a RLS de `obras` não conhece nem vai
// conhecer — ensiná-la abriria a LINHA INTEIRA (com `resenha` e `link`)
// para quem só devia ver a capa e a nota.
//
// Antes de o SQL ser rodado a função não existe, o PostgREST responde
// PGRST202, e aí a leitura volta para a tabela: a estante do AMIGO
// continua abrindo, que é o que já funcionava. O que não funciona antes
// do SQL é a estante pública de quem não é amigo — e ela não funcionava
// mesmo, então nada regride.
let temFuncaoEstante = true;

// ---------- Os números de quem se visita ----------
// `estatisticas_publicas` (supabase/perfil-fase-2-leitura.sql) devolve
// totais e a maior maratona, e nunca uma linha de `leituras` — que é
// histórico privado, com uma linha por capítulo e hora. Quem autoriza é
// a `pode_ver_estante`, a MESMA porta da estante e das coleções: a
// vitrine não ganhou regra própria.
//
// ---------- o fuso vai daqui, e não do banco ----------
// O dia da maratona é o dia de QUEM LEU... e este argumento manda o fuso
// de quem OLHA, que é o relógio deste navegador. São a mesma coisa no
// caso normal (quem visita e quem é visitado moram no mesmo lugar, ou a
// diferença não muda a data) e não são no caso raro. A escolha é
// deliberada: o app inteiro conta dia pelo `diaLocal()`, e o dono vendo
// "4 de janeiro" no próprio perfil precisa ver "4 de janeiro" no perfil
// que o amigo abre — senão o mesmo dado teria duas datas na mesma tela.
//
// Sem o argumento o banco agruparia por UTC, e aí a conta discordaria da
// do app para todo mundo que lê à noite no Brasil (medido: as mesmas
// leituras dão 10/03 em UTC e 09/03 em São Paulo).
let temFuncaoEstatisticas = true;

/**
 * ---------- `totais` vem nulo enquanto a migração não rodou ----------
 * A versão anterior desta função devolvia DOIS totais, e o de capítulos
 * era mangá + livro. Somar aquilo como XP faria uma página de livro
 * valer um capítulo de mangá, e quem lê livro apareceria com dez vezes
 * o nível de quem lê mangá.
 *
 * Então o caminho aqui não é adivinhar: enquanto as quatro colunas não
 * chegarem, `totais` é `null` e a tela não desenha nível nenhum. Um
 * número errado é pior que número nenhum — o errado a pessoa acredita.
 *
 * @param {string} uid
 * @returns {Promise<{ totalCapitulos: number, totalEpisodios: number, maiorMaratona: number, maiorMaratonaDia: string|null, totais: import("../lib/nivel").Totais|null }|null>}
 */
export async function estatisticasDe(uid) {
  if (!uid || !temFuncaoEstatisticas) return null;
  let fuso = "UTC";
  try {
    fuso = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch (e) {
    /* navegador sem Intl completo: UTC é o padrão do próprio banco */
  }

  const { data, error } = await sb.rpc("estatisticas_publicas", { alvo: uid, fuso });
  if (error) {
    // Antes da migração a função não existe, e a tela some — como sumia
    // antes deste recurso. Uma tentativa por sessão, e fica anotado.
    if (funcaoEstatisticasAusente(error)) {
      temFuncaoEstatisticas = false;
      return null;
    }
    throw error;
  }

  // `returns table` chega como array de uma linha.
  const linha = Array.isArray(data) ? data[0] : data;
  if (!linha) return null;
  // A pergunta é pela coluna EXISTIR, e não pelo valor: quem nunca leu
  // livro tem `total_paginas` igual a 0, e `0 || null` daria null — o
  // nível sumiria justamente para quem só lê mangá.
  const temQuatro = linha.total_paginas !== undefined && linha.total_minutos !== undefined;

  return {
    totalCapitulos: Number(linha.total_capitulos) || 0,
    totalEpisodios: Number(linha.total_episodios) || 0,
    maiorMaratona: Number(linha.maior_maratona) || 0,
    maiorMaratonaDia: linha.maior_maratona_dia || null,
    totais: temQuatro
      ? {
          capitulos: Number(linha.total_capitulos) || 0,
          episodios: Number(linha.total_episodios) || 0,
          paginas: Number(linha.total_paginas) || 0,
          minutos: Number(linha.total_minutos) || 0,
        }
      : null,
  };
}

/** @param {{ code?: string, message?: string }|null|undefined} erro */
const funcaoEstatisticasAusente = (erro) =>
  !!erro &&
  (erro.code === "42883" ||
    erro.code === "PGRST202" ||
    /estatisticas_publicas|could not find|schema cache/i.test(erro.message || ""));

/** @param {{ code?: string, message?: string }|null|undefined} erro */
const funcaoEstanteAusente = (erro) =>
  !!erro &&
  (erro.code === "42883" ||
    erro.code === "PGRST202" ||
    /estante_do_perfil|could not find|schema cache/i.test(erro.message || ""));

/**
 * @param {string} uid
 * @returns {Promise<ObraVisivel[]>}
 */
export async function obrasDoAmigo(uid) {
  if (temFuncaoEstante) {
    const { data, error } = await sb.rpc("estante_do_perfil", { dono: uid });
    if (!error) return /** @type {ObraVisivel[]} */ (data || []);
    if (!funcaoEstanteAusente(error)) throw error;
    temFuncaoEstante = false;
  }

  const { data, error } = await tolerandoSemCatalogo((com) =>
    sb
      .from("obras")
      .select(com(COLUNAS_VISIVEIS))
      .eq("user_id", uid)
      .order("updated_at", { ascending: false })
  );
  if (error) throw error;
  return /** @type {ObraVisivel[]} */ (data || []);
}

// Obras de vários amigos de uma vez (usado pela Trilha).
/**
 * @param {string[]} ids
 * @returns {Promise<ObraDaTrilha[]>}
 */
// ---------- os números do ranking, contados no banco ----------
// O `obrasDeVarios` abaixo baixa TODA obra de TODO amigo para o
// navegador somar. Com 30 amigos de 200 obras são 6.000 linhas por
// abertura da aba Social, no celular, para produzir 30 números.
//
// Estas duas devolvem os números prontos e UMA obra por pessoa. Ver
// supabase/resumo-dos-amigos.sql — e note que elas NÃO são
// `security definer`: a RLS filtra sozinha, então o `ids` é recorte e
// nunca permissão.
/**
 * @param {string[]} ids
 * @returns {Promise<Record<string, {obras: number, caps: number,
 *   finalizadas: number, ativas: number, porTipo: Record<string, number>}>|null>}
 */
export async function resumoDosAmigos(ids) {
  if (!ids || !ids.length) return {};
  const { data, error } = await sb.rpc("resumo_dos_amigos", { p_ids: ids });
  if (error) {
    if (funcaoAusente(error)) return null;
    throw error;
  }
  /** @type {Record<string, {obras:number,caps:number,finalizadas:number,ativas:number,porTipo:Record<string,number>}>} */
  const mapa = {};
  for (const l of data || []) {
    mapa[l.user_id] = {
      obras: Number(l.obras) || 0,
      caps: Number(l.caps) || 0,
      finalizadas: Number(l.finalizadas) || 0,
      ativas: Number(l.ativas) || 0,
      // A UNIDADE ("cap.", "ep.") continua sendo decisão de tela: o
      // helpers.js tem a tabela tipo → unidade, e duplicá-la no SQL faria
      // as duas divergirem no dia em que um tipo novo aparecesse.
      porTipo: l.por_tipo || {},
    };
  }
  return mapa;
}

/**
 * O recorte "Mangás/Manhwas" do ranking, somado no banco.
 *
 * No molde do `resumoDosAmigos`: `null` quer dizer "este banco ainda
 * não tem a função" (supabase/status-dropado.sql não rodou), e aí quem
 * chama faz a conta no navegador com `estantesDe` + `resumosDeMangas` —
 * a MESMA regra, que mora em lib/ranking.js.
 *
 * Não é `security definer`: a RLS de `obras` decide de quem se vê a
 * estante (amizade, bloqueio, `estante_visivel`), e o `ids` é só o
 * recorte, nunca a permissão.
 *
 * Só vem quem tem pelo menos dois mangás na estante (o `having` da
 * função); `mangas` é essa contagem, para o app aplicar a mesma régua.
 *
 * @param {string[]} ids
 * @returns {Promise<Record<string, {pontos:number, finalizadas:number, mangas:number}>|null>}
 */
export async function rankingMangasDosAmigos(ids) {
  if (!ids || !ids.length) return {};
  const { data, error } = await sb.rpc("ranking_mangas_dos_amigos", { p_ids: ids });
  if (error) {
    if (funcaoAusente(error)) return null;
    throw error;
  }
  /** @type {Record<string, {pontos:number, finalizadas:number, mangas:number}>} */
  const mapa = {};
  for (const l of data || []) {
    mapa[l.user_id] = {
      // `numeric` chega como número no JSON do PostgREST, mas um proxy
      // ou uma versão futura que o mande como texto não pode virar NaN
      // no placar.
      pontos: Number(l.pontos) || 0,
      finalizadas: Number(l.finalizadas) || 0,
      mangas: Number(l.mangas) || 0,
    };
  }
  return mapa;
}

/**
 * A última obra que cada pessoa mexeu — uma linha por amigo, em vez da
 * estante toda.
 *
 * @param {string[]} ids
 * @returns {Promise<ObraDaTrilha[]|null>}
 */
export async function ultimaObraDeCada(ids) {
  if (!ids || !ids.length) return [];
  const { data, error } = await sb.rpc("ultima_obra_de_cada", { p_ids: ids });
  if (error) {
    if (funcaoAusente(error)) return null;
    throw error;
  }
  return /** @type {ObraDaTrilha[]} */ (data || []);
}

/**
 * @param {string[]} ids
 * @returns {Promise<ObraDaTrilha[]>}
 */
export async function obrasDeVarios(ids) {
  if (!ids.length) return [];
  // `status` entrou aqui para esta busca servir também à "última obra
  // que o amigo mexeu", que antes era uma segunda consulta à mesma tabela.
  //
  // ---------- e `rating` faltava, sem ninguém notar ----------
  // O `NotasCard` compara a SUA média de notas com a dos seus amigos:
  // `mediaEDesvio(obrasAmigos)`, que lê `o.rating`. Como esta consulta
  // não pedia a coluna, a média dava `null`, o `contraAmigos` devolvia
  // `null` e a linha simplesmente não era desenhada — nunca. Não era
  // número errado na tela: era uma comparação que não existia, e que
  // ninguém percebeu faltar porque a ausência é silenciosa.
  //
  // Não abre nada novo: `rating` já está em `COLUNAS_VISIVEIS`, ou seja,
  // a nota do amigo já aparece quando se abre a estante dele. A política
  // "amigos veem obras" é a mesma nos dois caminhos.
  //
  // Se um dia estas estantes deixarem de ser baixadas na carga do Social
  // (ver o comentário do `carregarFeed` sobre montar plateia no banco),
  // esta média tem de passar a vir do `resumo_dos_amigos` — pedir a
  // coluna aqui só faz sentido enquanto as linhas já descem de qualquer
  // forma.
  const { data } = await tolerandoSemCatalogo((com) =>
    sb
      .from("obras")
      .select(com("user_id,name,chapter,last_chapter,status,rating,updated_at"))
      .in("user_id", ids)
  );
  return /** @type {ObraDaTrilha[]} */ (data || []);
}

// ---------- curtidas ----------

/**
 * @param {string[]} obraIds
 * @param {string} meuId
 * @returns {Promise<Record<string, { n: number, eu: boolean }>>}
 */
export async function curtidasDe(obraIds, meuId) {
  if (!obraIds.length) return {};
  const { data } = await sb.from("curtidas").select("obra_id,user_id").in("obra_id", obraIds);
  /** @type {Record<string, { n: number, eu: boolean }>} */
  const mapa = {};
  (data || []).forEach((c) => {
    mapa[c.obra_id] = mapa[c.obra_id] || { n: 0, eu: false };
    mapa[c.obra_id].n++;
    if (c.user_id === meuId) mapa[c.obra_id].eu = true;
  });
  return mapa;
}

/**
 * @param {string} obraId
 * @param {boolean} jaCurtiu
 * @param {string} meuId
 * @returns {Promise<void>}
 */
export async function alternarCurtida(obraId, jaCurtiu, meuId) {
  if (jaCurtiu) {
    await sb.from("curtidas").delete().eq("obra_id", obraId).eq("user_id", meuId);
  } else {
    const { error } = await sb.from("curtidas").insert({ obra_id: obraId });
    if (error) throw error;
  }
}
// ---------- por que NÃO há mais um `atividadeDeAmigos` ----------
// Existia, e já não era chamado por ninguém: o "está lendo X" da lista
// de conversas passou a sair de `obrasDeVarios` + `ultimaDeCada`, e
// esta função ficou para trás com um defeito dentro — o `limit(80)`
// dela era para TODOS os amigos somados, então um amigo que editasse 80
// obras esconderia todos os outros.
//
// Saiu junto com o cartão "Últimas atualizações", que o feed
// substituiu. Deixá-la seria guardar um bug para quem um dia precisasse
// de "a última obra de cada amigo" e a encontrasse pelo nome.

// Quantas visualizações a sua estante recebeu.
/** @returns {Promise<number|string>} */
export async function totalVisitas() {
  const { data } = await sb.from("visitas").select("total").maybeSingle();
  return data ? data.total : 0;
}

// Registra que você visitou a estante de alguém (não bloqueia a tela).
/** @param {string} donoId */
export function registrarVisita(donoId) {
  sb.rpc("registrar_visita", { dono_id: donoId }).then(
    () => {},
    () => {}
  );
}

/** @param {string} shareId */
export function registrarVisitaShare(shareId) {
  sb.rpc("registrar_visita_share", { share: shareId }).then(
    () => {},
    () => {}
  );
}

// Estantes de vários amigos de uma vez (usado pelo ranking).
//
// Sem opções, pede exatamente o que sempre pediu: é o caminho de
// reserva do ranking Geral, e ele não muda. O recorte de mangás precisa
// de mais quatro colunas (a regra olha tipo, arquivo, total e
// finalizações) e só das obras de mangá — o mesmo `where tipo =
// 'manga'` da função do banco, que é o que faz os dois caminhos
// listarem as MESMAS pessoas.
export const COLUNAS_RANKING_MANGAS =
  "user_id,chapter,status,updated_at,tipo,tags,last_chapter,finalizacoes";
/**
 * @param {string[]} ids
 * @param {{colunas?: string, tipo?: string}} [opcoes]
 * @returns {Promise<Record<string, (ObraDeProgresso | ObraDoRankingDeMangas)[]>>}
 */
export async function estantesDe(
  ids,
  { colunas = "user_id,chapter,status,updated_at", tipo } = {}
) {
  if (!ids.length) return {};
  let consulta = sb.from("obras").select(colunas).in("user_id", ids);
  if (tipo) consulta = consulta.eq("tipo", tipo);
  const { data } = await consulta;
  /** @type {Record<string, (ObraDeProgresso | ObraDoRankingDeMangas)[]>} */
  const porPessoa = {};
  /** @type {any[]} */ (data || []).forEach((o) => {
    (porPessoa[o.user_id] = porPessoa[o.user_id] || []).push(o);
  });
  return porPessoa;
}

// ---------- seguir ----------
// Só existe depois do supabase/seguidores.sql. Antes disso tudo aqui
// falha, e quem chama trata — não seguir alguém não pode derrubar a
// tela do perfil.

// Quem eu sigo. Devolve um Set porque é sempre usado como "está aí?".
/**
 * @param {string} meuId
 * @returns {Promise<Set<string>>}
 */
export async function quemEuSigo(meuId) {
  const { data, error } = await sb.from("seguidores").select("seguido").eq("seguidor", meuId);
  if (error) throw error;
  return new Set((data || []).map((r) => r.seguido));
}

// ---------- aqui morava `listarIdsPublicos` ----------
// Ela baixava o `user_id` de todo perfil `publico`, sem limite, para o
// `carregarFeed` saber de quem pedir. Saiu por dois motivos que se
// somam: o feed não tem porta nenhuma no app, e o feed-desligado.sql
// derrubou a política que fazia perfil público aparecer para quem não
// segue — então a lista viajava inteira e o banco devolvia zero linha
// para ela. O comentário do `carregarFeed` no socialSlice.js explica
// por que, se isso voltar, a plateia tem de ser montada no banco.

/**
 * @param {string} quem
 * @returns {Promise<void>}
 */
export async function seguir(quem) {
  const { error } = await sb.from("seguidores").insert({ seguido: quem });
  // 23505 é "já seguia" — sucesso disfarçado de erro, igual ao que a
  // lib/fila.js já trata. Dois toques rápidos não devem virar aviso.
  if (error && !ehDuplicata(error)) throw error;
}

/**
 * @param {string} quem
 * @returns {Promise<void>}
 */
export async function deixarDeSeguir(quem) {
  const { error } = await sb.from("seguidores").delete().eq("seguido", quem);
  if (error) throw error;
}

// Quantos seguem uma pessoa. `head: true` pede só a contagem, sem
// trazer as linhas — a lista de seguidores de alguém não é sua para ver
// (ver a RLS em seguidores.sql), e o número é o que a tela mostra.
/**
 * @param {string} quem
 * @returns {Promise<number>}
 */
export async function contarSeguidores(quem) {
  const { count, error } = await sb
    .from("seguidores")
    .select("seguido", { count: "exact", head: true })
    .eq("seguido", quem);
  if (error) throw error;
  return count || 0;
}

// ---------- Sugestão de gente por gosto em comum ----------
// Quem faz a conta é o banco, numa função `security definer` — ver
// supabase/sugestoes-de-perfil.sql para o piso de três obras, as duas
// visibilidades exigidas e a lista de quem NÃO entra. Nenhuma dessas
// regras mora aqui, e isso não é arrumação: a chave anon está no
// bundle, e regra no cliente não é regra.
//
// ---------- a função pode simplesmente não existir ----------
// Só passa a existir depois de alguém rodar o SQL no painel. Antes
// disso o PostgREST responde PGRST202, e a aba Amigos precisa continuar
// inteira: o cartão some, e nada mais muda. Mesmo desenho do
// `notasDaComunidade`, e pelo mesmo motivo.
let temSugestoes = true;

/** @param {{ code?: string, message?: string }|null|undefined} erro */
const semSugestoes = (erro) =>
  !!erro &&
  (erro.code === "42883" ||
    erro.code === "PGRST202" ||
    /could not find|schema cache/i.test(erro.message || ""));

/**
 * @returns {Promise<{ user_id: string, display_name: string|null,
 *                     avatar_url: string|null, em_comum: number,
 *                     exemplos: string[]|null }[]>}
 */
export async function sugestoesDePerfil() {
  if (!temSugestoes) return [];
  const { data, error } = await sb.rpc("sugestoes_de_perfil", {});
  if (error) {
    if (semSugestoes(error)) temSugestoes = false;
    // Sem sugestão é melhor que erro na cara: é um cartão a mais numa
    // tela que funciona sem ele, e derrubar a aba Amigos por causa
    // disso seria trocar o que funciona pelo que é novo.
    return [];
  }
  return data || [];
}
