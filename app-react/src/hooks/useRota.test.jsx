import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, cleanup, act } from "@testing-library/react";
import { useRota, rotaDoEstado } from "./useRota";
import { useStore } from "../store/useStore";

// ---------- o endereço é escrito numa microtarefa ----------
// O hook junta os avisos do mesmo gesto antes de decidir (ver `agendar`),
// então medir logo depois do `act` mediria o instante ANTERIOR ao gesto.
const assentar = () => act(async () => {});

// O jsdom implementa `pushState`, `replaceState` e `popstate`, mas o
// `back()` dele volta em outro instante do laço de eventos — como no
// navegador de verdade. Por isso os testes do Voltar esperam o evento
// chegar em vez de medir logo depois da chamada.
const esperarPopstate = () =>
  new Promise((pronto) => window.addEventListener("popstate", pronto, { once: true }));

// Deixa o laço de eventos rodar até o fim, e não só as microtarefas: é
// assim que um `history.back()` esquecido no ar chega e estraga o que veio
// depois dele. São várias voltas porque a travessia do histórico do jsdom
// é uma tarefa agendada, e não cabe na primeira.
const deixarPassar = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 5));
  });

function Bancada({ ativo = true }) {
  useRota(ativo);
  return <p>ok</p>;
}

// `pushState` e não `replaceState`: o histórico do jsdom é um só para o
// arquivo inteiro, e um teste que voltou deixa entradas ADIANTE. Entrando
// pela ponta, cada teste começa sem nada à frente — que é o que faz
// `history.length` medir o que ele parece medir.
const irPara = (endereco) => history.pushState(null, "", endereco);

// A loja é global e viva entre os testes: cada um começa do mesmo lugar.
const zerarLoja = () =>
  useStore.setState({
    secao: "lib",
    abaSocial: "amigos",
    statsAberto: false,
    pastasAberto: false,
    roletaAberta: false,
    guiaAberto: false,
    novoPostAberto: false,
    formAberto: null,
    historicoObra: null,
    recomendando: null,
    legendaAberto: null,
    comentandoEm: null,
    repostarAberto: null,
    amigoAberto: null,
    amigoPerfilAberto: null,
    chatAberto: null,
    selecionadas: [],
    confirmarId: null,
    painelConfig: null,
    abaPerfil: "perfil",
  });

beforeEach(() => {
  irPara("/");
  zerarLoja();
});
afterEach(cleanup);

// ---------- ao ligar, o endereço manda na tela ----------
describe("a URL de entrada", () => {
  it("leva para a seção que ela pede", () => {
    irPara("/?secao=perfil");
    render(<Bancada />);
    expect(useStore.getState().secao).toBe("perfil");
  });

  it("leva para a aba social que ela pede", () => {
    irPara("/?secao=social&aba=trilha");
    render(<Bancada />);
    expect(useStore.getState().abaSocial).toBe("trilha");
  });

  it("abre o modal que ela pede", () => {
    irPara("/?modal=stats");
    render(<Bancada />);
    expect(useStore.getState().statsAberto).toBe(true);
  });

  // O ranking era modal e virou aba social (30/09). O endereço velho,
  // colado em algum lugar, tem de chegar no mesmo lugar de antes.
  it("o `?modal=ranking` antigo leva à aba Ranking do Social", () => {
    irPara("/?modal=ranking");
    render(<Bancada />);
    expect(useStore.getState().secao).toBe("social");
    expect(useStore.getState().abaSocial).toBe("ranking");
  });

  it("e a aba nova tem endereço próprio", () => {
    irPara("/?secao=social&aba=ranking");
    render(<Bancada />);
    expect(useStore.getState().abaSocial).toBe("ranking");
  });

  // O dado que a camada precisa não cabe no endereço: não há obra nenhuma
  // num aparelho que acabou de abrir o link.
  it("não ressuscita a camada que depende de uma obra escolhida", () => {
    irPara("/?modal=historico");
    render(<Bancada />);
    expect(useStore.getState().historicoObra).toBeNull();
  });

  // A ficha é de uma MÍDIA, e o endereço não carrega qual: `?modal=ficha`
  // colado numa aba nova abriria a ficha de nada.
  it("não ressuscita a ficha da descoberta", () => {
    irPara("/?secao=alta&modal=ficha");
    render(<Bancada />);
    expect(useStore.getState().fichaAberta).toBe(null);
    expect(useStore.getState().secao).toBe("alta");
  });

  it("seção inventada cai na estante", () => {
    irPara("/?secao=kanban");
    render(<Bancada />);
    expect(useStore.getState().secao).toBe("lib");
  });

  // O "feed" era o exemplo de seção inventada enquanto a tela estava
  // desligada. Voltou a ser uma seção de verdade (ver `SECOES` no
  // lib/rota.js), e agora é ele que prova o caminho feliz.
  it("`?secao=feed` abre o feed", () => {
    irPara("/?secao=feed");
    render(<Bancada />);
    expect(useStore.getState().secao).toBe("feed");
  });

  // ---------- o Guia da primeira visita sobrevive ----------
  // Ele nasce aberto sozinho (ver `guiaAberto` no uiSlice). Se a ligação
  // tratasse "a URL não pede modal" como "feche o que estiver aberto", a
  // apresentação de boas-vindas morreria antes de ser vista.
  it("não fecha o que já estava aberto na loja", () => {
    useStore.setState({ guiaAberto: true });
    render(<Bancada />);
    expect(useStore.getState().guiaAberto).toBe(true);
  });

  it("e acerta o endereço com ele, sem empilhar", async () => {
    useStore.setState({ guiaAberto: true });
    const antes = history.length;
    render(<Bancada />);
    await assentar();
    expect(location.search).toBe("?modal=guia");
    expect(history.length).toBe(antes);
  });
});

