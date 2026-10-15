// Deforma a textura aprovada, sem redesenhar a aura. O canvas cobre as
// duas laterais; a área da foto nem chega a amostrar a imagem.
const VERTEX = `
attribute vec2 posicao;
varying vec2 ponto;
void main() {
  ponto = vec2((posicao.x + 1.0) * 75.0 - 25.0, (1.0 - posicao.y) * 62.0 - 16.0);
  gl_Position = vec4(posicao, 0.0, 1.0);
}`;

const FRAGMENT = `
precision mediump float;
uniform sampler2D textura;
uniform float tempo;
uniform vec3 acento;
varying vec2 ponto;

vec2 redemoinho(vec2 p, vec2 centro, vec2 raio, float giro) {
  vec2 d = (p - centro) / raio;
  float borda = max(0.0, 1.0 - dot(d, d));
  float angulo = giro * borda * borda;
  float c = cos(angulo), s = sin(angulo);
  return centro + mat2(c, -s, s, c) * d * raio;
}

vec4 amostra(vec2 p) {
  vec2 uv = vec2(16.0 + (p.x + 23.0) * 12.0, 64.0 + (p.y + 10.0) * 1140.0 / 116.0) / 1254.0;
  vec4 cor = texture2D(textura, clamp(uv, 0.0, 1.0));
  // Pré-multiplicar antes da mistura evita franjas escuras nas bordas.
  return vec4(cor.rgb * cor.a, cor.a);
}

vec4 corrente(vec2 p, float idade, float lado) {
  p.y += (idade - 0.5) * 10.0;
  // Centros em alturas distintas: as dobras enrolam, sobem e se desfazem.
  // A influência zera na borda, preservando o contorno da coluna.
  float subida = (idade - 0.5) * 5.0;
  float giro = idade * 4.2;
  p = redemoinho(p, vec2(-13.0, 12.0 - subida), vec2(9.0, 17.0), giro);
  p = redemoinho(p, vec2(-14.5, 46.0 - subida), vec2(9.5, 19.0), -giro * 0.85);
  p = redemoinho(p, vec2(-12.5, 82.0 - subida), vec2(9.0, 18.0), giro * 0.9);
  float margem = smoothstep(-24.0, -17.0, p.x) * (1.0 - smoothstep(-10.0, -3.5, p.x));
  p.x += sin(p.y * 0.12 + idade * 6.283185 + lado) * margem * 0.65;
  return amostra(p);
}

void main() {
  float lado = step(50.0, ponto.x);
  vec2 p = vec2(mix(ponto.x, 100.0 - ponto.x, lado), ponto.y);
  if (p.x > -3.5) { gl_FragColor = vec4(0.0); return; }
  float fase = fract((tempo + lado * 3.0) / 12.0);
  float outra = fract(fase + 0.5);
  // A fase que reinicia está invisível. Duas correntes se alternam sem
  // interromper a subida nem fazer o redemoinho voltar para trás.
  float peso = pow(sin(fase * 3.141593), 4.0);
  float peso2 = pow(sin(outra * 3.141593), 4.0);
  vec4 cor = (corrente(p, fase, lado) * peso + corrente(p, outra, lado) * peso2) / (peso + peso2);
  cor = mix(amostra(p), cor, 0.92);

  float cinza = dot(cor.rgb, vec3(0.2126, 0.7152, 0.0722));
  float brilho = clamp(2.0 * (cor.r - cor.g), 0.0, cor.a) * 0.65;
  vec3 rgb = vec3(cinza) * (1.0 - brilho) + acento * brilho;
  float alfa = cor.a + brilho * (1.0 - cor.a);
  float limite = smoothstep(-25.0, -22.5, p.x) * (1.0 - smoothstep(-5.0, -3.5, p.x));
  limite *= smoothstep(-16.0, -8.0, p.y) * (1.0 - smoothstep(100.0, 108.0, p.y));
  gl_FragColor = vec4(rgb, alfa) * limite * 0.85;
}`;

/** Um contexto para a aura inteira; null mantém o desenho SVG estático. */
export function criarFumacaVampiro(canvas, imagem) {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "low-power",
  });
  if (!gl) return null;

  const shaders = [];
  let programa, buffer, textura;
  const destruir = () => {
    if (textura) gl.deleteTexture(textura);
    if (buffer) gl.deleteBuffer(buffer);
    if (programa) gl.deleteProgram(programa);
    shaders.forEach((shader) => gl.deleteShader(shader));
  };
  try {
    const compilar = (tipo, fonte) => {
      const shader = gl.createShader(tipo);
      if (!shader) throw new Error("Shader indisponível");
      shaders.push(shader);
      gl.shaderSource(shader, fonte);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error("Shader inválido");
      return shader;
    };
    programa = gl.createProgram();
    if (!programa) throw new Error("Programa indisponível");
    gl.attachShader(programa, compilar(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(programa, compilar(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(programa);
    if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) throw new Error("Programa inválido");
    gl.useProgram(programa);

    buffer = gl.createBuffer();
    textura = gl.createTexture();
    if (!buffer || !textura) throw new Error("Memória gráfica indisponível");
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const posicao = gl.getAttribLocation(programa, "posicao");
    gl.enableVertexAttribArray(posicao);
    gl.vertexAttribPointer(posicao, 2, gl.FLOAT, false, 0, 0);

    gl.bindTexture(gl.TEXTURE_2D, textura);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imagem);
    gl.uniform1i(gl.getUniformLocation(programa, "textura"), 0);
    const tempo = gl.getUniformLocation(programa, "tempo");
    const acento = gl.getUniformLocation(programa, "acento");
    if (gl.getError() !== gl.NO_ERROR) throw new Error("Textura indisponível");
    return {
      desenhar(segundos, cor) {
        if (gl.isContextLost()) return false;
        gl.viewport(0, 0, canvas.width, canvas.height);
        // O módulo mantém o tempo pequeno para GPUs com mediump de 16 bits.
        gl.uniform1f(tempo, segundos % 12);
        gl.uniform3fv(acento, cor);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        return true;
      },
      destruir,
    };
  } catch {
    destruir();
    return null;
  }
}
