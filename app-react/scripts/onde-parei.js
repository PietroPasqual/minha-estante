// ---------- "Onde parei no mangá?" ----------
// A página pública `/onde-parei/`: em que capítulo do mangá continuar
// depois do fim de cada temporada de anime. É uma das buscas mais comuns
// de quem acompanha mangá, e a resposta é um número — a página responde
// sem login, e cada resposta tem o botão que marca esse capítulo na
// estante (o mesmo `?atualizar=` da extensão do navegador).
//
// ---------- por que HTML estático, e não uma tela do app ----------
// O buscador precisa LER a resposta. O app é uma SPA: sem JavaScript, o
// rastreador veria o `index.html` vazio. Este script escreve o HTML
// pronto em `public/onde-parei/index.html`, que a Cloudflare serve antes
// do curinga da SPA (ver `public/_redirects`).
//
// Para mudar a página, mude OS DADOS aqui embaixo e rode:
//
//   node scripts/onde-parei.js
//
// O teste (`onde-parei.test.js`) falha se o HTML versionado não for o
// que este script gera: os dois não se separam sem ninguém ver.
//
// ---------- a regra dos dados ----------
// Só entra o que foi conferido. `ultimo` é o último capítulo que o anime
// adaptou; `continuar` é onde o mangá segue. Um número errado aqui manda
// alguém ler spoiler ou pular capítulo — por isso a lista é curta, e
// cresce com conferência, e não com palpite.
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const CONFERIDO_EM = "dezembro de 2026";

export const OBRAS = [
  {
    nome: "Jujutsu Kaisen",
    pontos: [{ anime: "Temporada 2 (Incidente de Shibuya)", ultimo: 136, continuar: 137 }],
  },
  {
    nome: "Demon Slayer",
    outrosNomes: ["Kimetsu no Yaiba"],
    pontos: [{ anime: "Temporada 4 (Treinamento dos Hashira)", ultimo: 136, continuar: 137 }],
    nota: "O Castelo Infinito, nos cinemas, começa no cap. 137.",
  },
  {
    nome: "Chainsaw Man",
    pontos: [
      { anime: "Temporada 1", ultimo: 38, continuar: 39 },
      { anime: "Filme: o Arco da Reze", ultimo: 52, continuar: 53 },
    ],
  },
  {
    nome: "Frieren",
    outrosNomes: ["Sousou no Frieren"],
    pontos: [{ anime: "Temporada 1", ultimo: 60, continuar: 61 }],
  },
  {
    nome: "Vinland Saga",
    pontos: [{ anime: "Temporada 2", ultimo: 100, continuar: 101 }],
  },
  {
    nome: "Hunter x Hunter",
    pontos: [{ anime: "Anime de 2011 (148 episódios)", ultimo: 339, continuar: 340 }],
  },
  {
    nome: "The Promised Neverland",
    outrosNomes: ["Yakusoku no Neverland"],
    pontos: [{ anime: "Temporada 1", ultimo: 37, continuar: 38 }],
    nota: "A temporada 2 do anime toma outro caminho: para a história completa, siga pelo mangá.",
  },
];

const SITE = "https://estanty.com.br";

const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export const slug = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

// O link que marca o capítulo na estante: o mesmo atalho da extensão
// (`app-react/src/lib/atalhoCapitulo.js`). Quem viu o anime até ali LEU
// até ali — o capítulo marcado é o último adaptado, e o próximo a ler é
// o `continuar`.
export const linkDoAtalho = (nome, cap) =>
  `/?${new URLSearchParams({ atualizar: nome, cap: String(cap) }).toString()}`;

function cartao(obra) {
  const id = slug(obra.nome);
  const outros = obra.outrosNomes?.length
    ? `<p class="outros">Também: ${obra.outrosNomes.map(esc).join(", ")}</p>`
    : "";
  const linhas = obra.pontos
    .map(
      (p) => `
        <li>
          <p class="anime">Viu <strong>${esc(p.anime)}</strong>?</p>
          <p class="resposta">Continue no <strong>capítulo ${p.continuar}</strong> do mangá.</p>
          <p class="detalhe">O anime vai até o cap. ${p.ultimo}.</p>
          <a class="botao" href="${esc(linkDoAtalho(obra.nome, p.ultimo))}">Marcar cap. ${p.ultimo} na minha estante</a>
        </li>`
    )
    .join("");
  const nota = obra.nota ? `<p class="nota">${esc(obra.nota)}</p>` : "";
  return `
    <article id="${id}">
      <h2><a href="#${id}">${esc(obra.nome)}</a></h2>
      ${outros}
      <ul>${linhas}
      </ul>
      ${nota}
    </article>`;
}

// As perguntas, do jeito que o buscador as entende (FAQPage). Não roda:
// é dado, e a CSP não precisa abrir nada para ele.
function perguntas(obras) {
  const itens = obras.flatMap((o) =>
    o.pontos.map((p) => ({
      "@type": "Question",
      name: `Em que capítulo do mangá de ${o.nome} continuar depois de ${p.anime}?`,
      acceptedAnswer: {
        "@type": "Answer",
        text: `${p.anime} adapta até o capítulo ${p.ultimo}. Continue no capítulo ${p.continuar} do mangá.`,
      },
    }))
  );
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: itens,
  }).replace(/</g, "\\u003c");
}