// ---------- loja → endereço ----------
describe("mexer na tela escreve o endereço", () => {
  it("trocar de seção empilha uma entrada", async () => {
    render(<Bancada />);
    const antes = history.length;
    act(() => useStore.getState().abrirPerfil());
    await assentar();
    expect(location.search).toBe("?secao=perfil");
    expect(history.length).toBe(antes + 1);
  });

  it("abrir um modal empilha uma entrada", async () => {
    render(<Bancada />);
    const antes = history.length;
    act(() => useStore.getState().abrirStats());
    await assentar();
    expect(location.search).toBe("?modal=stats");
    expect(history.length).toBe(antes + 1);
  });

  it("a camada que veio de uma obra escolhida também empilha", async () => {
    render(<Bancada />);
    act(() => useStore.getState().abrirHistorico({ id: "o1" }));
    await assentar();
    expect(location.search).toBe("?modal=historico");
  });

  it("a estante de um amigo empilha", async () => {
    render(<Bancada />);
    act(() => useStore.setState({ amigoAberto: { id: "a1", nome: "Fulano" } }));
    await assentar();
    expect(location.search).toBe("?modal=amigo");
  });

  it("ir para a trilha escreve seção e aba", async () => {
    render(<Bancada />);
    act(() => useStore.getState().irParaSocial("trilha"));
    await assentar();
    expect(location.search).toBe("?secao=social&aba=trilha");
  });

  // ---------- desligar no meio do caminho ----------
  // A escrita é adiada para uma microtarefa, e ela chega depois do
  // desmonte: sem a trava, sair da conta ainda deixaria o endereço de
  // quem saiu na barra do navegador.
  it("o que ficou agendado não escreve depois de desligar", async () => {
    const { unmount } = render(<Bancada />);
    act(() => useStore.getState().abrirPerfil());
    unmount();
    await assentar();
    expect(location.search).toBe("");
  });

  // ---------- o assinante recebe TUDO ----------
  // A loja avisa a cada `set`: uma tecla na busca, um toast, a
  // sincronização. Se o hook empilhasse a cada aviso, digitar cinco letras
  // deixaria o Voltar preso por cinco toques.
  it("mexer no que não é rota não empilha nada", async () => {
    render(<Bancada />);
    const antes = history.length;
    act(() => {
      useStore.getState().setBusca("berserk");
      useStore.getState().mostrarToast("oi");
      useStore.getState().alternarSelecao("o1");
    });
    await assentar();
    expect(history.length).toBe(antes);
  });

  // ---------- um gesto, uma entrada ----------
  // `abrirPerfilDoPost` fecha os comentários num `set` e troca de seção no
  // seguinte. Decidindo aviso a aviso, o primeiro leria "só fechou" e
  // voltaria no histórico, e o `popstate` desse Voltar chegaria DEPOIS do
  // perfil, desfazendo o que a pessoa acabou de pedir.
  it("dois `set` do mesmo gesto viram uma entrada só", async () => {
    render(<Bancada />);
    act(() => useStore.setState({ comentandoEm: { atividadeId: "a1" } }));
    await assentar();
    const antes = history.length;

    act(() => useStore.getState().abrirPerfilDoPost("u1", "Eu", true));
    await assentar();

    expect(history.length).toBe(antes + 1);
    expect(location.search).toBe("?secao=perfil");
    expect(useStore.getState().comentandoEm).toBeNull();

    // E continua de pé quando o laço de eventos termina: decidindo aviso a
    // aviso, o `history.back()` do primeiro `set` chegaria só agora e
    // desfaria o perfil que a pessoa acabou de pedir.
    await deixarPassar();
    expect(useStore.getState().secao).toBe("perfil");
    expect(location.search).toBe("?secao=perfil");
  });
});

