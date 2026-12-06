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
//
// As poses (Passo 16v): com o 16s, a Kuromi e as orelhas seguiram
// quebradas. O que falha no Android é o `transform` de um grupo já
// desenhado mudar, com filtro em volta (o adesivo da Kuromi) ou dentro
// (o spray das orelhas); trocar só a visibilidade funciona (estrelas,
// "Zzz", a Tracejada). Então, quando tudo o que se move num grupo é
// discreto (a Soneca e a Orelhas inteiras), cada pose é uma cópia do
// grupo, feita na primeira vez que aparece, já na posição, e o script só
// mostra uma e esconde a anterior: depois de desenhado, nenhum
// `transform` muda. Os ids de dentro da cópia (os recortes da Kuromi)
// ganham um sufixo, para cada cópia apontar para os seus. O movimento
// contínuo (Vampiro, Inverno, Árvore, Cantos, Serrilha) segue escrito
// pelo script, porque teria uma cópia por passo.
//
// Desde o começo (Passo 16w): com o 16v, a Kuromi e a cama seguiram
// sumidas no APK, e as orelhas paravam em quadros velhos. No celular do
// dono (Galaxy S25 Ultra, WebView 158), o Chrome do mesmo aparelho e o
// emulador desenham certo; só a WebView do app erra. O que funciona
// nela é o que as estrelas, o "Zzz", a Tracejada e o "chacoalhar" da
// Orelhas fazem: tudo já está no desenho desde o primeiro quadro, e o
// que muda é só a visibilidade. O que o 16v ainda fazia, e eles não,
// é pôr cópias no desenho depois de aberto e esconder com `display`.
// Agora toda pose que a volta da animação mostra é copiada antes do
// primeiro quadro, e trocar de pose é só trocar `visibility`. A cópia
// sobe até o grupo com filtro mais de fora, quando tudo o que se move
// nele é discreto (o adesivo da Soneca): assim nada muda dentro de um
// filtro, como na Tracejada, que troca o grupo filtrado inteiro. A
// visibilidade que pisca dentro da pose (os olhos da Kuromi) vira parte
// dela: cada cópia já vem com o olho aberto ou fechado, e o "visível"
// explícito sai, para uma cópia escondida não deixar nada aparecer.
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
      t = Math.round(t * 1e6) / 1e6;
      if (t < an.inicio || !(an.dur > 0)) return null;
      var p = ((t - an.inicio) % an.dur) / an.dur;
      var L = an.lista, K = an.tempos, i = 0;
      while (i + 1 < K.length && K[i + 1] <= p) i++;
      if (an.modo === "discrete" || i + 1 >= L.length) return L[Math.min(i, L.length - 1)];
      var f = (p - K[i]) / ((K[i + 1] - K[i]) || 1);
      if (an.modo === "spline" && an.curvas[i]) f = curva(an.curvas[i], f);
      return L[i].map(function (v, j) { return v + ((L[i + 1][j] === undefined ? v : L[i + 1][j]) - v) * f; });
    };
    var renomear = function (c, n) {
      var nos = [c].concat([].slice.call(c.querySelectorAll("*")));
      var ids = {};
      nos.forEach(function (e) { if (e.id) { ids[e.id] = e.id + "-p" + n; e.id = ids[e.id]; } });
      nos.forEach(function (e) {
        [].slice.call(e.attributes).forEach(function (at) {
          var v = at.value.replace(/url\\(#([^)]+)\\)/g, function (x, id) { return ids[id] ? "url(#" + ids[id] + ")" : x; });
          if (v.charAt(0) === "#" && ids[v.slice(1)]) v = "#" + ids[v.slice(1)];
          if (v !== at.value) e.setAttributeNS(at.namespaceURI, at.name, v);
        });
      });
    };
    var prepararMovimentos = function (svg) {
      var elementos = [].slice.call(svg.querySelectorAll("animateTransform, animateMotion"));
      var anims = elementos.map(lerAnimacao);
      elementos.forEach(function (a) { a.remove(); });
      var grupos = [];
      anims.forEach(function (an) {
        var nome = an.nome === "movimento" ? "transform" : an.nome;
        var g = grupos.filter(function (x) { return x.alvo === an.alvo && x.nome === nome; })[0];
        if (!g) { g = { alvo: an.alvo, nome: nome, base: an.alvo.getAttribute(nome) || "", anims: [] }; grupos.push(g); }
        g.anims.push(an);
      });
      var valor = function (g, t) {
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
        return (antes + feito).trim();
      };
      var discreto = function (g) { return g.anims.every(function (an) { return an.modo === "discrete"; }); };
      var cabe = function (g) {
        return discreto(g) && grupos.every(function (h) { return !g.alvo.contains(h.alvo) || discreto(h); });
      };
      var raizes = [];
      grupos.filter(cabe).forEach(function (g) {
        var dentro = grupos.some(function (h) { return h.alvo !== g.alvo && h.alvo.contains(g.alvo) && cabe(h); });
        if (!dentro && raizes.indexOf(g.alvo) < 0) raizes.push(g.alvo);
      });
      // a pose sobe até o grupo com filtro mais de fora, se tudo o que se move nele é discreto
      var filtrado = function (e) { return e.hasAttribute("filter") && e.getAttribute("filter") !== "none"; };
      var subir = function (r) {
        var u = r;
        for (var e = r.parentElement; e && e !== svg; e = e.parentElement) {
          var dele = e;
          if (filtrado(dele) && grupos.every(function (h) { return !dele.contains(h.alvo) || discreto(h); })) u = dele;
        }
        return u;
      };
      var unidades = [];
      raizes.forEach(function (r) { var u = subir(r); if (unidades.indexOf(u) < 0) unidades.push(u); });
      unidades = unidades.filter(function (u) { return !unidades.some(function (v) { return v !== u && v.contains(u); }); });
      // a visibilidade que pisca dentro da pose vira parte dela
      var piscadas = function (u) {
        return [].slice.call(u.querySelectorAll("animate")).filter(function (a) {
          return a.getAttribute("attributeName") === "visibility" && a.getAttribute("values");
        }).map(function (a) {
          var lista = a.getAttribute("values").split(";").map(function (v) { return v.trim(); });
          var n = lista.length;
          var tempos = a.getAttribute("keyTimes")
            ? a.getAttribute("keyTimes").split(";").map(Number)
            : lista.map(function (_, i) { return i / n; });
          var an = { modo: "discrete", inicio: segundos(a.getAttribute("begin")), dur: segundos(a.getAttribute("dur")), lista: lista, tempos: tempos };
          var alvo = a.parentElement, base = alvo.getAttribute("visibility");
          a.remove();
          return { alvo: alvo, nome: "visibility", anims: [an], em: function (t) { var v = valorEm(an, t); return v === null ? base : v; } };
        });
      };
      var chaveEm = function (p, t) { return p.membros.map(function (m) { return m.em(t); }).join("|"); };
      var copias = 0;
      var copiar = function (p, chave, t) {
        var c = p.molde.cloneNode(true);
        var nos = [c].concat([].slice.call(c.querySelectorAll("*")));
        p.membros.forEach(function (m) {
          var v = m.em(t), e = nos[m.i];
          if (m.nome !== "visibility") e.setAttribute(m.nome, v);
          else if (v === "hidden") e.setAttribute("visibility", "hidden");
          else e.removeAttribute("visibility");
        });
        renomear(c, ++copias);
        var copia = { no: c, mostrar: c.getAttribute("visibility") };
        c.setAttribute("visibility", "hidden");
        p.copias[chave] = copia;
        p.marca.parentNode.insertBefore(c, p.marca);
        return copia;
      };
      // os instantes em que alguma coisa da pose muda, numa volta inteira
      var mdc = function (a, b) { return b ? mdc(b, a % b) : a; };
      var amostras = function (membros) {
        var todas = [];
        membros.forEach(function (m) { todas = todas.concat(m.anims); });
        var ms = function (s) { return Math.max(1, Math.round(s * 1000)); };
        var volta = todas.reduce(function (v, an) { return an.dur > 0 ? (v / mdc(v, ms(an.dur))) * ms(an.dur) : v; }, 1);
        if (volta > 60000) return [0];
        var fim = todas.reduce(function (x, an) { return Math.max(x, an.inicio); }, 0) + volta / 1000;
        var marcos = [0];
        todas.forEach(function (an) {
          if (an.inicio > 0) marcos.push(an.inicio);
          if (!(an.dur > 0)) return;
          for (var k = Math.floor(-an.inicio / an.dur) - 1; an.inicio + k * an.dur < fim; k++) {
            an.tempos.forEach(function (kt) {
              var x = an.inicio + (k + kt) * an.dur;
              if (x > 0 && x < fim) marcos.push(x);
            });
          }
        });
        marcos.sort(function (a, b) { return a - b; });
        if (marcos.length > 512) return [0];
        return marcos.map(function (x, i) { return (x + (i + 1 < marcos.length ? marcos[i + 1] : fim)) / 2; });
      };
      var poses = unidades.map(function (u) {
        var membros = piscadas(u);
        var nos = [u].concat([].slice.call(u.querySelectorAll("*")));
        nos.forEach(function (e) { if (e.getAttribute("visibility") === "visible") e.removeAttribute("visibility"); });
        grupos.forEach(function (g) {
          if (!u.contains(g.alvo)) return;
          g.emPose = true;
          membros.push({ alvo: g.alvo, nome: g.nome, anims: g.anims, em: function (t) { return valor(g, t); } });
        });
        membros.forEach(function (m) { m.i = nos.indexOf(m.alvo); });
        var marca = document.createComment("pose");
        u.parentNode.insertBefore(marca, u);
        u.remove();
        var p = { molde: u, marca: marca, membros: membros, copias: {}, atual: null };
        amostras(membros).forEach(function (t) {
          var chave = chaveEm(p, t);
          if (!p.copias[chave]) copiar(p, chave, t);
        });
        return p;
      });
      return function (t) {
        grupos.forEach(function (g) { if (!g.emPose) g.alvo.setAttribute(g.nome, valor(g, t)); });
        poses.forEach(function (p) {
          var chave = chaveEm(p, t);
          if (chave === p.atual) return;
          var c = p.copias[chave] || copiar(p, chave, t);
          if (c.mostrar === null) c.no.removeAttribute("visibility");
          else c.no.setAttribute("visibility", c.mostrar);
          if (p.atual !== null) p.copias[p.atual].no.setAttribute("visibility", "hidden");
          p.atual = chave;
        });
      };
    };`;

// ---------- o relógio contido da viva (Passo 16r, ADR 0067) ----------
// Solto, o SMIL redesenha a 60 quadros por segundo, e cada quadro refaz os
// filtros da arte inteira. O relógio do SVG fica parado e o script o
// adianta em passos: 12 por segundo nas com feTurbulence (Orelhas,
// Tracejada), 30 nas outras. A linha do tempo é a mesma do site, só
// amostrada; o "chacoalhar" das Orelhas já é de 4 quadros por segundo. A
// cada passo, os movimentos são escritos pelo script (Passo 16s). O
// primeiro passo é dado antes do primeiro quadro (Passo 16w): a pose do
// começo já está no desenho quando ele aparece.
const RELOGIO_CONTIDO = `if (svg && svg.pauseAnimations) {
      var mover = prepararMovimentos(svg);
      var passo = svg.querySelector("feTurbulence") ? 1000 / 12 : 1000 / 30;
      var inicio = performance.now(), ultimo = 0;
      svg.pauseAnimations();
      mover(0);
      svg.setCurrentTime(0);
      var andar = function (agora) {
        var q = Math.max(0, Math.floor((agora - inicio) / passo));
        if (q !== ultimo) { ultimo = q; mover((q * passo) / 1000); svg.setCurrentTime((q * passo) / 1000); }
        requestAnimationFrame(andar);
      };
      requestAnimationFrame(andar);
    }`;

const PARADA = `if (svg && svg.pauseAnimations) { var mover = prepararMovimentos(svg); svg.pauseAnimations(); mover(0); svg.setCurrentTime(0); }`;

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
