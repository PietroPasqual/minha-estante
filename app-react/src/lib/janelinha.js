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

// ---------- o formato do quadro, e por que ele mudou ----------
// A primeira versão era 16:9 (480×270), o formato de vídeo. Numa foto do
// telefone do dono a janelinha do Android saiu bem menos deitada que
// isso: o desenho ficava numa faixa fina no meio, encostado à esquerda,
// com vão morto embaixo — "continua meio feio, tá meio achatado".
//
// 3:2 é o meio-termo que sobrevive aos dois casos: se o navegador
// respeitar a proporção do vídeo, a janela nasce nesta forma; se ele
// impuser a dele, a faixa preta que sobra é menor. E o desenho passou a
// ser CENTRADO (ver `desenharQuadro`), que é o que faz a composição
// continuar de pé em qualquer uma das duas.
export const LARGURA = 480;
export const ALTURA = 320;

// Cores literais, e não os tokens do tema: quem desenha aqui é o canvas,
// que não conhece CSS. São as do tema escuro, que é o do vídeo em
// qualquer tema do app — uma janelinha clara no meio de um app escuro
// piscaria na cara de quem lê à noite.
const TINTA = "#181410";
const PAPEL = "#F1EADC";
const VERMELHO = "#E23B2E";
const AZUL = "#6C93E8";
const ROXO = "#A77BEA";
const APAGADO = "rgba(241, 234, 220, 0.62)";
const RISCO = "rgba(241, 234, 220, 0.14)";

// ---------- a janelinha é um CARTÃO do Estanty ----------
// A primeira versão era texto branco num retângulo preto: informava e
// não parecia coisa deste app ("tá meio feio fora do aplicativo", o dono
// depois de vê-la na tela inicial do telefone).
//
// O que ela ganha aqui é o mesmo vocabulário dos cards da estante: a
// faixa vermelha no topo, a marca (a pilha de três livros do
// `public/icone.svg`), o selo de estado preenchido, o número em fonte de
// máquina e a textura de pontinhos do papel. Nada disso é enfeite novo —
// é a mesma linguagem, desenhada à mão porque canvas não tem CSS.
const MARGEM = 30;
const FAIXA = 7;

// A pilha de três livros, nas proporções do ícone (barra cheia, barra
// curta em 78,125%, barra cheia). Se elas mudarem lá, mudam aqui — é a
// mesma marca, e o `marca-e-icone.test.js` guarda a relação no app.
function desenharMarca(ctx, x, y, largura) {
  const altura = largura * 0.19;
  const vao = largura * 0.11;
  const barra = (i, cor, comprimento) => {
    ctx.fillStyle = cor;
    ctx.beginPath();
    ctx.roundRect(x, y + i * (altura + vao), comprimento, altura, altura / 3);
    ctx.fill();
  };
  barra(0, PAPEL, largura);
  barra(1, VERMELHO, largura * 0.78125);
  barra(2, PAPEL, largura);
}