// ---------- endereço → loja ----------
describe("o Voltar do aparelho", () => {
  const voltar = async () => {
    const chegou = esperarPopstate();
    history.back();
    await act(async () => {
      await chegou;
    });
  };

  it("fecha o modal em vez de sair do app", async () => {
    render(<Bancada />);
    act(() => useStore.getState().abrirStats());
    await assentar();
    expect(useStore.getState().statsAberto).toBe(true);

    await voltar();

    expect(useStore.getState().statsAberto).toBe(false);
    expect(location.search).toBe("");
  });

  // A ficha da descoberta é camada como as outras: quem a abre no
  // celular espera que o Voltar do sistema a feche, e não que ele feche o
  // APP — que é o defeito que este hook existe para consertar.
  it("fecha a ficha da descoberta", async () => {
    render(<Bancada />);
    act(() => useStore.getState().abrirFicha({ midia_id: "m1", titulo: "Berserk" }));
    await assentar();
    expect(location.search).toContain("modal=ficha");

    await voltar();

    expect(useStore.getState().fichaAberta).toBe(null);
    expect(location.search).toBe("");
  });

  it("volta do perfil para a estante", async () => {
    render(<Bancada />);
    act(() => useStore.getState().abrirPerfil());
    await assentar();

    await voltar();

    expect(useStore.getState().secao).toBe("lib");
  });

  // ---------- a aba social não é mexida fora do social ----------
  // `setAbaSocial` fecha a conversa aberta (ver `uiSlice.js`). Voltar da
  // trilha para a estante não pode disparar isso: a pessoa não pediu para
  // fechar conversa nenhuma, e ao voltar para o social ela esperava
  // encontrá-la onde deixou.
  it("voltar para a estante não fecha a conversa aberta", async () => {
    render(<Bancada />);
    act(() => useStore.getState().irParaSocial("trilha"));
    await assentar();
    act(() => useStore.setState({ chatAberto: { tipo: "amigo", id: "a1", nome: "Fulano" } }));
    await assentar();

    await voltar();

    expect(useStore.getState().secao).toBe("lib");
    expect(useStore.getState().chatAberto).not.toBeNull();
  });

  it("fecha a estante do amigo, que é a camada por cima da seção", async () => {
    render(<Bancada />);
    act(() => useStore.setState({ amigoAberto: { id: "a1", nome: "Fulano" } }));
    await assentar();

    await voltar();

    expect(useStore.getState().amigoAberto).toBeNull();
  });

  // ---------- a flag contra o laço ----------
  // Loja → URL → loja é um ciclo. Sem a marca de origem, aplicar o que
  // veio do `popstate` faria o assinante escrever a URL de novo: o
  // histórico cresceria a cada Voltar e o botão nunca sairia do lugar.
  it("não empilha uma entrada nova ao voltar", async () => {
    render(<Bancada />);
    act(() => useStore.getState().abrirPerfil());
    await assentar();
    const antes = history.length;

    await voltar();
    await assentar();

    expect(history.length).toBe(antes);
    expect(useStore.getState().secao).toBe("lib");
  });
});

