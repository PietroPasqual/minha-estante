import { useEffect } from "react";
import { useStore } from "../store/useStore";

// ---------- "por que o app não tem a coisa nova?" ----------
// O service worker baixa a versão nova em segundo plano e a guarda. A
// aba que já estava aberta continua rodando a versão velha — e nada na
// tela diz isso. A pessoa continua no app de ontem sem saber, e o único
// jeito de descobrir é fechar tudo e abrir de novo.
//
// O `lib/adiado.js` cuida do caso GRAVE (o pedaço que sumiu e o modal
// que não abre). Este aqui cuida do caso silencioso, que é o mais comum:
// nada quebra, só está velho.
//
// ---------- os dois sinais, e por que os dois ----------
// `updatefound` + `statechange` pega a versão nova ao terminar de
// INSTALAR. É o sinal cedo, e o que serve para quem deixa a aba aberta
// por horas.
//
// `controllerchange` pega o momento em que o worker novo ASSUME. Com o
// `skipWaiting()` que o `sw.js` chama, esse é o instante em que a aba
// passa a ser servida por um worker que não é o dela — e é o sinal que
// chega mesmo quando o `updatefound` foi perdido, porque a instalação
// aconteceu antes de este hook montar.
//
// Um só não bastaria, e os dois juntos podem disparar para a mesma
// atualização: quem trata a repetição é o `avisarAtualizacao`, que sai
// na primeira vez.

// A instalação do PRIMEIRO service worker também dispara `updatefound`,
// e ali não há versão nova nenhuma: é a versão que a pessoa acabou de
// abrir. `controller` só existe quando já havia um worker no comando,
// então ele é o que separa "atualizou" de "instalou agora".
const ehAtualizacao = (sw) => Boolean(sw.controller);

export function useAtualizacao(sw = globalThis.navigator?.serviceWorker) {
  const avisar = useStore((s) => s.avisarAtualizacao);

  useEffect(() => {
    if (!sw) return undefined;

    const limpezas = [];
    let tinhaControlador = ehAtualizacao(sw);

    // clients.claim() também assume a página na primeira instalação.
    // Compare com o estado anterior ao evento para não anunciar uma
    // atualização a quem acabou de abrir o app pela primeira vez.
    const aoTrocarControlador = () => {
      const eraControlada = tinhaControlador;
      tinhaControlador = ehAtualizacao(sw);
      if (eraControlada && tinhaControlador) avisar();
    };
    sw.addEventListener("controllerchange", aoTrocarControlador);
    limpezas.push(() => sw.removeEventListener("controllerchange", aoTrocarControlador));

    // `getRegistration()` devolve promessa, e o componente pode
    // desmontar antes dela: sem a guarda, os ouvintes seriam presos a um
    // registro que ninguém mais solta.
    let vivo = true;
    sw.getRegistration?.().then((registro) => {
      if (!vivo || !registro) return;

      const aoInstalar = () => {
        const novo = registro.installing;
        if (!novo) return;
        const atualizacao = ehAtualizacao(sw);
        const aoMudarEstado = () => {
          if (novo.state === "installed" && atualizacao) avisar();
        };
        novo.addEventListener("statechange", aoMudarEstado);
        limpezas.push(() => novo.removeEventListener("statechange", aoMudarEstado));
      };

      registro.addEventListener("updatefound", aoInstalar);
      limpezas.push(() => registro.removeEventListener("updatefound", aoInstalar));

      // O que já estava esperando quando esta aba montou: sem isto, quem
      // recarrega a página com a atualização já baixada não vê aviso
      // nenhum e continua achando que está na versão de hoje.
      if (registro.waiting && ehAtualizacao(sw)) avisar();
    });

    return () => {
      vivo = false;
      for (const limpar of limpezas) limpar();
    };
  }, [sw, avisar]);
}
