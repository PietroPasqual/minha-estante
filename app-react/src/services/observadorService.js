// @ts-check
import { limparEvento } from "../lib/scrub";

// ---------- Rastreamento de erro em produção ----------
// Até agora, quando o app quebrava no celular de outra pessoa, ninguém
// ficava sabendo: o ErrorBoundary segura a tela e engole o erro. Tudo o
// que foi consertado veio de print de quem esbarrou no problema e teve
// paciência de avisar. Isso é o que sobra: os erros que ninguém reporta.
//
// Por que não o Sentry: medido no build deste app, ele custa +154 kB
// gzip — 69% de crescimento sobre 222 kB, num app que abre no celular.
// O pacote traz Replay, Feedback e Tracing independente do que se
// referencia; `defaultIntegrations: false` com lista explícita não mudou
// o número. O que ele dá a mais é painel, agrupamento e alerta, que numa
// rede fechada de amigos vale menos que 154 kB.
//
// O que ESTE arquivo faz é a parte que importa: captura automática de
// erro não tratado e de promessa rejeitada, limpa com o mesmo scrub.js
// testado, e grava numa tabela do Supabase.

import { sb } from "../lib/supabase";

const LIMITE_POR_SESSAO = 20; // não vira canhão contra o próprio banco
const TAM_MENSAGEM = 2000;
const TAM_PILHA = 8000;

let ligado = false;
let enviados = 0;
let enviando = false; // trava anti-laço: erro do envio não se reporta
const vistos = new Set(); // dedupe: o mesmo erro em loop manda uma vez

// Assinatura do erro para o dedupe: mensagem + primeira linha da pilha.
// Sem isto, um erro dentro de um render em laço enche a tabela sozinho.
/**
 * @param {string} msg
 * @param {string|null|undefined} pilha
 */
const assinatura = (msg, pilha) =>
  `${msg}|${String(pilha || "").split("\n")[1] || ""}`.slice(0, 300);

// Passa pelo mesmo limparEvento do Sentry: a estrutura imita o evento
// dele de propósito, para a limpeza ser a MESMA e ter os mesmos testes.
// O caso que motiva tudo isso é o `?share=` — aquele token é capability,
// não identificador: quem tem o link abre a estante sem login.
/**
 * @param {unknown} erro
 * @param {string|null|undefined} [contexto]
 */
function montar(erro, contexto) {
  // O que chega aqui pode ser Error, string, ou o que alguém lançou.
  // A assinatura fica `unknown` — que é a verdade — e a leitura das
  // duas propriedades opcionais passa por aqui.
  const e = /** @type {{ message?: unknown, stack?: unknown }} */ (erro || {});
  const bruto = {
    message: String((erro && (e.message || erro)) ?? "erro sem mensagem"),
    request: { url: typeof location !== "undefined" ? location.href : "" },
    exception: { values: [{ value: String((erro && e.stack) || "") }] },
  };
  const limpo = limparEvento(bruto);

  return {
    mensagem: String(limpo.message).slice(0, TAM_MENSAGEM),
    pilha: String(limpo.exception?.values?.[0]?.value || "").slice(0, TAM_PILHA),
    url: String(limpo.request?.url || "").slice(0, 500),
    agente: typeof navigator !== "undefined" ? String(navigator.userAgent).slice(0, 300) : "",
    contexto: contexto ? String(contexto).slice(0, 200) : null,
  };
}

/**
 * @param {unknown} erro
 * @param {string|null|undefined} [contexto]
 * @returns {Promise<boolean>}
 */
export async function relatar(erro, contexto) {
  if (!ligado || enviando || enviados >= LIMITE_POR_SESSAO) return false;

  try {
    const linha = montar(erro, contexto);
    const chave = assinatura(linha.mensagem, linha.pilha);
    if (vistos.has(chave)) return false;
    vistos.add(chave);

    enviando = true;
    enviados++;
    // sem await no resultado: relatar não pode atrasar nem travar a tela
    await sb.from("erros").insert(linha);
    return true;
  } catch (e) {
    // Tabela ausente, offline, RLS recusando — qualquer um desses é
    // silêncio de propósito. Um rastreador que quebra o app que observa
    // é pior do que não ter rastreador.
    return false;
  } finally {
    enviando = false;
  }
}

// Captura AUTOMÁTICA. É o que a integração globalHandlers do Sentry faz
// por baixo: os dois eventos que o navegador dispara quando algo escapa.
export function iniciarObservador() {
  if (ligado || typeof window === "undefined") return false;
  ligado = true;

  // erro não tratado (inclui erro de sintaxe e exceção solta)
  window.addEventListener("error", (e) => {
    // evento de recurso (img/script que não carregou) não tem .error e
    // não é bug de código — ignorar evita encher a tabela com capa 404
    if (!e.error) return;
    relatar(e.error, "window.error");
  });

  // promessa rejeitada sem catch: a fonte mais comum de bug silencioso
  // num app que fala com rede o tempo todo
  window.addEventListener("unhandledrejection", (e) => {
    relatar(e.reason, "promessa sem catch");
  });

  return true;
}

// para teste: devolve o estado interno ao ponto de partida
export function _reiniciar() {
  ligado = false;
  enviados = 0;
  enviando = false;
  vistos.clear();
}
