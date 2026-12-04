// ---------- abrir a arte das molduras: LZMA, e não gzip (Passo 16m, ADR 0067) ----------
// A arte vai dentro do app, e o orçamento cobra cada byte (orcamento.json).
// No LZMA ela ocupa uns 20% menos que no gzip; o brotli, que daria o
// mesmo, não abre em toda WebView. O custo é este decodificador, que vai
// como TEXTO dentro da página da moldura: o Hermes guarda função como
// bytecode e não sabe devolver o fonte dela, então ela não pode nascer
// como código do app.
//
// É o LZMA1 do formato `.lzma` ("alone"), que o `xz --format=lzma` grava
// (scripts/gerar-molduras.mjs): 13 bytes de cabeçalho (propriedades,
// dicionário e o tamanho, que pode vir como "desconhecido") e o fluxo,
// que pode terminar com o marcador de fim. O teste abre todo arquivo do
// pacote e confere o que sai.
export const FONTE_DO_LZMA = `function abrirLzma(e) {
  var p = e[0], lc = p % 9, q = (p / 9) | 0, lp = q % 5, pb = (q / 5) | 0;
  var tamanho = 0, conhecido = false;
  for (var i = 5; i < 13; i++) if (e[i] !== 255) conhecido = true;
  if (conhecido) tamanho = (e[5] | (e[6] << 8) | (e[7] << 16)) + e[8] * 16777216;
  var pos = 14, range = 4294967295, code = 0;
  for (i = 0; i < 4; i++) code = ((code << 8) | e[pos++]) >>> 0;
  var out = new Uint8Array(conhecido ? tamanho : 65536), n = 0;
  function poe(b) {
    if (n === out.length) { var maior = new Uint8Array(out.length * 2); maior.set(out); out = maior; }
    out[n++] = b;
  }
  function norm() {
    if (range < 16777216) { range = (range << 8) >>> 0; code = ((code << 8) | e[pos++]) >>> 0; }
  }
  function bit(a, k) {
    var v = a[k], limite = (range >>> 11) * v, b;
    if (code < limite) { range = limite; a[k] = v + ((2048 - v) >> 5); b = 0; }
    else { range = range - limite; code = code - limite; a[k] = v - (v >> 5); b = 1; }
    norm();
    return b;
  }
  function direto(k) {
    var r = 0;
    while (k--) {
      range = range >>> 1;
      var t = code >= range ? 1 : 0;
      if (t) code = code - range;
      r = r * 2 + t;
      norm();
    }
    return r;
  }
  function probs(k) { var a = new Uint16Array(k); a.fill(1024); return a; }
  function arvore(a, o, k) { var m = 1; for (var j = 0; j < k; j++) m = (m << 1) | bit(a, o + m); return m - (1 << k); }
  function inversa(a, o, k) {
    var m = 1, s = 0;
    for (var j = 0; j < k; j++) { var b = bit(a, o + m); m = (m << 1) | b; s |= b << j; }
    return s;
  }
  function comprimento() { return { c: probs(2), baixo: probs(128), meio: probs(128), alto: probs(256) }; }
  function lerComprimento(L, ps) {
    if (!bit(L.c, 0)) return arvore(L.baixo, ps << 3, 3);
    if (!bit(L.c, 1)) return 8 + arvore(L.meio, ps << 3, 3);
    return 16 + arvore(L.alto, 0, 8);
  }
  var literal = probs(768 << (lc + lp)), ehMatch = probs(192), ehRep = probs(12), g0 = probs(12),
    g1 = probs(12), g2 = probs(12), rep0Longo = probs(192), fenda = probs(256), dist = probs(115),
    alinha = probs(16), compMatch = comprimento(), compRep = comprimento();
  var estado = 0, r0 = 0, r1 = 0, r2 = 0, r3 = 0, mpb = (1 << pb) - 1, mlp = (1 << lp) - 1;
  while (!conhecido || n < tamanho) {
    var ps = n & mpb;
    if (!bit(ehMatch, (estado << 4) + ps)) {
      var antes = n > 0 ? out[n - 1] : 0;
      var base = 768 * (((n & mlp) << lc) + (antes >> (8 - lc))), s = 1;
      if (estado >= 7) {
        var mb = out[n - r0 - 1];
        do {
          var bm = (mb >> 7) & 1;
          mb <<= 1;
          var b = bit(literal, base + ((1 + bm) << 8) + s);
          s = (s << 1) | b;
          if (bm !== b) break;
        } while (s < 256);
      }
      while (s < 256) s = (s << 1) | bit(literal, base + s);
      poe(s - 256);
      estado = estado < 4 ? 0 : estado < 10 ? estado - 3 : estado - 6;
      continue;
    }
    var len;
    if (bit(ehRep, estado)) {
      if (n === 0) throw new Error("lzma: rep no início");
      if (!bit(g0, estado)) {
        if (!bit(rep0Longo, (estado << 4) + ps)) {
          estado = estado < 7 ? 9 : 11;
          poe(out[n - r0 - 1]);
          continue;
        }
      } else {
        var d;
        if (!bit(g1, estado)) d = r1;
        else { if (!bit(g2, estado)) d = r2; else { d = r3; r3 = r2; } r2 = r1; }
        r1 = r0; r0 = d;
      }
      len = lerComprimento(compRep, ps);
      estado = estado < 7 ? 8 : 11;
    } else {
      r3 = r2; r2 = r1; r1 = r0;
      len = lerComprimento(compMatch, ps);
      estado = estado < 7 ? 7 : 10;
      var fatia = arvore(fenda, (len < 4 ? len : 3) << 6, 6);
      if (fatia < 4) r0 = fatia;
      else {
        var nd = (fatia >> 1) - 1;
        r0 = (2 | (fatia & 1)) * Math.pow(2, nd);
        if (fatia < 14) r0 += inversa(dist, r0 - fatia, nd);
        else r0 += direto(nd - 4) * 16 + inversa(alinha, 0, 4);
      }
      if (r0 === 4294967295) break;
    }
    if (r0 >= n) throw new Error("lzma: distância fora do texto");
    for (len += 2; len > 0 && (!conhecido || n < tamanho); len--) poe(out[n - r0 - 1]);
  }
  return out.subarray(0, n);
}`;
