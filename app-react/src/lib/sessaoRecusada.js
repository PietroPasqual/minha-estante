// ---------- o token que o aparelho acha válido e o servidor recusa ----------
// O supabase-js decide sozinho quando renovar a sessão, pelo RELÓGIO DO
// APARELHO: enquanto `expires_at` estiver no futuro para ele, o token
// vai em todo pedido sem renovação nenhuma. Com o relógio atrasado, o
// token já venceu no servidor e continua "valendo" no aparelho.
//
// Em 24/09 foi o que aconteceu com um amigo do dono, no Firefox do
// Windows: um token emitido às 21:00 de 23/09 ainda ia em todo pedido às
// 20:37 de 24/09, vencido havia 22h36. Estante, perfil, amigos e a busca
// do TMDB voltaram 401, e o app nem tentou renovar — o relógio dele
// dizia que não precisava.
//
// ---------- a regra ----------
// Um 401 num pedido que levava token DE USUÁRIO é o servidor dizendo que
// o token não vale. Aí a sessão é renovada uma vez (`refreshSession`
// ignora o relógio e pergunta ao servidor) e o pedido sai de novo com o
// token novo. Repetir é seguro: um 401 é recusa antes de qualquer coisa
// acontecer, nada foi gravado.
//
// Fica de fora: as rotas de login (`/auth/v1/`, que usam este mesmo
// fetch e não levam token de acesso), o pedido anônimo (a chave pública
// não se renova), e o corpo que não dá para mandar duas vezes (stream).
//
// ---------- e sem laço ----------
// Vários pedidos saem juntos quando o app abre (estante, perfil, amigos,
// metas) e voltam 401 juntos: todos esperam a MESMA renovação. Um pedido
// que já foi com o token recém-renovado e voltou 401 não é o relógio, é
// outra recusa — ele volta como veio, sem renovar de novo. Passada a
// janela, um 401 volta a poder renovar: com o relógio um dia atrasado, o
// token novo também vence em uma hora no servidor, e o aparelho acha que
// ele vale por 25.

export const JANELA_MS = 60 * 1000;

/**
 * A carga de um JWT, ou `null` se não for um.
 * @param {string|null|undefined} token
 * @returns {Record<string, any>|null}
 */
