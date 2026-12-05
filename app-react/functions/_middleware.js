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

export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  const share = url.searchParams.get("share");

  // O caminho de todo mundo: sem `?share=` esta Function não faz nada
  // além de deixar passar. É a esmagadora maioria dos pedidos, incluindo
  // cada arquivo de /assets/.
  const resposta = await next();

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