// ---------- fechar desempilha, em vez de empilhar ----------
// É a outra metade do Voltar do Android: se fechar pelo X empilhasse, o
// histórico cresceria de um lado só e sair de onde se entrou com um toque
// custaria dois.
describe("fechar pelo botão da tela", () => {
  const abrirEFechar = async () => {
    render(<Bancada />);
    act(() => useStore.getState().abrirStats());
    await assentar();
    const depoisDeAbrir = history.length;

    const chegou = esperarPopstate();
    act(() => useStore.getState().fecharStats());
    await assentar();
    await act(async () => {
      await chegou;
    });
    return depoisDeAbrir;
  };

  // `history.length` conta as entradas ADIANTE também, então voltar não a
  // diminui — o que ela prova aqui é que nenhuma entrada NOVA nasceu.
  it("não cria entrada nova", async () => {
    const depoisDeAbrir = await abrirEFechar();
    expect(history.length).toBe(depoisDeAbrir);
    expect(location.search).toBe("");
    expect(useStore.getState().statsAberto).toBe(false);
  });

  // ---------- recarregar com o modal aberto ----------
  // A entrada guarda o estado que empilhamos, e ele sobrevive ao F5. Se a
  // decisão de voltar olhasse só uma marca de "isto é nosso", fechar o
  // modal depois de recarregar levaria a pessoa para o site ANTERIOR — o
  // defeito que este item existe para consertar, ao contrário.
  //
  // Aqui o correto é empilhar: uma entrada a mais nesse caso raro é
  // barato perto de jogar a pessoa para fora do app.
  it("depois de recarregar, fechar empilha em vez de sair do app", async () => {
    irPara("/?modal=stats");
    render(<Bancada />);
    const antes = history.length;

    act(() => useStore.getState().fecharStats());
    await assentar();

    expect(location.search).toBe("");
    expect(history.length).toBe(antes + 1);
  });

  // E a prova de que ele VOLTOU, em vez de só reescrever o endereço: a
  // entrada do modal continua adiante, e o Avançar reabre a tela.
  it("o Avançar reabre o modal", async () => {
    await abrirEFechar();

    const chegou = esperarPopstate();
    history.forward();
    await act(async () => {
      await chegou;
    });

    expect(location.search).toBe("?modal=stats");
    expect(useStore.getState().statsAberto).toBe(true);
  });
});

// ---------- as portas públicas ficam intocadas ----------
describe("com `?share=` na URL", () => {
  it("não mexe na loja nem no endereço", async () => {
    irPara("/?share=abc-123");
    const antes = history.length;
    render(<Bancada />);
    act(() => useStore.getState().abrirPerfil());
    await assentar();

    expect(location.search).toBe("?share=abc-123");
    expect(history.length).toBe(antes);
  });

  // O `popstate` é o efeito mais perigoso dos três para ficar ligado
  // sozinho aqui: ele mexeria na loja de uma tela que a pessoa nem está
  // vendo — na estante pública de outra pessoa, o app nem monta a
  // `HomePage`.
  it("um `popstate` não arrasta a loja", async () => {
    irPara("/?share=abc-123");
    useStore.setState({ secao: "perfil" });
    render(<Bancada />);

    await act(async () => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });

    expect(useStore.getState().secao).toBe("perfil");
  });
});

// ---------- sem sessão, a camada dorme ----------
// Na porta de entrada `secao` e `guiaAberto` já valem alguma coisa na
// loja, mas nada disso está desenhado. Escrever `?modal=guia` ali seria
// descrever uma tela que não existe.
describe("antes de entrar", () => {
  it("não escreve endereço nenhum", async () => {
    useStore.setState({ guiaAberto: true });
    render(<Bancada ativo={false} />);
    act(() => useStore.getState().abrirPerfil());
    await assentar();
    expect(location.search).toBe("");
  });
});

describe("a rota que um estado descreve", () => {
  it("a estante limpa é a rota padrão", () => {
    expect(rotaDoEstado(useStore.getState())).toEqual({
      secao: "lib",
      abaSocial: "amigos",
      modal: null,
      config: null,
    });
  });

  // Se os dois estiverem abertos, quem a pessoa está vendo é o modal — os
  // do `App.jsx` são desenhados por cima da `HomePage`, e a estante do
  // amigo mora dentro dela.
  it("com modal e estante de amigo abertos, o modal é quem está por cima", () => {
    useStore.setState({ statsAberto: true, amigoAberto: { id: "a1", nome: "Fulano" } });
    expect(rotaDoEstado(useStore.getState()).modal).toBe("stats");
  });
});