// O selo de estado: retângulo preenchido com texto na cor do papel, do
// mesmo jeito que o `.sessao-estado` e os selos dos cards.
function desenharSelo(ctx, texto, x, y, cor) {
  ctx.font = "800 15px system-ui, sans-serif";
  const largura = ctx.measureText(texto).width + 22;
  ctx.fillStyle = cor;
  ctx.beginPath();
  ctx.roundRect(x, y, largura, 26, 13);
  ctx.fill();
  ctx.fillStyle = TINTA;
  ctx.textBaseline = "middle";
  ctx.fillText(texto, x + 11, y + 14);
  ctx.textBaseline = "top";
  return largura;
}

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
// 66 até 30 — abaixo disso o número deixaria de ser "o que se olha de
// relance", e aí a reticência é menos pior.
export function corpoQueCabe(ctx, texto, limite, maior = 66, menor = 30) {
  for (let corpo = maior; corpo > menor; corpo -= 4) {
    ctx.font = `800 ${corpo}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    if (ctx.measureText(texto).width <= limite) return corpo;
  }
  return menor;
}

const ROTULO = { lendo: "Lendo", pausado: "Pausado", intervalo: "Pausa" };

/**
 * Desenha um quadro. Exportada para o teste conseguir olhar o que foi
 * desenhado sem abrir janela nenhuma.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{nome:string, unidade:string|null, capitulo:string|null, total:string|null,
 *          estado:string, tempo:string|null, termina:string|null,
 *          progresso:number|null, relogio?:string|null, meta?:string|null}} estado
 */
export function desenharQuadro(ctx, estado) {
  const util = LARGURA - MARGEM * 2;
  const meio = LARGURA / 2;
  ctx.clearRect(0, 0, LARGURA, ALTURA);
  ctx.textBaseline = "top";
  ctx.textAlign = "left";

  // o papel escuro do app
  ctx.fillStyle = TINTA;
  ctx.fillRect(0, 0, LARGURA, ALTURA);

  // ---------- a textura de pontinhos ----------
  // É a mesma do fundo do app (`radial-gradient` de pontos no
  // index.css), desenhada ponto a ponto porque canvas não tem gradiente
  // repetido. Medido em 0,4ms por quadro, contra um quadro por segundo.
  ctx.fillStyle = RISCO;
  for (let y = 12; y < ALTURA; y += 16) {
    for (let x = 12; x < LARGURA; x += 16) ctx.fillRect(x, y, 1.5, 1.5);
  }

  // a faixa vermelha do topo, como a que fecha o cabeçalho do app
  ctx.fillStyle = VERMELHO;
  ctx.fillRect(0, 0, LARGURA, FAIXA);

  // ---------- a fileira de cima: a marca e o estado ----------
  // Ela fica nas bordas, como o cabeçalho do app: a marca à esquerda (é
  // ela que diz DE QUEM é esta janelinha quando ela aparece sozinha no
  // meio da tela inicial) e o selo do estado à direita.
  desenharMarca(ctx, MARGEM, 30, 26);
  ctx.fillStyle = PAPEL;
  ctx.font = "800 17px system-ui, sans-serif";
  ctx.fillText("ESTANTY", MARGEM + 38, 32);

  // As três cores são as mesmas do `.sessao-estado` na folha da sessão:
  // vermelho lendo, roxo pausado, azul no intervalo. Elas moram em dois
  // lugares porque o canvas não enxerga CSS — e é por isso que a tabela
  // é explícita: a versão anterior tinha um ternário que deixava
  // "pausado" cair no creme, e a janelinha dizia uma cor enquanto o app
  // dizia outra para o mesmo estado.
  const CORES = { lendo: VERMELHO, pausado: ROXO, intervalo: AZUL };
  ctx.font = "800 15px system-ui, sans-serif";
  const rotulo = (ROTULO[estado.estado] || "Sessão").toUpperCase();
  desenharSelo(
    ctx,
    rotulo,
    LARGURA - MARGEM - (ctx.measureText(rotulo).width + 22),
    26,
    CORES[estado.estado] || PAPEL
  );

  // ---------- o miolo, centrado ----------
  // Tudo que interessa fica num bloco no centro do quadro, e não
  // encostado no canto de cima. O motivo é o formato: a janela do
  // sistema nem sempre tem a proporção do vídeo, e um bloco preso ao
  // topo-esquerda vira "conteúdo espremido num canto" assim que sobra
  // faixa. Centrado, ele parece de propósito nas duas formas.
  ctx.textAlign = "center";

  // O número grande: com obra é o capítulo, sem obra é o tempo — nos
  // dois casos é o que se olha de relance, e por isso ele ENCOLHE até
  // caber em vez de ser cortado (num número, o fim é metade da
  // informação). Em fonte de máquina, como todo número do app — e ela é
  // também a única que não faz o relógio pular de largura a cada
  // segundo.
  // Sem cronômetro, o número de uma sessão sem obra é o relógio da
  // própria sessão (quanto tempo já foi), que só anda enquanto se lê.
  const grande = estado.capitulo
    ? `${estado.unidade} ${estado.capitulo}${estado.total ? ` / ${estado.total}` : ""}`
    : estado.tempo || estado.relogio || "sem cronômetro";
  ctx.fillStyle = PAPEL;
  ctx.font = `800 ${corpoQueCabe(ctx, grande, util)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(grande, meio, 116);

  // o nome da obra (ou o da sessão), logo abaixo do número
  ctx.fillStyle = APAGADO;
  ctx.font = "700 19px system-ui, sans-serif";
  ctx.fillText(cortar(ctx, estado.nome, util), meio, 192);

  // a linha do tempo: a contagem e o horário em que ela acaba. O horário
  // existe porque aba escondida tem os temporizadores freados — uma
  // contagem congelada mente, um horário não.
  //
  // Sem cronômetro, a linha não fica muda: mostra o relógio da sessão
  // ("18:42 de sessão"), que antes não existia em lugar nenhum. E a meta
  // rápida, quando há uma, vem no fim ("meta 2/5").
  //
  // Com obra, o tempo é esta linha; sem obra ele já está lá em cima, e
  // aqui fica só o horário do fim — ou, quando o número grande é o
  // relógio da sessão, o rótulo que diz que ele é isso.
  let tempo = null;
  if (estado.capitulo) tempo = estado.tempo || (estado.relogio && `${estado.relogio} de sessão`);
  else if (!estado.tempo && estado.relogio) tempo = "de sessão";
  const partes = [
    tempo,
    estado.termina ? `termina ${estado.termina}` : null,
    estado.meta || null,
  ].filter(Boolean);
  const linha = partes.join("   ·   ") || (estado.capitulo ? "sem cronômetro" : "");
  if (linha) {
    ctx.fillStyle = estado.estado === "intervalo" ? AZUL : PAPEL;
    ctx.font = "700 17px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(cortar(ctx, linha, util), meio, 224);
  }

  // o gesto que a janelinha sempre tem, dito com todas as letras, preso
  // ao rodapé (o "+1" da Media Session é melhoria, e não aparece em todo
  // navegador — por isso ele não é anunciado aqui)
  ctx.fillStyle = APAGADO;
  ctx.font = "600 14px system-ui, sans-serif";
  ctx.fillText("toque para voltar ao Estanty", meio, ALTURA - 44);
  ctx.textAlign = "left";

  // a barra do capítulo, quando o total é conhecido
  ctx.fillStyle = RISCO;
  ctx.fillRect(0, ALTURA - 7, LARGURA, 7);
  if (estado.progresso != null) {
    ctx.fillStyle = VERMELHO;
    ctx.fillRect(0, ALTURA - 7, LARGURA * Math.min(1, Math.max(0, estado.progresso)), 7);
  }
}

let atual = null;

// ---------- o "+1" que a janelinha consegue ter ----------
// Vídeo não tem HTML dentro, mas o navegador desenha na janelinha os
// botões da Media Session que a página registrar. O "próxima faixa" é o
// único que tem cara de "mais um", e é ele que vira +1 capítulo.
//
// É melhoria e não promessa: navegador que não desenha o botão (ou que
// recusa a ação) continua com a janelinha de sempre, e nada na tela
// anuncia um botão que pode não existir.
function registrarMaisUm(maisUm, redesenhar) {
  const sessaoDeMidia = typeof navigator !== "undefined" ? navigator.mediaSession : null;
  if (typeof maisUm !== "function" || !sessaoDeMidia?.setActionHandler) return () => {};
  try {
    sessaoDeMidia.setActionHandler("nexttrack", () => {
      maisUm();
      redesenhar();
    });
  } catch {
    return () => {};
  }
  return () => {
    try {
      sessaoDeMidia.setActionHandler("nexttrack", null);
    } catch {
      // quem não aceitou registrar também não precisa desregistrar
    }
  };
}

/**
 * Abre a janelinha. PRECISA ser chamada dentro de um gesto (o clique do
 * botão): o navegador recusa PiP pedido fora de um.
 * @param {() => object} lerEstado devolve o que desenhar, a cada quadro
 * @param {{maisUm?: () => void}} [opcoes] `maisUm` marca +1 pelo botão
 *        de "próxima" que o navegador desenha na janelinha, se desenhar
 * @returns {Promise<boolean>} abriu?
 */
export async function abrirJanelinha(lerEstado, opcoes = {}) {
  if (!janelinhaDisponivel()) return false;
  fecharJanelinha();

  const canvas = document.createElement("canvas");
  canvas.width = LARGURA;
  canvas.height = ALTURA;
  const ctx = canvas.getContext("2d");
  desenharQuadro(ctx, lerEstado());
  // Sem sessão (ela acabou com a janelinha aberta), o quadro anterior
  // fica: desenhar "nada" seria pior que congelar o último.
  const redesenhar = () => {
    try {
      const estado = lerEstado();
      if (estado) desenharQuadro(ctx, estado);
    } catch {
      // Um erro ao desenhar não pode derrubar a janelinha nem a página:
      // o quadro anterior continua no ar, que é melhor que fechar tudo.
    }
  };
  const tirarMaisUm = registrarMaisUm(opcoes.maisUm, redesenhar);

  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  // Fora da tela, mas NÃO `display: none`: um vídeo não desenhado pode
  // ser descartado pelo navegador, e o PiP morre junto.
  video.style.cssText = "position:fixed;left:-9999px;width:1px;height:1px;opacity:0";
  video.srcObject = canvas.captureStream(1);
  document.body.appendChild(video);

  const timer = setInterval(redesenhar, 1000);

  const desmontar = () => {
    clearInterval(timer);
    tirarMaisUm();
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