export function lerCarga(token) {
  try {
    const meio = String(token || "").split(".")[1];
    if (!meio) return null;
    const b64 = meio.replace(/-/g, "+").replace(/_/g, "/");
    const texto = decodeURIComponent(
      Array.from(atob(b64.padEnd(b64.length + ((4 - (b64.length % 4)) % 4), "=")))
        .map((c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0"))
        .join("")
    );
    const carga = JSON.parse(texto);
    return carga && typeof carga === "object" ? carga : null;
  } catch {
    return null;
  }
}

/** @param {RequestInit|undefined} init */
function tokenDoPedido(init) {
  try {
    const valor = new Headers(init && init.headers).get("Authorization") || "";
    return valor.startsWith("Bearer ") ? valor.slice(7) : null;
  } catch {
    return null;
  }
}

// A chave pública antiga também é um JWT, com `role: "anon"`; a nova
// (`sb_publishable_…`) nem JWT é. Só o token de uma sessão tem `sub`.
/** @param {string|null} token */
const deUsuario = (token) => {
  const carga = lerCarga(token);
  return !!(carga && carga.sub && carga.role !== "anon");
};

/** @param {RequestInit|undefined} init */
const podeRepetir = (init) => {
  const corpo = init && init.body;
  return !(typeof ReadableStream !== "undefined" && corpo instanceof ReadableStream);
};

/** @param {RequestInfo|URL} input */
const enderecoDe = (input) => {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return null; // um Request já montado não é repetido
};

/**
 * @param {{
 *   renovar: () => Promise<string|null>,
 *   base?: typeof fetch,
 *   agora?: () => number,
 * }} opcoes  `renovar` pede uma sessão nova ao servidor e devolve o token
 *   de acesso dela (ou `null`, se não deu)
 * @returns {typeof fetch}
 */
export function criarFetchQueRenova({
  renovar,
  base = (...a) => globalThis.fetch(...a),
  agora = () => Date.now(),
}) {
  /** @type {Promise<string|null>|null} */
  let emVoo = null;
  // A última troca: QUAL token foi recusado e o que entrou no lugar dele.
  // Guardar só o novo deixava qualquer pedido recusado na janela ser
  // repetido com ele — inclusive o de OUTRA conta, se alguém saísse e
  // entrasse com outra no mesmo aparelho (apontado na revisão do PR
  // #318). O novo só serve a quem levava o recusado.
  /** @type {{ recusado: string, novo: string, em: number }|null} */
  let ultima = null;

  /** @param {string} recusado */
  const renovarUmaVez = (recusado) => {
    if (!emVoo) {
      emVoo = Promise.resolve()
        .then(renovar)
        .catch(() => null)
        .then((novo) => {
          if (novo) ultima = { recusado, novo, em: agora() };
          return novo;
        })
        .finally(() => {
          emVoo = null;
        });
    }
    return emVoo;
  };

  return async function fetchQueRenova(input, init) {
    const res = await base(input, init);
    if (res.status !== 401) return res;

    const endereco = enderecoDe(input);
    if (!endereco || endereco.includes("/auth/v1/")) return res;
    const token = tokenDoPedido(init);
    if (!token || !deUsuario(token) || !podeRepetir(init)) return res;

    const recente = ultima && agora() - ultima.em < JANELA_MS ? ultima : null;
    // Já foi com o token de uma renovação de agora há pouco, e mesmo
    // assim voltou 401: não é validade, e renovar de novo seria laço.
    if (recente && token === recente.novo) return res;
    // Saiu com o MESMO token que outro pedido já trocou: usa a troca.
    // Qualquer outro token pede a renovação da sessão de agora.
    const novo = recente && token === recente.recusado ? recente.novo : await renovarUmaVez(token);
    if (!novo || novo === token) return res;
    // ---------- e nunca com o token de outra pessoa ----------
    // A renovação é da sessão ATUAL do aparelho. Um pedido que saiu antes
    // de uma troca de conta volta 401 com o token da conta anterior, e a
    // sessão renovada já é de outra: repeti-lo com ela faria a ação de
    // uma conta com a identidade da outra. Dono diferente, fica o 401.
    if (lerCarga(novo)?.sub !== lerCarga(token)?.sub) return res;

    const headers = new Headers(init && init.headers);
    headers.set("Authorization", `Bearer ${novo}`);
    return base(input, { ...init, headers });
  };
}

// ---------- o aviso do relógio ----------
// Um token recém-emitido tem `iat` igual à hora do SERVIDOR. Comparado
// com a hora do aparelho no instante em que chega, a diferença é o erro
// do relógio. Cinco minutos de folga cobrem a viagem e o relógio que
// anda um pouco torto — o que o supabase-js já tolera sozinho.
export const FOLGA_DO_RELOGIO_S = 5 * 60;

/**
 * Segundos que o relógio do aparelho está À FRENTE (positivo) ou ATRÁS
 * (negativo) do servidor, medidos por um token recém-emitido. `0` quando
 * a diferença cabe na folga ou o token não diz.
 *
 * @param {string|null|undefined} tokenNovo
 * @param {number} [agora]
 */
export function erroDoRelogio(tokenNovo, agora = Date.now()) {
  const carga = lerCarga(tokenNovo);
  if (!carga || typeof carga.iat !== "number") return 0;
  const dif = Math.round(agora / 1000 - carga.iat);
  return Math.abs(dif) > FOLGA_DO_RELOGIO_S ? dif : 0;
}

/** @param {number} segundos ver `erroDoRelogio` */
export function avisoDoRelogio(segundos) {
  const abs = Math.abs(segundos);
  const quanto =
    abs >= 5400 ? `${Math.round(abs / 3600)} h` : `${Math.max(1, Math.round(abs / 60))} min`;
  const lado = segundos < 0 ? "atrasado" : "adiantado";
  return `O relógio deste aparelho está ${quanto} ${lado}. Acerte a data e a hora (no automático) — com ele assim, a sessão vence fora de hora.`;
}