// ---------- a subtela de Configurações é um degrau no histórico ----------
// Abrir "Privacidade" empilha; o Voltar do aparelho fecha o painel e cai
// no índice — e não fora do Perfil, que é o que acontecia quando o
// painel era só estado da loja.
describe("a subtela de Configurações", () => {
  const voltar = async () => {
    const chegou = esperarPopstate();
    history.back();
    await act(async () => {
      await chegou;
    });
  };

  it("abrir um painel empilha uma entrada com o nome dele", async () => {
    render(<Bancada />);
    act(() => useStore.getState().abrirPerfil());
    await assentar();
    const antes = history.length;

    act(() => useStore.getState().setPainelConfig("privacidade"));
    await assentar();

    expect(location.search).toBe("?secao=perfil&config=privacidade");
    expect(history.length).toBe(antes + 1);
  });

  it("o Voltar fecha o painel e fica no Perfil", async () => {
    render(<Bancada />);
    act(() => useStore.getState().abrirPerfil());
    await assentar();
    act(() => useStore.getState().setPainelConfig("privacidade"));
    await assentar();

    await voltar();

    expect(useStore.getState().painelConfig).toBeNull();
    expect(useStore.getState().secao).toBe("perfil");
    expect(useStore.getState().abaPerfil).toBe("config");
    expect(location.search).toBe("?secao=perfil");
  });

  // Fechar pelo "← Configurações" da tela desempilha em vez de empilhar,
  // como o X de um modal: senão sair de onde se entrou custaria dois
  // toques no Voltar.
  it("fechar pelo botão da tela volta no histórico", async () => {
    render(<Bancada />);
    act(() => useStore.getState().abrirPerfil());
    await assentar();
    act(() => useStore.getState().setPainelConfig("conta"));
    await assentar();
    const depoisDeAbrir = history.length;

    const chegou = esperarPopstate();
    act(() => useStore.getState().setPainelConfig(null));
    await assentar();
    await act(async () => {
      await chegou;
    });

    expect(history.length).toBe(depoisDeAbrir);
    expect(location.search).toBe("?secao=perfil");
  });

  // Um link frio com o painel abre o painel — e a aba Configurações junto,
  // porque o painel só existe dentro dela.
  it("a URL de entrada abre o painel que ela pede", () => {
    irPara("/?secao=perfil&config=dados");
    render(<Bancada />);
    expect(useStore.getState().secao).toBe("perfil");
    expect(useStore.getState().abaPerfil).toBe("config");
    expect(useStore.getState().painelConfig).toBe("dados");
  });

  // O modal por cima do painel é a camada; o painel continua embaixo.
  // Fechar o modal volta UMA entrada, para o painel — não para o índice.
  it("um modal por cima do painel fecha sem levar o painel junto", async () => {
    render(<Bancada />);
    act(() => useStore.getState().abrirPerfil());
    await assentar();
    act(() => useStore.getState().setPainelConfig("dados"));
    await assentar();
    act(() => useStore.getState().abrirStats());
    await assentar();
    expect(location.search).toBe("?secao=perfil&modal=stats&config=dados");

    await voltar();

    expect(useStore.getState().statsAberto).toBe(false);
    expect(useStore.getState().painelConfig).toBe("dados");
  });

  // ---------- a aba "Perfil" não é o Voltar ----------
  // Relato do dono: com dois painéis abertos em sequência (a lista fica
  // ao lado do painel no PC, e um toque troca de painel direto), tocar em
  // "Perfil" lá em cima ia para o Perfil e VOLTAVA para Configurações, no
  // painel anterior. O `setAbaPerfil` zera o painel, e o assinante lia
  // "o painel fechou" como um passo atrás: chamava `history.back()`, e a
  // entrada anterior era a do OUTRO painel — que o `aplicar` reabria,
  // levando a aba junto.
  it("trocar para a aba Perfil com um painel aberto fica no Perfil", async () => {
    render(<Bancada />);
    act(() => useStore.getState().abrirPerfil());
    await assentar();
    act(() => useStore.getState().setAbaPerfil("config"));
    await assentar();
    act(() => useStore.getState().setPainelConfig("conta"));
    await assentar();
    act(() => useStore.getState().setPainelConfig("seguranca"));
    await assentar();

    act(() => useStore.getState().setAbaPerfil("perfil"));
    await assentar();
    await deixarPassar();

    expect(useStore.getState().abaPerfil).toBe("perfil");
    expect(useStore.getState().painelConfig).toBeNull();
    expect(location.search).toBe("?secao=perfil");
  });

  // E o Voltar do aparelho, DEPOIS disso, volta para onde a pessoa
  // estava: o painel que ela deixou aberto.
  it("depois de trocar para a aba Perfil, o Voltar devolve o painel", async () => {
    render(<Bancada />);
    act(() => useStore.getState().abrirPerfil());
    await assentar();
    act(() => useStore.getState().setPainelConfig("conta"));
    await assentar();
    act(() => useStore.getState().setPainelConfig("seguranca"));
    await assentar();
    act(() => useStore.getState().setAbaPerfil("perfil"));
    await assentar();
    await deixarPassar();

    await voltar();

    expect(useStore.getState().abaPerfil).toBe("config");
    expect(useStore.getState().painelConfig).toBe("seguranca");
  });

  // Sair do Perfil pela estante e voltar pelo histórico reabre o painel —
  // é o `setPainelConfig` depois do `setSecao` no `aplicar`.
  it("voltar de outra seção reabre o painel que estava aberto", async () => {
    render(<Bancada />);
    act(() => useStore.getState().abrirPerfil());
    await assentar();
    act(() => useStore.getState().setPainelConfig("aparencia"));
    await assentar();
    act(() => useStore.getState().setSecao("lib"));
    await assentar();
    expect(useStore.getState().painelConfig).toBeNull();

    await voltar();

    expect(useStore.getState().secao).toBe("perfil");
    expect(useStore.getState().painelConfig).toBe("aparencia");
  });
});

