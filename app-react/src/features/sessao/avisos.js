// ---------- avisar que o tempo acabou, sem incomodar ----------
// Som e notificação são os dois jeitos de alcançar quem NÃO está olhando
// a tela — que é o caso mais provável quando um cronômetro vence. Os
// dois são condicionados, e por motivos diferentes:
//
// O som toca só se a pessoa ligou a preferência. Um app que apita sem
// ter perguntado é um app que se desinstala.
//
// A notificação só sai com permissão JÁ concedida. Pedir a permissão no
// instante em que o tempo acaba é pedir no pior momento possível, e o
// navegador guarda a recusa para sempre.
//
// Nada aqui é obrigatório para o aviso funcionar: o painel e o modo foco
// já mostram "Tempo concluído" na tela. Isto é o alcance a mais.

export function avisarConclusao(tipo, comSom) {
  const titulo = tipo === "pausa" ? "Pausa concluída" : "Tempo de leitura concluído";
  if (typeof Notification !== "undefined" && Notification.permission === "granted") {
    try {
      new Notification(titulo, { body: "Abra o Estanty para continuar sua sessão." });
    } catch {
      // A permissão pode ser revogada entre a conferência e a criação.
    }
  }
  if (!comSom) return;
  try {
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return;
    const contexto = new AudioCtx();
    const oscilador = contexto.createOscillator();
    const ganho = contexto.createGain();
    oscilador.frequency.value = 660;
    ganho.gain.setValueAtTime(0.05, contexto.currentTime);
    ganho.gain.exponentialRampToValueAtTime(0.001, contexto.currentTime + 0.35);
    oscilador.connect(ganho).connect(contexto.destination);
    oscilador.start();
    oscilador.stop(contexto.currentTime + 0.35);
  } catch {
    // Som é melhoria opcional: sessão e aviso visual continuam funcionando.
  }
}
