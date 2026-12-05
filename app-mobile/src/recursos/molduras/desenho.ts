import { FONTE_DO_LZMA } from "@/recursos/molduras/lzma";
import { ARTES, PALETA } from "@/recursos/molduras/pacote";

// ---------- a moldura do site em volta da foto (Passo 16m, ADR 0067) ----------
// A arte é a do site, gerada de `app-react` (scripts/gerar-molduras.mjs) e
// desenhada por uma WebView: o react-native-svg não desenha os filtros
// (turbulência, deslocamento, desfoque), o `color-mix` nem a animação SMIL
// de que elas são feitas, e uma cópia à mão ficaria para trás na primeira
// moldura nova.
//
// Este arquivo é a parte sem tela: qual arte, com que cores e o HTML que a
// WebView recebe. Tudo aqui é testado sem aparelho.

export type ChaveDaArte = keyof typeof ARTES;

// A Chama e a Sombra vivas são fogo redesenhado num canvas, como no site
// (MolduraChamaViva.jsx); paradas, são o SVG delas.
export const VIVAS_EM_CANVAS: ReadonlySet<string> = new Set(["chama", "sombra"]);

const ehArte = (chave: string): chave is ChaveDaArte => Object.hasOwn(ARTES, chave);

// Um id do site que o pacote do app tem, ou `null` (sem moldura, ou uma
// mais nova que este app: o avatar fica sem ela, e nada quebra). A Soneca
// e o Inverno vêm com o presente: no app, quem olha é o próprio dono, que
// recebeu a cortesia (ver scripts/gerar-molduras.mjs).
export function chaveDaArte(id: string | null | undefined): ChaveDaArte | null {
  return id && ehArte(id) ? id : null;
}

export type CoresDoTema = {
  ink: string;
  surface: string;
  gold: string;
  purple: string;
  red: string;
};

const HEX = /^#[0-9a-f]{3,8}$/i;
const cor = (valor: string | undefined) => (valor && HEX.test(valor) ? valor : null);

// ---------- as variáveis do CSS do site ----------
// O desenho pinta com `var(--acento-moldura, var(--acento))`, `--ink`,
// `--surface`, `--gold` e `--purple`. É o `estiloDeAcento` do site: a
// cor da moldura, ou a do perfil quando ela não tem uma própria, na
// variação do tema de quem olha; sem cor nenhuma, o vermelho do app. O
// Preto e o Branco têm a cor pura e o fio que as destaca do fundo.
export function variaveisDaMoldura({
  tema,
  cores,
  corDaMoldura,
  corDestaque,
}: {
  tema: "claro" | "escuro";
  cores: CoresDoTema;
  corDaMoldura?: string | null;
  corDestaque?: string | null;
}): Record<string, string> {
  const escolhida = PALETA[corDaMoldura ?? ""] ?? PALETA[corDestaque ?? ""] ?? null;
  const vars: Record<string, string> = {};
  const por = (nome: string, valor: string | undefined) => {
    const v = cor(valor);
    if (v) vars[nome] = v;
  };
  por("--ink", cores.ink);
  por("--surface", cores.surface);
  por("--gold", cores.gold);
  por("--purple", cores.purple);
  por("--acento", escolhida ? escolhida[tema] : cores.red);
  const pura = escolhida?.moldura;
  if (pura && cor(pura.cor) && cor(pura.contorno)) {
    vars["--acento-moldura"] = pura.cor;
    vars["--moldura-halo"] =
      `drop-shadow(0 0 0.6px ${pura.contorno}) drop-shadow(0 0 1.4px ${pura.contorno}99)`;
  }
  return vars;
}

