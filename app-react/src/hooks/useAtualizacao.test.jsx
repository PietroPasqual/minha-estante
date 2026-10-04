import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useAtualizacao } from "./useAtualizacao";
import { useStore } from "../store/useStore";

// ---------- o aviso que ninguém vê acontecer ----------
// O service worker baixa a versão nova em segundo plano; a aba aberta
// continua na velha, e nada diz isso. Não quebra nada — só está velho,
// e é o defeito mais fácil de não perceber que existe.
//
// O service worker de verdade não sobe no jsdom (é a mesma limitação que
// o `sw.test.js` já registra: no headless ele nem chegou a assumir o
// controle da página). Então aqui ele é um dublê, e o que se testa é a
// DECISÃO: qual sinal vira aviso, qual não vira, e quantas vezes.

// Um `navigator.serviceWorker` de mentira, com os ouvintes guardados
// para poderem ser disparados à mão.
function montarSw({ controller = {}, waiting = null } = {}) {
  const ouvintes = { sw: {}, registro: {}, instalando: {} };
  const guardar = (alvo) => ({
    addEventListener: (tipo, fn) => (ouvintes[alvo][tipo] ??= []).push(fn),
    removeEventListener: (tipo, fn) => {
      ouvintes[alvo][tipo] = (ouvintes[alvo][tipo] || []).filter((f) => f !== fn);
    },
  });

  const instalando = { state: "installing", ...guardar("instalando") };
  const registro = { installing: instalando, waiting, ...guardar("registro") };
  const sw = {
    controller,
    ...guardar("sw"),
    getRegistration: () => Promise.resolve(registro),
  };

  const disparar = (alvo, tipo) => (ouvintes[alvo][tipo] || []).forEach((fn) => fn());

  return { sw, registro, instalando, disparar, ouvintes };
}

const avisos = () => useStore.getState().atualizacaoPronta;
const toast = () => useStore.getState().toast;

beforeEach(() => {
  useStore.setState({ atualizacaoPronta: false, toast: null });
});

describe("a versão nova termina de instalar", () => {
  it("liga o sinal e deixa um aviso na tela", async () => {
    const { sw, instalando, disparar } = montarSw();
    renderHook(() => useAtualizacao(sw));
    await act(async () => {});

    expect(avisos(), "avisou antes de haver o que avisar").toBe(false);

    await act(async () => {
      disparar("registro", "updatefound");
      instalando.state = "installed";
      disparar("instalando", "statechange");
    });

    expect(avisos()).toBe(true);
    expect(toast().msg).toContain("Nova versão");
  });

  // ---------- o aviso não pode sumir sozinho ----------
  // Três segundos enquanto a pessoa digita uma resenha é um recado que
  // não foi dado. E recarregar por baixo dela perderia o texto — por
  // isso é um botão, e não uma recarga automática.
  it("o aviso fica na tela e oferece a recarga como escolha", async () => {
    const { sw, instalando, disparar } = montarSw();
    renderHook(() => useAtualizacao(sw));
    await act(async () => {});
    await act(async () => {
      disparar("registro", "updatefound");
      instalando.state = "installed";
      disparar("instalando", "statechange");
    });

    expect(toast().acao.label).toBe("Recarregar");
    expect(typeof toast().acao.onClick).toBe("function");
  });
});

describe("o que NÃO é atualização", () => {
  // A instalação do PRIMEIRO service worker dispara `updatefound` igual,
  // e ali não há versão nova nenhuma: é a que a pessoa acabou de abrir.
  // Avisar aqui seria oferecer "recarregar para atualizar" a quem acabou
  // de carregar.
  it("a primeira instalação, sem controlador, não avisa", async () => {
    const { sw, instalando, disparar } = montarSw({ controller: null });
    renderHook(() => useAtualizacao(sw));
    await act(async () => {});

    await act(async () => {
      disparar("registro", "updatefound");
      instalando.state = "installed";
      disparar("instalando", "statechange");
    });

    expect(avisos(), "avisou na primeira instalação").toBe(false);
  });

  it("a primeira aquisição de controle não avisa, mas a troca seguinte avisa", async () => {
    const { sw, disparar } = montarSw({ controller: null });
    renderHook(() => useAtualizacao(sw));
    await act(async () => {});

    await act(async () => {
      sw.controller = {};
      disparar("sw", "controllerchange");
    });
    expect(avisos(), "confundiu clients.claim() com atualização").toBe(false);
    expect(toast()).toBeNull();

    await act(async () => {
      sw.controller = {};
      disparar("sw", "controllerchange");
    });
    expect(avisos()).toBe(true);
  });

  it("a primeira instalação continua silenciosa se o controle chegar antes do estado installed", async () => {
    const { sw, instalando, disparar } = montarSw({ controller: null });
    renderHook(() => useAtualizacao(sw));
    await act(async () => {});

    await act(async () => {
      disparar("registro", "updatefound");
      sw.controller = {};
      disparar("sw", "controllerchange");
      instalando.state = "installed";
      disparar("instalando", "statechange");
    });
    expect(avisos()).toBe(false);
    expect(toast()).toBeNull();
  });

  it("instalando ainda, sem terminar, não avisa", async () => {
    const { sw, disparar } = montarSw();
    renderHook(() => useAtualizacao(sw));
    await act(async () => {});

    await act(async () => {
      disparar("registro", "updatefound");
      disparar("instalando", "statechange"); // state continua "installing"
    });

    expect(avisos()).toBe(false);
  });
});

describe("os dois sinais, e a repetição entre eles", () => {
  // `controllerchange` existe para quando o `updatefound` foi perdido —
  // a instalação aconteceu antes de o hook montar.
  it("a troca de controlador sozinha já avisa", async () => {
    const { sw, disparar } = montarSw();
    renderHook(() => useAtualizacao(sw));
    await act(async () => {});

    await act(async () => disparar("sw", "controllerchange"));
    expect(avisos()).toBe(true);
  });

  // Os dois podem chegar pela MESMA atualização, e dois toasts seguidos
  // dizendo a mesma coisa é ruído.
  it("os dois juntos avisam uma vez só", async () => {
    const { sw, instalando, disparar } = montarSw();
    renderHook(() => useAtualizacao(sw));
    await act(async () => {});

    let vezes = 0;
    const original = useStore.getState().mostrarToast;
    useStore.setState({
      mostrarToast: (...args) => {
        vezes++;
        original(...args);
      },
    });

    await act(async () => {
      disparar("registro", "updatefound");
      instalando.state = "installed";
      disparar("instalando", "statechange");
      disparar("sw", "controllerchange");
    });

    expect(vezes, "avisou duas vezes pela mesma atualização").toBe(1);
    useStore.setState({ mostrarToast: original });
  });
});

describe("o que já estava esperando quando a aba montou", () => {
  // Quem recarrega com a atualização já baixada não recebe `updatefound`
  // nenhum: ela terminou antes. Sem olhar o `waiting`, essa pessoa fica
  // sem aviso e continua achando que está na versão de hoje.
  it("um worker em espera avisa na montagem", async () => {
    const { sw } = montarSw({ waiting: {} });
    renderHook(() => useAtualizacao(sw));
    await act(async () => {});

    expect(avisos()).toBe(true);
  });
});

describe("ambiente sem service worker", () => {
  // Navegador sem suporte, ou a própria suíte: não pode explodir.
  it("não quebra e não avisa", async () => {
    renderHook(() => useAtualizacao(undefined));
    await act(async () => {});
    expect(avisos()).toBe(false);
  });
});
