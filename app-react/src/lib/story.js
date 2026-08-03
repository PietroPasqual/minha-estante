// ---------- Cartão de story do Wrapped ----------
// Gera a imagem 9:16 que se posta no Instagram, no status do WhatsApp ou
// no Discord.
//
// Desenhado à mão no canvas, e não convertendo o HTML da tela. O motivo
// não é gosto: as bibliotecas de "HTML para imagem" rasterizam via SVG
// foreignObject, e qualquer imagem de outro domínio SUJA o canvas — a
// exportação falha inteira. As capas do app vêm do MangaDex e do AniList,
// então esse caminho quebraria justamente nas obras que a pessoa quer
// mostrar. O Wrapped é só texto e emoji, o que torna o canvas viável.
//
// As funções puras ficam aqui em cima, testadas. O desenho em si só dá
// para conferir olhando — está no fim do arquivo.

// Quebra o texto em linhas que cabem na largura. Recebe a função de
// medir em vez de chamar o canvas direto: assim dá para testar sem
// navegador, e o desenho passa a medida real.
export function quebrarLinhas(texto, medir, largura) {
  const palavras = String(texto || "").split(/\s+/).filter(Boolean);
  if (!palavras.length) return [];

  const linhas = [];
  let atual = palavras[0];

  for (let i = 1; i < palavras.length; i++) {
    const tentativa = `${atual} ${palavras[i]}`;
    if (medir(tentativa) <= largura) atual = tentativa;
    else { linhas.push(atual); atual = palavras[i]; }
  }
  linhas.push(atual);
  return linhas;
}

// Escolhe o que cabe no cartão. O Wrapped tem até nove telas; num story
// só cabem poucas, e as que valem são as que têm NÚMERO — "132 capítulos"
// diz mais num print do que "seu formato favorito".
export function destaques(slides, max = 4) {
  const comNumero = (slides || []).filter((s) => s && s.num !== "" && s.num != null);
  const resto = (slides || []).filter((s) => s && (s.num === "" || s.num == null));
  return [...comNumero, ...resto].slice(0, max);
}

// O que vai grande, e o que vai pequeno logo abaixo.
//
// A separação existe porque as telas do Wrapped têm dois formatos: umas
// trazem NÚMERO ("47 obras na sua estante") e outras trazem um NOME
// ("Sua obra mais acompanhada: The Knight Only Lives Today"). Tratar as
// duas igual fazia o título inteiro sair no tamanho de número — e ainda
// repetido na linha de baixo.
export function linhaGrande(slide) {
  if (!slide) return "";
  const num = String(slide.num ?? "").trim();
  return num || String(slide.destaque ?? "").trim();
}

export function legenda(slide) {
  if (!slide) return "";
  const num = String(slide.num ?? "").trim();
  // com número, a legenda pode citar o destaque; sem número, ele JÁ está
  // lá em cima e repetir seria bobagem
  if (!num) return String(slide.titulo ?? "").replace(/:\s*$/, "");
  if (slide.txt) return slide.txt;
  return [slide.titulo, slide.destaque].filter(Boolean).join(" ").replace(/:\s*/g, ": ");
}

// Maior tamanho de fonte em que o texto cabe na largura. `medirCom` diz
// a largura do texto num tamanho dado — quem chama passa a medida real
// do canvas, e o teste passa uma de mentira.
//
// Sem isto, um título longo saía cortado pelas duas bordas da imagem:
// canvas não quebra nem encolhe texto sozinho.
export function tamanhoQueCabe(texto, medirCom, { max, min, largura }) {
  if (!texto) return max;
  for (let t = max; t > min; t -= 4) {
    if (medirCom(t) <= largura) return t;
  }
  return min;
}

// ---------- Daqui para baixo é desenho, conferido a olho ----------

const LARGURA = 1080;
const ALTURA = 1920;

// As fontes do app vêm do Google Fonts pelo CSS. O canvas não espera
// carregar sozinho: sem isto o primeiro story sai com a fonte do sistema,
// e o segundo sai certo — um bug que só aparece na primeira vez.
async function esperarFontes() {
  try {
    if (!document.fonts) return;
    // o peso tem que bater com o que o desenho usa: pedir "700 Anton"
    // e desenhar com "400 Anton" carrega uma variante e usa outra, e a
    // Anton só existe no peso 400
    await document.fonts.load('400 120px Anton');
    await document.fonts.load('800 40px Archivo');
    await document.fonts.ready;
  } catch (e) { /* sem as fontes o desenho usa a de reserva */ }
}

export async function gerarStory({ slides, nome }) {
  await esperarFontes();

  const c = document.createElement("canvas");
  c.width = LARGURA;
  c.height = ALTURA;
  const ctx = c.getContext("2d");
  const medir = (t) => ctx.measureText(t).width;

  // fundo papel
  ctx.fillStyle = "#FBF7EF";
  ctx.fillRect(0, 0, LARGURA, ALTURA);

  // faixa escura do topo, como o cabeçalho do app
  ctx.fillStyle = "#181410";
  ctx.fillRect(0, 0, LARGURA, 380);
  ctx.fillStyle = "#E23B2E";
  ctx.fillRect(0, 380, LARGURA, 12);

  ctx.textAlign = "center";
  ctx.fillStyle = "#FBF7EF";
  ctx.font = '400 96px Anton, Impact, sans-serif';
  ctx.fillText("MINHA ESTANTE", LARGURA / 2, 190);
  ctx.font = '400 64px Anton, Impact, sans-serif';
  ctx.fillStyle = "#E23B2E";
  ctx.fillText("WRAPPED", LARGURA / 2, 280);

  if (nome) {
    ctx.font = '800 34px Archivo, sans-serif';
    ctx.fillStyle = "rgba(251,247,239,0.75)";
    ctx.fillText(nome, LARGURA / 2, 340);
  }

  // destaques
  const itens = destaques(slides, 4);
  let y = 560;
  const passo = 320;

  itens.forEach((s) => {
    ctx.textAlign = "center";

    ctx.font = "96px sans-serif";
    ctx.fillText(s.emoji || "📚", LARGURA / 2, y);

    const grande = linhaGrande(s);
    if (grande) {
      const tam = tamanhoQueCabe(grande, (t) => {
        ctx.font = `400 ${t}px Anton, Impact, sans-serif`;
        return medir(grande);
      }, { max: 116, min: 40, largura: LARGURA - 120 });
      ctx.font = `400 ${tam}px Anton, Impact, sans-serif`;
      ctx.fillStyle = "#181410";
      ctx.fillText(grande, LARGURA / 2, y + 118);
    }

    ctx.font = '800 38px Archivo, sans-serif';
    ctx.fillStyle = "rgba(24,20,16,0.72)";
    const linhas = quebrarLinhas(legenda(s), medir, LARGURA - 160).slice(0, 2);
    linhas.forEach((linha, i) => ctx.fillText(linha, LARGURA / 2, y + 175 + i * 46));

    y += passo;
  });

  // rodapé
  ctx.fillStyle = "#181410";
  ctx.fillRect(0, ALTURA - 150, LARGURA, 150);
  ctx.font = '800 34px Archivo, sans-serif';
  ctx.fillStyle = "rgba(251,247,239,0.85)";
  ctx.fillText("minhaestantepessoal.netlify.app", LARGURA / 2, ALTURA - 60);

  return new Promise((resolve) => c.toBlob(resolve, "image/png"));
}