// ---------- os movimentos, pelas mãos do script (Passo 16s, ADR 0067) ----------
// No Android, o que está dentro de um `animateTransform` some: a Kuromi
// e a cama da Soneca, partes das orelhas da Orelhas. Fronha, estrelas e
// "Zzz", que não usam, aparecem; a parada (sem animação) sai inteira.
// O script lê cada `animateTransform` e `animateMotion`, tira os dois
// do SVG e escreve ele mesmo o `transform` de cada quadro, com a mesma
// conta do SMIL (valores, keyTimes, discreto, linear, spline, begin,
// additive). Opacidade, visibilidade e formas seguem no SMIL, que no
// aparelho funciona.
const MOVIMENTOS = `var segundos = function (v) {
      var m = /^(-?[0-9.]+)(ms|s)?$/.exec(String(v || "0").trim());
      return m ? parseFloat(m[1]) * (m[2] === "ms" ? 0.001 : 1) : 0;
    };
    var numeros = function (v) { return String(v).trim().split(/[\\s,]+/).map(Number); };
    var curva = function (k, x) {
      var lo = 0, hi = 1, t = x;
      for (var i = 0; i < 32; i++) {
        var cx = 3 * (1 - t) * (1 - t) * t * k[0] + 3 * (1 - t) * t * t * k[2] + t * t * t;
        if (cx < x) lo = t; else hi = t;
        t = (lo + hi) / 2;
      }
      return 3 * (1 - t) * (1 - t) * t * k[1] + 3 * (1 - t) * t * t * k[3] + t * t * t;
    };
    var lerAnimacao = function (a) {
      var modo = a.getAttribute("calcMode") || (a.tagName === "animateMotion" ? "paced" : "linear");
      var valores = a.getAttribute("values");
      var lista = a.tagName === "animateMotion"
        ? (a.getAttribute("keyPoints") || "0;1").split(";").map(function (v) { return [Number(v)]; })
        : (valores ? valores.split(";") : [a.getAttribute("from"), a.getAttribute("to")]).map(numeros);
      var n = lista.length;
      var tempos = a.getAttribute("keyTimes")
        ? a.getAttribute("keyTimes").split(";").map(Number)
        : lista.map(function (_, i) { return modo === "discrete" ? i / n : i / Math.max(1, n - 1); });
      var curvas = (a.getAttribute("keySplines") || "").split(";").filter(function (v) { return v.trim(); }).map(numeros);
      var caminho = null;
      if (a.tagName === "animateMotion") {
        caminho = document.createElementNS(a.namespaceURI, "path");
        caminho.setAttribute("d", a.getAttribute("path"));
      }
      return {
        alvo: a.parentElement,
        nome: a.tagName === "animateMotion" ? "movimento" : a.getAttribute("attributeName") || "transform",
        tipo: a.getAttribute("type") || "translate",
        soma: a.getAttribute("additive") === "sum",
        inicio: segundos(a.getAttribute("begin")),
        dur: segundos(a.getAttribute("dur")),
        modo: modo, lista: lista, tempos: tempos, curvas: curvas, caminho: caminho,
        total: caminho ? caminho.getTotalLength() : 0
      };
    };
    var valorEm = function (an, t) {
      if (t < an.inicio || !(an.dur > 0)) return null;
      var p = ((t - an.inicio) % an.dur) / an.dur;
      var L = an.lista, K = an.tempos, i = 0;
      while (i + 1 < K.length && K[i + 1] <= p) i++;
      if (an.modo === "discrete" || i + 1 >= L.length) return L[Math.min(i, L.length - 1)];
      var f = (p - K[i]) / ((K[i + 1] - K[i]) || 1);
      if (an.modo === "spline" && an.curvas[i]) f = curva(an.curvas[i], f);
      return L[i].map(function (v, j) { return v + ((L[i + 1][j] === undefined ? v : L[i + 1][j]) - v) * f; });
    };
    var prepararMovimentos = function (svg) {
      var anims = [].slice.call(svg.querySelectorAll("animateTransform, animateMotion")).map(lerAnimacao);
      [].slice.call(svg.querySelectorAll("animateTransform, animateMotion")).forEach(function (a) { a.remove(); });
      var grupos = [];
      anims.forEach(function (an) {
        var nome = an.nome === "movimento" ? "transform" : an.nome;
        var g = grupos.filter(function (x) { return x.alvo === an.alvo && x.nome === nome; })[0];
        if (!g) { g = { alvo: an.alvo, nome: nome, base: an.alvo.getAttribute(nome) || "", anims: [] }; grupos.push(g); }
        g.anims.push(an);
      });
      return function (t) {
        grupos.forEach(function (g) {
          var feito = g.base, antes = "";
          g.anims.forEach(function (an) {
            var v = valorEm(an, t);
            if (!v) return;
            if (an.nome === "movimento") {
              var pt = an.caminho.getPointAtLength(v[0] * an.total);
              antes = "translate(" + pt.x + " " + pt.y + ") ";
              return;
            }
            var parte = an.tipo + "(" + v.join(" ") + ")";
            feito = an.soma ? (feito + " " + parte).trim() : parte;
          });
          g.alvo.setAttribute(g.nome, (antes + feito).trim());
        });
      };
    };`;

