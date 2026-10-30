// @ts-check
import { sb } from "../lib/supabase";
import { uuid } from "../lib/uuid";
import { limparNick } from "../lib/helpers";

/** @typedef {import("../tipos/tabelas").PerfilCompleto} PerfilCompleto */
/** @typedef {import("../tipos/tabelas").PerfilShare} PerfilShare */

// ---------- Camada de serviço: Perfil ----------

// ---------- o token do link mora em OUTRA tabela ----------
// `share_id` é a chave da estante pública: quem o tem, lê a estante. Ele
// vivia em `perfis`, e a política "perfil publico e publico" entrega a
// linha inteira de qualquer perfil público para qualquer pessoa logada —
// token incluso. Como `visibilidade` nasce 'publico', isso valia para
// todo mundo por padrão.
//
// Permissão por COLUNA não resolveria: dono e estranho são o mesmo papel
// (`authenticated`), então tirar a coluna do papel tiraria do dono junto.
// A separação que existe é por linha, e é a RLS que a faz — daí a
// `perfis_share`, cuja única política é "só o dono".
//
// ---------- e por que as duas leituras viram UM objeto ----------
// O resto do app lê `perfil.share_id` e `perfil.share_enabled` como se
// fossem campos do perfil (EstantePublicaCard.jsx, o store, o backup).
// Mesclar aqui mantém essa forma: a mudança fica presa neste arquivo, e
// nenhuma tela precisa saber que a coluna mudou de casa.
/** @type {("share_id"|"share_enabled")[]} */
const CAMPOS_DO_TOKEN = ["share_id", "share_enabled"];

// A leitura do token sozinha. Existe separada porque o `salvarTitulo`
// também precisa dela: ele grava só uma coluna de `perfis`, mas devolve
// o objeto que a tela guarda no lugar do perfil inteiro — e sem o token
// junto essa gravação APAGA `share_id`/`share_enabled` da memória do
// app, e o cartão da estante pública passa a dizer "desativada".
/**
 * `Pick` e não `PerfilShare` inteiro: a consulta pede duas colunas, e
 * prometer o `user_id` que ela não traz seria mentir para quem chama.
 *
 * @param {string} userId
 * @returns {Promise<Pick<PerfilShare, "share_id"|"share_enabled">|null>}
 */
const lerToken = async (userId) => {
  const { data, error } = await sb
    .from("perfis_share")
    .select("share_id, share_enabled")
    .eq("user_id", userId)
    .maybeSingle();
  // Ver o cabeçalho de `buscarPerfil`: `data` nulo tem dois significados
  // muito diferentes, e o `error` é o único jeito de separá-los.
  if (error) throw error;
  return data;
};

// ---------- "não achei" e "não consegui olhar" não são a mesma coisa ----------
// O `error` das duas consultas era descartado, e as duas saídas viravam
// `null`. Quem chama lê esse `null` como "esta conta ainda não tem
// perfil" — e age:
//
//   - `salvarPerfil` mescla com `{}` e grava por cima;
//   - `alternarEstantePublica` faz `!undefined`, que é `true`: um erro
//     de leitura LIGAVA a estante pública de quem pediu para desligar;
//   - `reivindicarNick` acha que a conta é nova e regrava `username` e
//     `display_name` com o que veio do cadastro — apagando um @nick que
//     a pessoa trocou nas Configurações meses atrás.
//
// Nenhum deles é resistente a uma piscada de rede porque nenhum deles
// tinha como saber. Agora tem: `null` é conta sem perfil, e erro é erro.
/**
 * @param {string} userId
 * @returns {Promise<PerfilCompleto|null>}
 * @throws quando a leitura falha — que é diferente de não haver perfil
 */
export async function buscarPerfil(userId) {
  const [{ data, error }, token] = await Promise.all([
    sb.from("perfis").select("*").eq("user_id", userId).maybeSingle(),
    lerToken(userId),
  ]);
  if (error) throw error;
  // `data` nulo é conta sem perfil ainda — e nesse caso não há o que
  // mesclar: devolver `{...token}` inventaria um perfil que não existe,
  // e o `salvarPerfil` passaria a criar linha em `perfis` sem querer.
  if (!data) return data;
  return { ...data, ...(token || {}) };
}