describe("histórico do cadastro de pastas", () => {
  it("salto do histórico reabre Pastas ao mudar de seção", async () => {
    render(<Bancada />);
    act(() => useStore.getState().abrirPastas());
    await assentar();
    act(() => useStore.getState().abrirPerfil());
    await assentar();
    act(() => useStore.getState().abrirPastas());
    await assentar();
    expect(location.search).toBe("?secao=perfil&modal=pastas");
    await act(async () => {
      const evento = esperarPopstate();
      history.go(-2);
      await evento;
    });
    expect(location.search).toBe("?modal=pastas");
    expect(useStore.getState().secao).toBe("lib");
    expect(useStore.getState().pastasAberto).toBe(true);
  });

  it("Pastas fica acima do formulário e abaixo dos outros modais globais", () => {
    expect(rotaDoEstado({ secao: "lib", formAberto: {}, pastasAberto: true }).modal).toBe("pastas");
    expect(rotaDoEstado({ secao: "lib", statsAberto: true, pastasAberto: true }).modal).toBe(
      "stats"
    );
  });

  it("reabre uma URL fria de Pastas", () => {
    irPara("/?modal=pastas");
    render(<Bancada />);
    expect(useStore.getState().pastasAberto).toBe(true);
    expect(location.search).toBe("?modal=pastas");
  });

  it("abrir, Voltar e Avançar mantêm modal e endereço juntos", async () => {
    render(<Bancada />);
    const antes = history.length;
    act(() => useStore.getState().abrirPastas());
    await assentar();
    expect(location.search).toBe("?modal=pastas");
    expect(history.length).toBe(antes + 1);
    await act(async () => {
      const evento = esperarPopstate();
      history.back();
      await evento;
    });
    expect(useStore.getState().pastasAberto).toBe(false);
    expect(location.search).toBe("");
    await act(async () => {
      const evento = esperarPopstate();
      history.forward();
      await evento;
    });
    expect(useStore.getState().pastasAberto).toBe(true);
    expect(location.search).toBe("?modal=pastas");
  });

  it("fechar pelo botão consome a entrada e pode abrir de novo", async () => {
    render(<Bancada />);
    act(() => useStore.getState().abrirPastas());
    await assentar();
    act(() => useStore.getState().fecharPastas());
    await deixarPassar();
    expect(location.search).toBe("");
    act(() => useStore.getState().abrirPastas());
    await assentar();
    expect(location.search).toBe("?modal=pastas");
  });

  it.each([
    ["setSecao", "alta"],
    ["abrirPerfil"],
    ["fecharPerfil"],
    ["irParaSocial", "amigos"],
    ["abrirChat", { id: "amigo" }],
  ])("%s fecha o cadastro ao trocar de tela", (acao, argumento) => {
    useStore.getState().abrirPastas();
    useStore.getState()[acao](argumento);
    expect(useStore.getState().pastasAberto).toBe(false);
  });
});
