import { lerResposta } from "./previa";
import { nickDoCaminho } from "../src/lib/perfilPorEndereco.js";

// ---------- A prévia do link da estante pública ----------
// Quando alguém cola o link da própria estante no WhatsApp, no Discord ou
// no Telegram, o serviço do outro lado BUSCA a URL para montar o cartão —
// e é um servidor, não um navegador: ele não executa JavaScript. Por isso
// o cartão só pode sair daqui, antes do HTML ser entregue. Nenhuma linha
// de React chega a rodar para ele.
//
// Até aqui todo link compartilhado mostrava o mesmo cartão genérico do
// index.html, igual para todas as contas. Esse link é o único caminho
// natural de o app se espalhar — é a pessoa divulgando por conta própria,
// para quem já se interessa pelo assunto — e ele estava parecendo
// propaganda em vez de convite.
//
// ---------- o que este código NÃO pode fazer ----------
// Quebrar a página. Toda falha aqui — sem variável de ambiente, banco
// fora do ar, resposta estranha — cai no `return resposta` e a pessoa
// recebe exatamente o HTML que receberia sem esta Function. Uma prévia
// bonita não vale uma estante que não abre.

const ehHtml = (resposta) => (resposta.headers.get("content-type") || "").includes("text/html");

// As mesmas variáveis que o build já usa para o cliente. O Pages entrega
// as variáveis do projeto também para as Functions, então não há nada
// novo para configurar no painel — e a chave anônima já viaja dentro do
// bundle que qualquer visitante baixa, então usá-la aqui não expõe nada
// que não estivesse exposto.
const credenciais = (env) => ({
  url: env.VITE_SUPABASE_URL || env.SUPABASE_URL,
  chave: env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY,
});

async function buscarResumo(env, share) {
  const { url, chave } = credenciais(env);
  if (!url || !chave) return null;
  const r = await fetch(`${url}/rest/v1/rpc/resumo_publico`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: chave,
      Authorization: `Bearer ${chave}`,
    },
    body: JSON.stringify({ share }),
  });
  if (!r.ok) return null;
  return lerResposta(await r.json());
}

// Troca o `content` de uma meta que já existe. Não cria nada: se a tag
// sumir do index.html um dia, a prévia volta a ser a genérica em vez de
// aparecer duplicada.
class TrocarConteudo {
  constructor(valor) {
    this.valor = valor;
  }
  element(el) {
    el.setAttribute("content", this.valor);
  }
}

// ---------- o curinga da SPA mora aqui, e não no _redirects ----------
// No ar, a linha `/* /index.html 200` do `public/_redirects` não vale:
// todo caminho que não é arquivo — /lista/x, /pietro — recebe o `404.html`
// com status 404. Medido em 22/10/2026 (nota no README) e de novo em
// 05/12/2026, quando estanty.com.br/pietro abriu "Não encontrado" no
// celular. Duas causas documentadas da Cloudflare levam a isso, e as duas
// valem aqui: ela não aplica o `_redirects` a pedido que passa por
// Function (este middleware pega todos), e com um `404.html` no site ela
// não trata o projeto como SPA. Até o perfil pelo endereço ninguém sentia,
// porque o app só usava query string em `/`. No `vite dev` o curinga é do
// próprio Vite, então lá o defeito não aparece.
//
// A regra é a mesma do `_redirects`: arquivo que existe é servido;
// /assets/ que sumiu continua 404 de verdade (ver o comentário de lá); o
// resto é rota do app e recebe o index.html com 200. Só a página de "Não
// encontrado" é trocada — qualquer outra resposta passa como veio.
async function rotaDoApp(request, env, resposta) {
  if (resposta.status !== 404 || !ehHtml(resposta)) return resposta;
  if (request.method !== "GET" && request.method !== "HEAD") return resposta;
  const url = new URL(request.url);
  if (url.pathname.startsWith("/assets/")) return resposta;
  // Sem o acesso aos arquivos não há como trocar; fica o 404 de antes,
  // que é ruim, mas não é pior do que era.
  if (!env?.ASSETS?.fetch) return resposta;
  try {
    const app = await env.ASSETS.fetch(
      new Request(new URL("/", url), { method: request.method, headers: request.headers })
    );
    // 304: o navegador já tem o index.html guardado para este endereço.
    return app.ok || app.status === 304 ? app : resposta;
  } catch {
    return resposta;
  }
}

export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  const share = url.searchParams.get("share");

  // O caminho de todo mundo: sem `?share=` esta Function não faz nada
  // além de deixar passar. É a esmagadora maioria dos pedidos, incluindo
  // cada arquivo de /assets/.
  const resposta = await rotaDoApp(request, env, await next());

  // ---------- o perfil pelo endereço não vai para o buscador ----------
  // estanty.com.br/<nick> mostra, sem conta, o perfil de quem marcou
  // "Qualquer pessoa" (supabase/perfil-sem-login.sql). Ser achado pelo @
  // é o recurso; ser achado pelo Google, não. A MESMA régua do app
  // (`nickDoCaminho`): /ajuda, /previa e os arquivos do site não são
  // perfil, e passam intocados. Sem ida ao banco: o cabeçalho vale para
  // @nick que existe e para o que não existe, e por isso não revela qual
  // é qual.
  if (!share && ehHtml(resposta) && nickDoCaminho(url.pathname)) {
    const marcada = new Response(resposta.body, resposta);
    marcada.headers.set("X-Robots-Tag", "noindex, nofollow");
    return marcada;
  }
  if (!share || !ehHtml(resposta)) return resposta;

  let previa = null;
  try {
    previa = await buscarResumo(env, share);
  } catch {
    // rede, DNS, JSON quebrado: segue com a prévia genérica
    return resposta;
  }
  if (!previa) return resposta;

  const nova = new HTMLRewriter()
    .on('meta[property="og:title"]', new TrocarConteudo(previa.titulo))
    .on('meta[property="og:description"]', new TrocarConteudo(previa.descricao))
    .on('meta[property="og:image:alt"]', new TrocarConteudo(previa.titulo))
    .transform(resposta);

  // ---------- o `noindex` que o robots.txt não alcança ----------
  // O robots.txt já barra `?share=` — mas ele só vale para quem o lê, e
  // os robôs de prévia (WhatsApp, Discord) não são buscadores e buscam
  // assim mesmo. Este cabeçalho é a segunda tranca, para o rastreador que
  // ignora o robots.txt e ainda assim respeita cabeçalho.
  nova.headers.set("X-Robots-Tag", "noindex, nofollow");
  return nova;
}
