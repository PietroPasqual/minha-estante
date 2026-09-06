// ---------- A janelinha que fica no cantinho ----------
// Pedido do dono: "um pop-up que faça ser possível sair da tela do site
// pelo celular para ler, por exemplo, e ficar ali no cantinho".
//
// ---------- o que um site PODE fazer, e o que não pode ----------
// Nada que um site rode consegue desenhar uma janela sobre outros apps
// do jeito que um app do sistema faz — não existe permissão para isso na
// web, e é bom que não exista. O que existe é o Picture-in-Picture, o
// mesmo do vídeo: uma janelinha do NAVEGADOR que o Android mantém por
// cima de qualquer app, e que o iPhone e o PC também sabem mostrar.
//
// PiP é de VÍDEO, e a sessão de leitura não tem vídeo nenhum. Então o
// vídeo é fabricado: um `<canvas>` desenha a obra, o capítulo e o
// cronômetro, `captureStream` transforma esse desenho num fluxo, e o
// `<video>` que toca esse fluxo é o que vai para a janelinha. Medido
// aqui no Chromium antes de escrever uma linha de interface: o PiP abre,
// e o desenho aparece.
//
// ---------- o que ela NÃO tem, e por que ----------
// Botão. A janelinha é um vídeo, e vídeo não tem HTML dentro. O
// navegador desenha os controles DELE ali (fechar, voltar à aba), e é
// só. Tocar nela devolve a pessoa ao Estanty, que é o gesto que
// interessa: voltar, marcar o capítulo, sair de novo.
//
// Por isso o desenho carrega o que não pode depender de toque: o
// capítulo em número grande e o HORÁRIO em que o timer acaba, e não só a
// contagem regressiva. Se o navegador engasgar o relógio da aba escondida
// (ele pode — aba em segundo plano tem os temporizadores freados), a
// contagem para, mas "termina 16:05" continua verdade.

const LARGURA = 480;
const ALTURA = 270;

// Cores literais, e não os tokens do tema: quem desenha aqui é o canvas,
// que não conhece CSS. São as do tema escuro, que é o do vídeo em
// qualquer tema do app — uma janelinha clara no meio de um app escuro
// piscaria na cara de quem lê à noite.
const TINTA = "#181410";
const PAPEL = "#F1EADC";
const VERMELHO = "#E23B2E";
const APAGADO = "rgba(241, 234, 220, 0.62)";

export const janelinhaDisponivel = () =>
  typeof document !== "undefined" &&
  !!document.pictureInPictureEnabled &&
  typeof HTMLCanvasElement !== "undefined" &&
  typeof HTMLCanvasElement.prototype.captureStream === "function";

export const janelinhaAberta = () =>
  typeof document !== "undefined" && !!document.pictureInPictureElement;

// O texto cortado no talho, com reticências — nome de obra é longo e a
// janelinha tem 480px de desenho.
export function cortar(ctx, texto, limite) {
  const t = String(texto || "");
  if (ctx.measureText(t).width <= limite) return t;
  let corte = t;
  while (corte.length > 1 && ctx.measureText(corte + "…").width > limite) {
    corte = corte.slice(0, -1);
  }
  return corte + "…";
}

// O maior corpo em que o texto ainda cabe na largura pedida. Desce de
// 62 até 30 — abaixo disso o número deixaria de ser "o que se olha de
// relance", e aí a reticência é menos pior.
export function corpoQueCabe(ctx, texto, limite, maior = 62, menor = 30) {
  for (let corpo = maior; corpo > menor; corpo -= 4) {
    ctx.font = `800 ${corpo}px system-ui, sans-serif`;
    if (ctx.measureText(texto).width <= limite) return corpo;
  }
  return menor;
}

/**
 * Desenha um quadro. Exportada para o teste conseguir olhar o que foi
 * desenhado sem abrir janela nenhuma.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{nome:string, unidade:string|null, capitulo:string|null, total:string|null,
 *          estado:string, tempo:string|null, termina:string|null,
 *          progresso:number|null}} estado
 */
