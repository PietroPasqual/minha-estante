// ---------- O que o navegador precisa saber para o app abrir ----------
// Sessão de mentira no `localStorage`, o Chromium desta máquina, e o
// endereço do projeto de demonstração. Três coisas que o
// `capturar.mjs` já sabia fazer e que o `e2e-fila.mjs` precisa
// exatamente iguais.
//
// ---------- por que virou módulo, em vez de ser copiado ----------
// Porque a forma da sessão é um CONTRATO com o supabase-js: a chave
// `sb-<projeto>-auth-token`, o `expires_at` no futuro, o `user.id`. Se
// duas cópias divergirem, a que ninguém rodou naquele dia começa a
// mandar todo mundo para a tela de login — e o sintoma é uma foto
// errada ou um teste que falha por um motivo que não é o dele.
//
// É o mesmo argumento do `pode_ver_estante` no SQL: regra copiada em
// dois lugares é regra que vai divergir, e o lado que ninguém olha fica
// errado sem nada quebrar.

import { existsSync } from "node:fs";

export const PROJETO = "estanty-demo";
export const HOST = `https://${PROJETO}.supabase.co`;
export const USER_ID = "u1";

// As leituras reais avançam pelo id; o servidor de demonstração também
// precisa encerrar a última página, em vez de repetir as mesmas obras.
export function paginaDeObras(obras, url) {
  const params = new URL(url).searchParams;
  const filtro = params.get("id");
  const cursor = filtro?.startsWith("gt.") ? filtro.slice(3) : null;
  const limite = Number(params.get("limit") || obras.length);
  return obras
    .filter((obra) => !cursor || obra.id > cursor)
    .sort((a, b) => a.id.localeCompare(b.id))
    .slice(0, limite);
}

// O Chromium desta máquina, quando ele está no lugar que o
// `PLAYWRIGHT_BROWSERS_PATH` daqui usa; em qualquer outra, o Playwright
// acha o dele sozinho. Sem isto, uma versão do playwright diferente da
// que instalou o navegador procura uma pasta que não existe.
const CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
export const CHROME_LOCAL = existsSync(CHROME)
  ? { executablePath: CHROME }
  : {};

// Playwright não é dependência do projeto (ver `varredura.mjs`, que
// explica).
//
// ---------- por que o CAMINHO vem por variável, e não NODE_PATH ----------
// A primeira versão do fluxo do E2E exportava `NODE_PATH` apontando para
// o `node_modules` do `app-react`, como o `varredura.yml` parecia fazer.
// Ficou vermelho na primeira execução, com "Playwright não encontrado":
// **`NODE_PATH` não vale para `import()` de ESM**, só para o `require` do
// CommonJS. O `varredura.mjs` nunca dependeu dele — ele recebe o caminho
// do arquivo em `PLAYWRIGHT_MODULE`, e é por isso que funciona.
//
// A ordem é a dele, pelo mesmo motivo: o `import` normal primeiro (quem
// tem o pacote instalado), depois o caminho apontado à mão (o CI, que
// instala com `--no-save`), e por último a instalação global da máquina.
export async function abrirChromium() {
  const caminhos = [
    "playwright",
    process.env.PLAYWRIGHT_MODULE,
    "/opt/node22/lib/node_modules/playwright/index.mjs",
  ].filter(Boolean);

  for (const caminho of caminhos) {
    try {
      const { chromium } = await import(caminho);
      return chromium.launch(CHROME_LOCAL);
    } catch {
      /* tenta o próximo */
    }
  }
  console.error(
    "Playwright não encontrado. Instale-o (`npm i --no-save playwright`) ou aponte " +
      "PLAYWRIGHT_MODULE para o `index.mjs` dele.",
  );
  process.exit(1);
}

const AGORA = Math.floor(Date.now() / 1000);

export const SESSAO = {
  access_token: "token-de-mentira",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: AGORA + 3600,
  refresh_token: "refresh-de-mentira",
  user: {
    id: USER_ID,
    aud: "authenticated",
    role: "authenticated",
    email: "leitor@exemplo.test",
    created_at: "2024-03-02T10:00:00.000Z",
    last_sign_in_at: "2026-09-01T10:00:00.000Z",
    app_metadata: { provider: "email" },
    user_metadata: { display_name: "Pietro" },
  },
};

// ---------- por que a sessão é semeada, e não digitada ----------
// O app só mostra a estante depois do login. Automatizar o formulário o
// quebraria toda vez que o formulário mudasse — e o que se quer testar
// não é o login. O supabase-js lê a sessão do `localStorage` e não vai à
// rede enquanto o token não expira.
//
// As outras chaves não são enfeite: sem `estante:ja-entrou`, a
// `PortaDeEntrada` manda todo mundo para a Apresentação, e o harness
// fotografa (ou testa) a tela errada. Foi um defeito real — o
// `capturar.mjs` escrevia `estanty:` em vez de `estante:` e nunca casou.
export function scriptDeSessao({ tema = "light", view = "lista" } = {}) {
  return [
    ({ sessao, projeto, tema, view }) => {
      localStorage.setItem(`sb-${projeto}-auth-token`, JSON.stringify(sessao));
      localStorage.setItem("estante:tema", tema);
      localStorage.setItem("estante:guia-v1", "1");
      localStorage.setItem("estante:ja-entrou", "1");
      localStorage.setItem("estante:view", view);
      document.documentElement?.setAttribute("data-theme", tema);
    },
    { sessao: SESSAO, projeto: PROJETO, tema, view },
  ];
}