// ---------- as molduras cedidas pelo painel ----------
// `supabase/molduras-cedidas.sql`. A RLS entrega só as linhas da própria
// conta; o filtro por `user_id` é o mesmo pedido dito em voz alta, e
// não a trava.
//
// Toda falha vira lista vazia, de propósito: é enfeite, e um banco que
// ainda não tem a tabela (ou uma rede que caiu) tem de deixar o perfil
// exatamente como era — com as molduras que a pessoa GANHOU.
/**
 * @param {string} userId
 * @returns {Promise<string[]>} ids das molduras cedidas
 */
export async function moldurasCedidas(userId) {
  try {
    const { data, error } = await sb
      .from("molduras_cedidas")
      .select("moldura")
      .eq("user_id", userId);
    if (error || !Array.isArray(data)) return [];
    return data.map((l) => l.moldura).filter((m) => typeof m === "string");
  } catch {
    return [];
  }
}

// Uma gravação por vez, por usuário — ver o comentário em `salvarPerfil`.
const filaPerfil = new Map(); // userId -> promessa da última gravação em andamento

// Grava MESCLANDO com o perfil existente.
// (ler antes de gravar evita apagar share_id/username — bug real do app antigo)
//
// ---------- por que uma fila, e não só ler-e-gravar ----------
// Ler-então-gravar tem uma corrida: duas chamadas para o MESMO usuário,
// disparadas quase juntas (dois interruptores trocados rápido — ver
// `alternarTipo`/`alternarVisibilidade` em perfil/config/PainelPrivacidade.jsx), podem
// cada uma ler o perfil ANTES de a outra terminar de gravar. Quem grava
// por último então mescla com um "atual" já desatualizado, e apaga
// silenciosamente o que a primeira tinha acabado de escrever — a tela
// mostra os dois trocados, mas o banco perdeu um.
//
// Encadear pela fila (a gravação de um usuário espera a anterior DELE
// terminar antes de ler) fecha essa janela dentro da mesma aba. Entre
// abas ou aparelhos diferentes a corrida continua existindo — exigiria
// controle de versão no banco —, mas é o caso raro; o daqui é o comum.
/**
 * @param {string} userId
 * @param {Partial<PerfilCompleto>} campos
 * @returns {Promise<PerfilCompleto>}
 */
export function salvarPerfil(userId, campos) {
  const anterior = filaPerfil.get(userId) || Promise.resolve();
  const proxima = anterior
    .catch(() => {}) // uma falha anterior não pode travar as gravações seguintes
    .then(async () => {
      // Sem `|| {}`: uma leitura que FALHA agora estoura aqui, e a
      // gravação nem acontece. Antes ela virava `{}` e a mescla seguia
      // como se o perfil estivesse vazio.
      const atual = (await buscarPerfil(userId)) || {};
      // ---------- a gravação se divide em duas ----------
      // O objeto que sobe é o mesmo que desceu, e ele carrega os campos
      // do token junto. Mandá-los para `perfis` daria erro assim que a
      // coluna sair de lá (parte 2 do SQL) — e, antes disso, gravaria no
      // lugar errado em silêncio.
      const doPerfil = { ...atual, ...campos };
      /** @type {Partial<PerfilShare>} */
      const doToken = {};
      for (const k of CAMPOS_DO_TOKEN) {
        if (k in doPerfil) {
          // A correlação entre a chave e o tipo do valor é verdadeira
          // (`share_id` é string, `share_enabled` é boolean), mas não
          // cabe no sistema de tipos sem reescrever o laço em dois `if`
          // repetidos. O `Object.assign` diz isso em uma linha, e o
          // `CAMPOS_DO_TOKEN` tipado logo acima é quem garante que a
          // chave é uma das duas.
          Object.assign(doToken, { [k]: doPerfil[k] });
          delete doPerfil[k];
        }
      }

      const { data, error } = await sb
        .from("perfis")
        .upsert({ ...doPerfil, user_id: userId }, { onConflict: "user_id" })
        .select()
        .maybeSingle();
      if (error) throw error;

      // Só quando o chamador MEXEU no token. Gravar sempre criaria a
      // linha em toda troca de nome ou de tema, e a linha do token
      // nasce sozinha no cadastro.
      let token = null;
      if (CAMPOS_DO_TOKEN.some((k) => k in campos)) {
        const r = await sb
          .from("perfis_share")
          .upsert({ ...doToken, user_id: userId }, { onConflict: "user_id" })
          .select("share_id, share_enabled")
          .maybeSingle();
        if (r.error) throw r.error;
        token = r.data;
      }
      // devolve com a mesma forma de sempre, para quem chamou não notar
      return { ...data, ...(token || doToken) };
    });
  filaPerfil.set(userId, proxima);
  return proxima;
}