export function desenharQuadro(ctx, estado) {
  ctx.clearRect(0, 0, LARGURA, ALTURA);
  ctx.fillStyle = TINTA;
  ctx.fillRect(0, 0, LARGURA, ALTURA);

  // o nome da obra, no alto
  ctx.fillStyle = APAGADO;
  ctx.font = "600 22px system-ui, sans-serif";
  ctx.textBaseline = "top";
  ctx.fillText(cortar(ctx, estado.nome, LARGURA - 64), 32, 30);

  // O capítulo, que é o que se olha de relance — e por isso ele ENCOLHE
  // em vez de ser cortado. "cap. 374 / 700" a 62px estoura os 416px de
  // desenho e virava "cap. 374 /…", escondendo justamente o total; o
  // corte com reticências serve para o NOME da obra, onde o começo já
  // identifica, e não para um número, onde o fim é metade da informação.
  //
  // Sem obra (sessão só de cronômetro) quem ocupa o lugar grande é o
  // TEMPO: numa janelinha de 480px é ele o que se olha de relance, e
  // repeti-lo pequeno duas linhas abaixo seria dizer a mesma coisa duas
  // vezes num espaço que não sobra.
  ctx.fillStyle = PAPEL;
  const grande = estado.capitulo
    ? `${estado.unidade} ${estado.capitulo}${estado.total ? ` / ${estado.total}` : ""}`
    : estado.tempo || "sem cronômetro";
  ctx.font = `800 ${corpoQueCabe(ctx, grande, LARGURA - 64)}px system-ui, sans-serif`;
  ctx.fillText(grande, 32, 74);

  // o tempo: a contagem E o horário de terminar, pelo motivo do
  // cabeçalho — a contagem pode congelar, o horário não.
  ctx.font = "600 24px system-ui, sans-serif";
  ctx.fillStyle = estado.estado === "intervalo" ? VERMELHO : APAGADO;
  const partes = [
    // com obra, o tempo é a linha de baixo; sem obra ele já está lá em
    // cima, e aqui fica só o horário do fim
    estado.capitulo ? estado.tempo : null,
    estado.termina ? `termina ${estado.termina}` : null,
  ].filter(Boolean);
  const linha = partes.join("  ·  ") || (estado.capitulo ? "sem cronômetro" : "");
  if (linha) ctx.fillText(cortar(ctx, linha, LARGURA - 64), 32, 158);

  ctx.font = "600 18px system-ui, sans-serif";
  ctx.fillStyle = APAGADO;
  ctx.fillText("toque para voltar ao Estanty", 32, 200);

  // a barra do capítulo, quando o total é conhecido
  ctx.fillStyle = "rgba(241, 234, 220, 0.16)";
  ctx.fillRect(0, ALTURA - 8, LARGURA, 8);
  if (estado.progresso != null) {
    ctx.fillStyle = VERMELHO;
    ctx.fillRect(0, ALTURA - 8, LARGURA * Math.min(1, Math.max(0, estado.progresso)), 8);
  }
}

let atual = null;

/**
 * Abre a janelinha. PRECISA ser chamada dentro de um gesto (o clique do
 * botão): o navegador recusa PiP pedido fora de um.
 * @param {() => object} lerEstado devolve o que desenhar, a cada quadro
 * @returns {Promise<boolean>} abriu?
 */
export async function abrirJanelinha(lerEstado) {
  if (!janelinhaDisponivel()) return false;
  fecharJanelinha();

  const canvas = document.createElement("canvas");
  canvas.width = LARGURA;
  canvas.height = ALTURA;
  const ctx = canvas.getContext("2d");
  desenharQuadro(ctx, lerEstado());

  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  // Fora da tela, mas NÃO `display: none`: um vídeo não desenhado pode
  // ser descartado pelo navegador, e o PiP morre junto.
  video.style.cssText = "position:fixed;left:-9999px;width:1px;height:1px;opacity:0";
  video.srcObject = canvas.captureStream(1);
  document.body.appendChild(video);

  const timer = setInterval(() => {
    try {
      desenharQuadro(ctx, lerEstado());
    } catch {
      // Um erro ao desenhar não pode derrubar a janelinha nem a página:
      // o quadro anterior continua no ar, que é melhor que fechar tudo.
    }
  }, 1000);

  const desmontar = () => {
    clearInterval(timer);
    video.srcObject?.getTracks?.().forEach((faixa) => faixa.stop());
    video.remove();
    if (atual && atual.video === video) atual = null;
  };
  video.addEventListener("leavepictureinpicture", desmontar, { once: true });

  atual = { video, desmontar };
  try {
    await video.play();
    await video.requestPictureInPicture();
    return true;
  } catch {
    // Recusa acontece: sem gesto, aparelho que bloqueia PiP, aba sem
    // permissão. Sai limpo e quem chamou avisa a pessoa.
    desmontar();
    return false;
  }
}

export function fecharJanelinha() {
  if (typeof document !== "undefined" && document.pictureInPictureElement) {
    document.exitPictureInPicture?.().catch(() => {});
  }
  atual?.desmontar();
  atual = null;
}
