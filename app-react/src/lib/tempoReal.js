// ---------- O Realtime só fica ligado enquanto alguém está olhando ----------
// Cada pessoa logada é UM websocket com o Supabase (o `supabase-js`
// multiplexa todos os canais num cliente só). E é o número de websockets
// abertos AO MESMO TEMPO que o plano limita: 200 no Free, 500 no Pro com
// teto de gasto. Ver supabase/capacidade-medida.md.
//
// Até aqui o websocket ficava aberto do login ao fechamento da aba —
// inclusive com o celular bloqueado no bolso ou a aba esquecida atrás de
// outras vinte. Gente que não estava vendo nada ocupava vaga de quem
// estava.
//
// Agora: aba escondida por mais de `ESPERA_ESCONDIDA_MS` fecha os canais
// (e o `supabase-js` fecha o websocket sozinho 50 s depois que o último
// canal sai — `disconnectOnEmptyChannelsAfterMs`, o dobro do batimento).
// Medido no navegador: a vaga é liberada ~170 s depois de esconder. Quando a aba volta, os canais reabrem e cada um RECUPERA o que
// passou enquanto estava fechado — é o `recuperar` de `acompanharCanal`,
// em services/tempoRealService.js. Sem a recuperação, desligar seria perder evento.
//
// ---------- por que esperar, e não fechar na hora ----------
// Trocar para o WhatsApp e voltar em dez segundos é o uso mais comum do
// celular. Fechar e reabrir nesse vaivém custaria uma recuperação inteira
// (a estante, as não lidas, a conversa) a cada troca, para economizar
// dez segundos de conexão. A espera faz só quem SAIU de verdade liberar
// a vaga.
export const ESPERA_ESCONDIDA_MS = 2 * 60 * 1000;

let ligado = true;
let timer = null;
let instalado = false;
const ouvintes = new Set();

function definir(valor) {
  if (ligado === valor) return;
  ligado = valor;
  for (const ouvinte of [...ouvintes]) {
    try {
      ouvinte();
    } catch {
      /* um ouvinte que estoure não impede os outros */
    }
  }
}

function aoMudarVisibilidade() {
  if (document.visibilityState === "hidden") {
    if (timer == null) {
      timer = setTimeout(() => {
        timer = null;
        definir(false);
      }, ESPERA_ESCONDIDA_MS);
    }
    return;
  }
  if (timer != null) {
    clearTimeout(timer);
    timer = null;
  }
  definir(true);
}

// Instala na primeira vez que alguém pergunta, e não no import: os
// testes e qualquer ambiente sem `document` importam este arquivo sem
// efeito colateral nenhum.
function instalar() {
  if (instalado || typeof document === "undefined") return;
  instalado = true;
  document.addEventListener("visibilitychange", aoMudarVisibilidade);
  // A aba pode já nascer escondida (aberta com Ctrl+clique, por exemplo):
  // conta a espera desde já.
  if (document.visibilityState === "hidden") aoMudarVisibilidade();
}

export function tempoRealLigado() {
  instalar();
  return ligado;
}

export function ouvirTempoReal(fn) {
  instalar();
  ouvintes.add(fn);
  return () => ouvintes.delete(fn);
}

// Só para os testes: volta ao estado de quem acabou de abrir o app.
export function reiniciarTempoReal() {
  if (timer != null) clearTimeout(timer);
  timer = null;
  ligado = true;
  ouvintes.clear();
  if (instalado && typeof document !== "undefined") {
    document.removeEventListener("visibilitychange", aoMudarVisibilidade);
  }
  instalado = false;
}