// ---------- o @nick escolhido no cadastro vira linha aqui ----------
// Chamado uma vez, na primeira sessão. Antes disso o @nick só existe
// como metadado do Auth: a linha de `perfis` precisa de `auth.uid()`
// para nascer, e no cadastro com confirmação por email a sessão só
// aparece depois do clique no link.
//
// Devolve `null` quando não há nada a fazer — é o caso comum, em toda
// abertura do app de quem já tem perfil.
/**
 * @param {{ id: string, user_metadata?: { username?: string, display_name?: string } }|null|undefined} user
 * @param {PerfilCompleto|null|undefined} perfilAtual
 * @returns {Promise<PerfilCompleto|null>}
 */
export async function reivindicarNick(user, perfilAtual) {
  const desejado = limparNick(user?.user_metadata?.username);
  // já tem perfil, ou nunca escolheu @nick no cadastro: nada a fazer
  if (!user || perfilAtual || !desejado || desejado.length < 3) return null;

  // ---------- e daqui para baixo NADA pode escapar ----------
  // Quem chama isto é o `useAuth`, no meio do caminho que carrega o
  // perfil. Uma exceção aqui — rede fora, função ainda fechada ao
  // visitante, corrida no índice único — cairia no `catch` de lá e
  // levaria junto o `setPerfil`: a pessoa entraria SEM PERFIL por causa
  // de um apelido.
  //
  // Um teste já pegou exatamente isso, com um dublê incompleto. O
  // `try` largo é a resposta: reivindicar o @nick é um extra, e extra
  // que falha não pode derrubar o essencial.
  try {
    // Entre o cadastro e o primeiro login cabe uma confirmação por
    // email, que pode levar dias. O @nick estava livre quando a pessoa
    // digitou; agora pode não estar — e sem esta conferida o `upsert`
    // bateria no índice único.
    if (!(await nickDisponivel(desejado))) return null;
    return await salvarPerfil(user.id, {
      username: desejado,
      display_name: user.user_metadata?.display_name || "Leitor",
    });
  } catch {
    // A saída é sempre a mesma: a pessoa escolhe o @nick nas
    // Configurações, onde a conferência acontece com sessão.
    return null;
  }
}

// O @nick ainda está livre?
/**
 * @param {string} nick
 * @returns {Promise<boolean>}
 */
export async function nickDisponivel(nick) {
  const { data, error } = await sb.rpc("nick_disponivel", { nick });
  if (error) throw error;
  return data !== false;
}

// Liga/desliga a estante pública preservando o resto do perfil.
/**
 * @param {string} userId
 * @returns {Promise<PerfilCompleto>}
 */
export async function alternarEstantePublica(userId) {
  const atual = await buscarPerfil(userId);
  return salvarPerfil(userId, { share_enabled: !atual?.share_enabled });
}

