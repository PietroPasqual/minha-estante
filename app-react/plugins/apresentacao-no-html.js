import { build } from "esbuild";
import { EMAIL_SUPORTE, USO_ATUAL } from "../src/lib/informacoesPublicas.js";

// ---------- O que o rastreador lê quando não roda JavaScript ----------
// O `<body>` entregue tinha só `<h1>Estanty</h1>` e três retângulos de
// esqueleto. Toda a apresentação — o bordão, a tagline, o subtítulo e os
// seis destaques — só existe depois de o React montar. O Google até renderiza
// JavaScript, mas numa segunda passada, atrasada e sem garantia; o Bing e
// os rastreadores que hoje mandam gente para sites, na prática, não
// rodam. Ou seja: o melhor argumento do site era invisível para uma parte
// de quem chega.
//
// ---------- por que no <noscript>, e não solto na página ----------
// O esqueleto aparece para TODO MUNDO, inclusive para quem já tem sessão
// — pôr o texto de "crie sua conta" ali daria um lampejo dele em cada
// abertura do app. E escondê-lo com CSS seria pior: texto invisível
// escrito para robô é exatamente o padrão que buscador pune.
//
// No `<noscript>` o conteúdo é honesto nos dois sentidos: é de fato o que
// um cliente sem JavaScript recebe, e é lido por quem não executa script.
// Ninguém com JavaScript ligado vê nada disso.
//
// ---------- por que INJETAR, e não escrever no index.html ----------
// A cópia mora em lib/apresentacao.js, e os destaques são DERIVADOS do
// lib/guia.js — renomear ou apagar um verbete no Guia muda a
// apresentação sozinho. Escrever as mesmas frases à mão no HTML criaria a
// segunda fonte de verdade que aquele arquivo existe para evitar: alguém
// ajusta a promessa de "Funciona offline" e o HTML continua anunciando a
// antiga, justamente para quem nunca usou o app e não tem como notar.
//
// O esbuild já vem com o Vite, e é ele quem resolve os imports sem
// extensão que o Node sozinho recusa.
async function lerApresentacao() {
  const r = await build({
    entryPoints: ["src/lib/apresentacao.js"],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
  });
  const base64 = Buffer.from(r.outputFiles[0].text).toString("base64");
  return import(`data:text/javascript;base64,${base64}`);
}

// O texto vem de arquivo do projeto, não de usuário, mas ele entra em
// HTML — escapar é o custo de uma linha e evita que um dia um `&` ou um
// `<` numa descrição quebre a página inteira.
//
// Exportada para ter teste PRÓPRIO: nenhuma descrição de hoje tem um
// caractere perigoso, então um teste que só olha o HTML gerado passa
// verde mesmo sem escape nenhum — foi o que o teste de mutação mostrou.
export const escapar = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// ---------- o `canonical` e o JSON-LD saem do `og:url` ----------
// O domínio já está escrito em quatro arquivos (index.html, sitemap.xml,
// robots.txt e security.txt), e há um teste segurando os quatro em
// sincronia justamente porque uma mudança de domínio já passou batida
// aqui. Estas duas tags precisam do endereço absoluto também — e em vez
// de virarem o quinto e o sexto lugar para esquecer, elas o LEEM do
// `og:url` que já está no arquivo.
const dominioDe = (html) => {
  const m = html.match(/property="og:url"\s+content="([^"]+)"/);
  if (!m) throw new Error("index.html sem og:url — o canonical e o JSON-LD saem dele");
  return m[1];
};

export default function apresentacaoNoHtml() {
  return {
    name: "apresentacao-no-html",
    // `enforce: post` para escrever depois de o Vite ter mexido no HTML.
    enforce: "post",
    async transformIndexHtml(html) {
      const { BORDAO, TAGLINE, SUBTITULO, IMPORTACAO, destaquesDaApresentacao } =
        await lerApresentacao();
      const url = dominioDe(html);

      // ---------- por que um canonical, com uma ressalva ----------
      // Ele resolve um caso real: o link do site circula com sujeira
      // pendurada (?utm_source=whatsapp, ?fbclid=...) e cada variação
      // conta como endereço diferente para o buscador. O canonical diz
      // que todas são a mesma página, e o crédito não se divide.
      //
      // A ressalva: a hospedagem devolve este mesmo index.html para
      // QUALQUER caminho (é a regra `/* /index.html 200`), então toda
      // rota vai se declarar a inicial. Aqui isso é inofensivo — as
      // únicas outras rotas são `?share=` e `?lista=`, e as duas estão
      // barradas no robots.txt. Se um dia nascer uma segunda página
      // indexável, esta linha precisa deixar de ser fixa.
      //
      // O JSON-LD é o mesmo conteúdo do título e da descrição, em
      // formato de dado. Ele não sobe posição sozinho; serve para o
      // buscador (e para quem lê a página por máquina) saber que isto é
      // um aplicativo web gratuito em português, e não um artigo.
      const cabeca = `  <link rel="canonical" href="${escapar(url)}" />
  <script type="application/ld+json">
${JSON.stringify(
  {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "Estanty",
    url,
    description: TAGLINE,
    applicationCategory: "LifestyleApplication",
    operatingSystem: "Any",
    inLanguage: "pt-BR",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "BRL" },
  },
  null,
  2
)
  .split("\n")
  .map((l) => `    ${l}`)
  .join("\n")}
  </script>`;
      const itens = destaquesDaApresentacao()
        .map((d) => `      <li><strong>${escapar(d.nome)}</strong> — ${escapar(d.desc)}</li>`)
        .join("\n");

      // A mesma ordem da recepção: o bordão é o título, a tagline explica
      // e o subtítulo completa. O JSON-LD acima continua com a TAGLINE na
      // `description` — um bordão não descreve o que o app faz, e é a
      // descrição que o buscador mostra.
      const bloco = `  <noscript>
    <h2>${escapar(BORDAO)}</h2>
    <p>${escapar(TAGLINE)}</p>
    <p>${escapar(SUBTITULO)}</p>
    <p>${escapar(USO_ATUAL)}</p>
    <p><strong>${escapar(IMPORTACAO.titulo)}</strong> ${escapar(IMPORTACAO.desc)}</p>
    <ul>
${itens}
    </ul>
    <p>O Estanty precisa de JavaScript para funcionar.</p>
    <p>Contato: <a href="mailto:${escapar(EMAIL_SUPORTE)}">${escapar(EMAIL_SUPORTE)}</a></p>
  </noscript>`;

      // Logo depois da abertura do body: o `<noscript>` é a primeira coisa
      // do documento para quem não executa script.
      return html.replace("</head>", `${cabeca}\n</head>`).replace("<body>", `<body>\n${bloco}`);
    },
  };
}