// ---------- o relógio contido da viva (Passo 16r, ADR 0067) ----------
// Solto, o SMIL redesenha a 60 quadros por segundo, e cada quadro refaz os
// filtros da arte inteira. O relógio do SVG fica parado e o script o
// adianta em passos: 12 por segundo nas com feTurbulence (Orelhas,
// Tracejada), 30 nas outras. A linha do tempo é a mesma do site, só
// amostrada; o "chacoalhar" das Orelhas já é de 4 quadros por segundo. A
// cada passo, os movimentos são escritos pelo script (Passo 16s).
const RELOGIO_CONTIDO = `if (svg && svg.pauseAnimations) {
      var mover = prepararMovimentos(svg);
      var passo = svg.querySelector("feTurbulence") ? 1000 / 12 : 1000 / 30;
      var inicio = performance.now(), ultimo = -1;
      svg.pauseAnimations();
      var andar = function (agora) {
        var q = Math.floor((agora - inicio) / passo);
        if (q !== ultimo) { ultimo = q; svg.setCurrentTime((q * passo) / 1000); mover((q * passo) / 1000); }
        requestAnimationFrame(andar);
      };
      requestAnimationFrame(andar);
    }`;

const PARADA = `if (svg && svg.pauseAnimations) { var mover = prepararMovimentos(svg); svg.pauseAnimations(); svg.setCurrentTime(0); mover(0); }`;

const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

// ---------- o HTML da WebView ----------
// A arte chega em LZMA e em base64 (como o app a guarda) e é aberta lá
// dentro pelo decodificador de `lzma.ts`. Nada vem de fora: a política de
// conteúdo não deixa a página pedir nada, e ela não tem para onde ir.
//
// Parada, o relógio do SVG fica no zero: é o primeiro quadro da mesma
// animação, e não um segundo desenho (que dobraria o peso do pacote).
export function htmlDaMoldura({
  arte,
  id,
  variaveis,
  animar,
  fogo = null,
}: {
  arte: string;
  id: string;
  variaveis: Record<string, string>;
  animar: boolean;
  fogo?: string | null;
}): string {
  if (!BASE64.test(arte) || (fogo !== null && !BASE64.test(fogo))) {
    throw new Error("a arte da moldura não é base64");
  }
  const vivaEmCanvas = animar && VIVAS_EM_CANVAS.has(id) && fogo !== null;
  const css = Object.entries(variaveis)
    .map(([k, v]) => `${k}:${v}`)
    .join(";");
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<style>
:root{${css}}
html,body{margin:0;height:100%;overflow:hidden;background:transparent}
#m{position:absolute;inset:0}
#m>svg,#m>canvas{display:block;width:100%;height:100%;overflow:visible}
#m>svg:not([data-moldura="chama"]):not([data-moldura="sombra"]):not([data-moldura="orelhas"]):not([data-moldura="pontilhada"]){filter:var(--moldura-halo)}
</style></head><body><div id="m"></div><script>
(async function () {
  ${FONTE_DO_LZMA}
  var abrir = async function (b64) {
    var bytes = Uint8Array.from(atob(b64), function (c) { return c.charCodeAt(0); });
    return new TextDecoder().decode(abrirLzma(bytes));
  };
  var avisar = function (m) { if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(m); };
  try {
    var m = document.getElementById("m");
    ${
      vivaEmCanvas
        ? `var js = await abrir(${JSON.stringify(fogo)});
    var s = document.createElement("script");
    s.textContent = js;
    document.head.appendChild(s);
    var c = document.createElement("canvas");
    c.setAttribute("data-moldura", ${JSON.stringify(id)});
    m.appendChild(c);
    window.molduraViva(c, ${JSON.stringify(id)});`
        : `m.innerHTML = await abrir(${JSON.stringify(arte)});
    var svg = m.querySelector("svg");
    ${MOVIMENTOS}
    ${animar ? RELOGIO_CONTIDO : PARADA}`
    }
    avisar("pronta");
  } catch (e) {
    avisar("falhou");
  }
})();
</script></body></html>`;
}