// ---------- girar o token do link ----------
// Desligar a estante não troca o link: religar devolve o MESMO endereço.
// Isso deixava "revogar" existindo só na forma de "deixar desligado para
// sempre" — e quem não tem acesso ao painel do banco (ou seja, todo
// mundo menos o dono do projeto) não tinha saída nenhuma para um link
// que vazou num print, num grupo ou num histórico de conversa.
//
// Trocar o `share_id` mata o endereço antigo na hora: as funções do
// banco (`estante_publica`, `resumo_publico`) procuram por ele, e o que
// não bate não devolve linha.
/**
 * @param {string} userId
 * @returns {Promise<PerfilCompleto>}
 */
export async function girarLinkPublico(userId) {
  return salvarPerfil(userId, { share_id: uuid() });
}

// Nome exibido, e-mail e/ou nova senha (dados da conta, não do perfil).
// Trocar o e-mail dispara uma confirmação por link para o endereço novo;
// a conta só passa a usá-lo depois que a pessoa clicar no link.
/**
 * @param {{ displayName?: string, novoEmail?: string, novaSenha?: string }} dados
 * @returns {Promise<import("@supabase/supabase-js").User|null>}
 */
export async function atualizarConta({ displayName, novoEmail, novaSenha }) {
  const payload = {};
  if (displayName) payload.data = { display_name: displayName };
  if (novoEmail) payload.email = novoEmail;
  if (novaSenha) payload.password = novaSenha;
  const { data, error } = await sb.auth.updateUser(payload);
  if (error) throw error;
  return data.user;
}

// Confere a senha atual antes de permitir a troca.
/**
 * @param {string} email
 * @param {string} senha
 * @returns {Promise<boolean>}
 */
export async function conferirSenha(email, senha) {
  const { error } = await sb.auth.signInWithPassword({ email, password: senha });
  return !error;
}

// ---------- sair dos OUTROS aparelhos ----------
// Espelha o "Aplicativos e sessões" do X: derruba toda sessão desta
// conta que não seja a deste aparelho. O Supabase revoga os refresh
// tokens dos outros no servidor; os access tokens que eles já têm
// continuam valendo até vencer (uma hora, no máximo), e é na primeira
// renovação que cada um cai para a tela de entrada. Por isso a tela diz
// "em até uma hora", e não "agora".
//
// É a ÚNICA função do app que mexe em outra sessão. O `logout` do
// authService é sempre local, e passa antes pelo `sairComSeguranca`,
// que esvazia a fila offline — este caminho não passa por lá em
// aparelho nenhum. O que isso custa está escrito no item 22 do
// PENDENTE.md e na confirmação que o `PainelSeguranca` mostra antes.
//
// `scope: "others"` e não `"global"`: o global derrubaria ESTA sessão
// também, e a pessoa acabaria na tela de entrada sem ter pedido para
// sair daqui.
/** @returns {Promise<void>} */
export async function sairDosOutrosAparelhos() {
  const { error } = await sb.auth.signOut({ scope: "others" });
  if (error) throw error;
}

// Guarda a inscrição de push desta pessoa (uma por aparelho).
/**
 * @param {string} userId
 * @param {{ endpoint: string, p256dh: string, auth: string }} inscricao
 * @returns {Promise<void>}
 */
export async function salvarInscricaoPush(userId, inscricao) {
  const { error } = await sb
    .from("push_inscricoes")
    .upsert({ user_id: userId, ...inscricao }, { onConflict: "endpoint" });
  if (error) throw error;
}

// A pausa dos avisos apaga a inscrição DESTE aparelho; as outras ficam.
// A política "própria inscrição: apagar" (supabase/push-setup.sql) já
// limita ao dono.
/** @param {string} userId @param {string} endpoint */
export async function removerInscricaoPush(userId, endpoint) {
  const { error } = await sb
    .from("push_inscricoes")
    .delete()
    .eq("user_id", userId)
    .eq("endpoint", endpoint);
  if (error) throw error;
}

