// ---------- o que a tela tira da sessão ----------
// Contas pequenas que mais de um pedaço da sessão faz — o Modo Foco, o
// painel, a janelinha e o recibo. Morar num lugar só é o que impede que
// dois deles discordem do mesmo número.

// ---------- quanto a obra andou NESTA sessão ----------
// O capítulo de agora menos o de quando a obra entrou na sessão (o
// `capituloInicial` que `pendurarObra` grava). É o número por trás da
// linha do ritmo, da meta rápida, do recibo e da meta desenhada na
// janelinha.
//
// `null` quando não há como saber: sessão sem obra, ou gravada antes de a
// sessão guardar de onde partiu. Negativo é possível (quem desceu o
// número, ou recomeçou uma releitura), e quem desenha decide o que fazer
// com ele; o recibo, por exemplo, só aparece com avanço de verdade.
//
// O app conta o mesmo número de outro jeito — soma as leituras gravadas
// desde o começo da sessão (`somaDesde`, na tela Ler) —, porque lá cada
// toque já vira uma linha no histórico do aparelho.
export function avancoDaSessao(sessao, obra) {
  const inicio = sessao?.capituloInicial;
  if (!obra || inicio === null || inicio === undefined || !Number.isFinite(Number(inicio)))
    return null;
  return (Number(obra.chapter) || 0) - Number(inicio);
}

const ativo = (timer) => timer?.estado === "em_andamento" || timer?.estado === "pausado";

// ---------- qual dos dois cronômetros está em cena ----------
// O limite de leitura (o Foco) e o cronômetro de pausa são independentes
// na máquina, mas a tela mostra UM: no intervalo, a pausa (é ela que está
// contando); fora dele, o foco, se estiver ativo. Parado, o que terminou
// POR ÚLTIMO, se terminou — é dele que a pessoa quer saber o que fazer a
// seguir. `null` quando nenhum dos dois tem nada a dizer.
export function timerEmCena(sessao) {
  const { limiteLeitura: foco, cronometroPausa: pausa } = sessao;
  if (sessao.estado === "intervalo" && ativo(pausa)) return { modo: "pausa", timer: pausa };
  if (ativo(foco)) return { modo: "foco", timer: foco };
  if (ativo(pausa)) return { modo: "pausa", timer: pausa };
  const terminouFoco = foco?.estado === "finalizado";
  const terminouPausa = pausa?.estado === "finalizado";
  if (terminouFoco && terminouPausa)
    return (Number(pausa.endsAt) || 0) > (Number(foco.endsAt) || 0)
      ? { modo: "pausa", timer: pausa, terminou: true }
      : { modo: "foco", timer: foco, terminou: true };
  if (terminouFoco) return { modo: "foco", timer: foco, terminou: true };
  if (terminouPausa) return { modo: "pausa", timer: pausa, terminou: true };
  return null;
}