export function paginaOndeParei(obras = OBRAS) {
  const ordenadas = [...obras].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const indice = ordenadas
    .map((o) => `<a href="#${slug(o.nome)}">${esc(o.nome)}</a>`)
    .join("\n        ");
  return `<!doctype html>
<!-- Gerado por app-react/scripts/onde-parei.js. Não edite à mão: mude os
     dados no script e rode \`node scripts/onde-parei.js\`. -->
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Onde parei no mangá? Em que capítulo continuar depois do anime | Estanty</title>
  <meta name="description" content="Terminou a temporada do anime? Veja em que capítulo do mangá continuar: Jujutsu Kaisen, Demon Slayer, Chainsaw Man, Frieren, Vinland Saga e mais." />
  <link rel="canonical" href="${SITE}/onde-parei/" />
  <meta name="theme-color" content="#181410" />
  <meta property="og:title" content="Onde parei no mangá?" />
  <meta property="og:description" content="Em que capítulo do mangá continuar depois de cada temporada do anime." />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Estanty" />
  <meta property="og:url" content="${SITE}/onde-parei/" />
  <meta property="og:image" content="${SITE}/previa.png" />
  <link rel="icon" type="image/svg+xml" href="/icone.svg" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anton&family=Archivo:wght@400;600;700;800&display=swap" />
  <script type="application/ld+json">${perguntas(ordenadas)}</script>
  <style>
    :root { --paper: #FBF7EF; --surface: #fff; --ink: #181410; --muted: rgba(24, 20, 16, 0.74); --red: #DB392D; --sobre-red: #fff; }
    @media (prefers-color-scheme: dark) {
      :root { --paper: #16130F; --surface: #241F19; --ink: #F4EAD8; --muted: rgba(244, 234, 216, 0.74); --red: #FF5A47; --sobre-red: #16130F; }
    }
    * { box-sizing: border-box; }
    body { margin: 0; background: var(--paper); color: var(--ink); font: 16px/1.55 Archivo, system-ui, sans-serif; }
    main { max-width: 760px; margin: 0 auto; padding: 32px 20px 64px; }
    .marca { font: 22px/1 Anton, Impact, sans-serif; letter-spacing: .04em; text-transform: uppercase; color: var(--ink); text-decoration: none; }
    h1 { font: 44px/1.05 Anton, Impact, sans-serif; text-transform: uppercase; margin: 28px 0 12px; }
    .lede { font-size: 18px; margin: 0 0 20px; }
    nav.indice { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 28px; }
    nav.indice a { border: 2px solid var(--ink); border-radius: 999px; padding: 6px 12px; color: var(--ink); text-decoration: none; font-weight: 600; font-size: 14px; }
    article { background: var(--surface); border: 2px solid var(--ink); border-radius: 16px; padding: 18px 20px; margin: 0 0 18px; box-shadow: 4px 4px 0 var(--ink); }
    article h2 { font: 28px/1.1 Anton, Impact, sans-serif; text-transform: uppercase; margin: 0 0 4px; }
    article h2 a { color: inherit; text-decoration: none; }
    .outros { margin: 0 0 8px; color: var(--muted); font-size: 14px; }
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; }
    li { border-top: 2px solid rgba(127, 127, 127, .25); padding-top: 12px; }
    li p { margin: 0; }
    .resposta { font-size: 20px; }
    .resposta strong { color: var(--red); }
    .detalhe, .nota { color: var(--muted); font-size: 14px; }
    .nota { margin: 12px 0 0; }
    .botao { display: inline-block; margin-top: 10px; min-height: 44px; padding: 11px 16px; border-radius: 12px; background: var(--red); color: var(--sobre-red); font-weight: 700; text-decoration: none; }
    .botao:focus-visible, nav.indice a:focus-visible { outline: 3px solid var(--red); outline-offset: 3px; }
    footer { margin-top: 36px; color: var(--muted); font-size: 14px; }
    footer a { color: var(--ink); font-weight: 700; }
    @media (max-width: 420px) { h1 { font-size: 34px; } .resposta { font-size: 18px; } }
  </style>
</head>
<body>
  <main>
    <a class="marca" href="/">Estanty</a>
    <h1>Onde parei no mangá?</h1>
    <p class="lede">Acabou a temporada e não quer esperar a próxima? Aqui está o capítulo do mangá em que a história continua.</p>
    <nav class="indice" aria-label="Obras">
        ${indice}
    </nav>
    ${ordenadas.map(cartao).join("\n")}
    <footer>
      <p>Os números seguem a numeração oficial do mangá, conferidos em ${CONFERIDO_EM}. Edições especiais e capítulos extras podem mudar a contagem.</p>
      <p>O botão de cada obra abre o <a href="/">Estanty</a> e pergunta antes de marcar. Sem conta? É grátis, e importa sua lista do AniList ou do MyAnimeList.</p>
    </footer>
  </main>
</body>
</html>
`;
}

export const DESTINO = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "public",
  "onde-parei",
  "index.html"
);

// Rodado direto (`node scripts/onde-parei.js`), escreve a página.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  mkdirSync(dirname(DESTINO), { recursive: true });
  writeFileSync(DESTINO, paginaOndeParei());
  console.log("escrito:", DESTINO);
}