// ---------- o título da conta ----------
// Grava só esta coluna, e não por um upsert do perfil inteiro: aquele
// leria o perfil todo e regravaria tudo, o que aqui significaria três
// idas ao servidor para trocar uma palavra.
//
// Ainda assim passa pela MESMA fila de `salvarPerfil`: sem isso, uma
// gravação concorrente de `salvarPerfil` (outro interruptor em
// perfil/config/PainelPrivacidade.jsx) que tivesse lido o perfil ANTES desta gravação
// terminar reescreveria a linha inteira com o `titulo` velho por cima —
// a mesma corrida que a fila já fecha para os outros campos.
//
// `null` é o padrão ("Leitor"): guardar a palavra faria o valor depender
// de ela continuar escrita igual no código.
//
// ---------- e o retorno leva o token junto ----------
// Quem chama guarda o que volta daqui NO LUGAR do perfil inteiro
// (`setPerfil(novo)`, no TituloCard). Enquanto `share_id` era coluna de
// `perfis`, o `select()` o trazia de graça; agora ele mora na
// `perfis_share`, e devolver só a linha de `perfis` apagaria o token da
// memória do app — o cartão da estante pública passaria a dizer
// "desativada", com o link sumido, até a próxima recarga da página.
// É a mesma mescla que o `buscarPerfil` e o `salvarPerfil` fazem.
//
// O erro NÃO é engolido de propósito. Quem chama precisa distinguir
// "falhou" de "a coluna ainda não existe neste banco" (42703, de quem
// não rodou supabase/titulo-perfil.sql) para dizer a coisa certa.
/**
 * @param {string} userId
 * @param {string|null} titulo
 * @returns {Promise<PerfilCompleto|null>}
 */
export function salvarTitulo(userId, titulo) {
  const anterior = filaPerfil.get(userId) || Promise.resolve();
  const proxima = anterior
    .catch(() => {})
    .then(async () => {
      const { data, error } = await sb
        .from("perfis")
        .update({ titulo })
        .eq("user_id", userId)
        .select()
        .maybeSingle();
      if (error) throw error;
      if (!data) return data;
      return { ...data, ...((await lerToken(userId)) || {}) };
    });
  filaPerfil.set(userId, proxima);
  return proxima;
}

// ---------- a aparência que os outros veem ----------
// Cor de destaque e vitrine de destaques. Grava só as colunas que
// chegam, pelo mesmo caminho e pelo mesmo motivo do `salvarTitulo` logo
// acima: um upsert do perfil inteiro leria tudo e regravaria tudo, o que
// aqui significaria três idas ao servidor para trocar uma palavra de
// cinco letras.
//
// Passa pela MESMA fila: sem isso, um `salvarPerfil` concorrente (outro
// interruptor em perfil/config/) que tivesse lido o perfil ANTES desta
// gravação terminar reescreveria a linha inteira com a cor velha por
// cima.
//
// O retorno leva o token junto pela terceira vez, e pela terceira razão
// idêntica: quem chama guarda o que volta daqui NO LUGAR do perfil, e a
// `perfis_share` não vem no `select()` de `perfis`.
//
// O erro NÃO é engolido: quem chama precisa separar "falhou" de "este
// banco ainda não tem as colunas" (42703, de quem não rodou o
// supabase/aparencia-perfil.sql) para dizer a coisa certa.
/**
 * @param {string} userId
 * @param {{ cor_destaque?: string|null, destaques?: string[]|null, moldura?: string|null, insignias?: string[]|null, status_emoji?: string|null, status_texto?: string|null, status_expira_em?: string|null, lendo_agora?: string|null, ordem_modulos?: string[]|null }} campos
 * @returns {Promise<PerfilCompleto|null>}
 */
export function salvarAparencia(userId, campos) {
  const anterior = filaPerfil.get(userId) || Promise.resolve();
  const proxima = anterior
    .catch(() => {})
    .then(async () => {
      const { data, error } = await sb
        .from("perfis")
        .update(campos)
        .eq("user_id", userId)
        .select()
        .maybeSingle();
      if (error) throw error;
      if (!data) return data;
      return { ...data, ...((await lerToken(userId)) || {}) };
    });
  filaPerfil.set(userId, proxima);
  return proxima;
}
