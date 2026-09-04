import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, within, cleanup, fireEvent } from "@testing-library/react";
import CabecalhoSecao from "../CabecalhoSecao";
import Segmentado from "../Segmentado";
import CardEditorial from "../CardEditorial";
import Vazio from "../Vazio";
import Camada from "../Camada";

// ---------- o que estes testes guardam ----------
// Estas cinco peças existem para ser usadas em quinze lugares. Uma
// promessa quebrada aqui não quebra uma tela: quebra quinze, e sempre do
// mesmo jeito silencioso — um `role` que mente para o leitor de tela,
// uma seta que não anda, um foco que não volta.
//
// Por isso a cobertura é de SEMÂNTICA e TECLADO, e não de aparência: o
// que a folha desenha os testes de CSS já olham.

afterEach(cleanup);

// O projeto não tem `@testing-library/user-event` e não vai ganhar uma
// dependência por causa de teste: `fireEvent` cobre o que estas peças
// precisam. As teclas vão para a `window` quando o ouvinte é de lá (a
// armadilha de foco) e para o elemento quando é dele (as setas do
// segmentado, que sobem pelo `onKeyDown` da fileira).
const tecla = (alvo, key, extra = {}) => fireEvent.keyDown(alvo, { key, ...extra });

const OPCOES = [
  { id: "lista", rotulo: "Lista" },
  { id: "grade", rotulo: "Grade" },
  { id: "compacto", rotulo: "Compacto" },
];

describe("CabecalhoSecao", () => {
  it("o título é um cabeçalho de verdade, no nível pedido", () => {
    render(<CabecalhoSecao titulo="Favoritos" nivel={3} />);
    expect(screen.getByRole("heading", { level: 3, name: "Favoritos" })).toBeTruthy();
  });

  it("sem `onAlternar` não nasce botão de recolher", () => {
    render(<CabecalhoSecao titulo="Favoritos" />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("o recolher diz o que faz e a qual corpo pertence", () => {
    const alternar = vi.fn();
    render(<CabecalhoSecao titulo="Favoritos" id="fav" recolhido={false} onAlternar={alternar} />);
    const botao = screen.getByRole("button", { name: "Recolher Favoritos" });
    expect(botao.getAttribute("aria-expanded")).toBe("true");
    expect(botao.getAttribute("aria-controls")).toBe("fav-corpo");
    fireEvent.click(botao);
    expect(alternar).toHaveBeenCalledOnce();
  });

  it("recolhido, o nome do botão vira o convite para abrir", () => {
    render(<CabecalhoSecao titulo="Favoritos" id="fav" recolhido onAlternar={() => {}} />);
    const botao = screen.getByRole("button", { name: "Mostrar Favoritos" });
    expect(botao.getAttribute("aria-expanded")).toBe("false");
  });

  it("o slot de controle entra na linha do título", () => {
    render(
      <CabecalhoSecao titulo="Favoritos">
        <button>Ver tudo</button>
      </CabecalhoSecao>
    );
    expect(screen.getByRole("button", { name: "Ver tudo" })).toBeTruthy();
  });
});

describe("Segmentado", () => {
  it("por padrão é um grupo de rádio, e o escolhido está marcado", () => {
    render(<Segmentado opcoes={OPCOES} valor="grade" onChange={() => {}} rotulo="Modo" />);
    const grupo = screen.getByRole("radiogroup", { name: "Modo" });
    const itens = within(grupo).getAllByRole("radio");
    expect(itens).toHaveLength(3);
    expect(itens[1].getAttribute("aria-checked")).toBe("true");
    expect(itens[0].getAttribute("aria-checked")).toBe("false");
  });

  // `tablist` promete um PAINEL por opção. Usar esse papel sem
  // `aria-controls` faz o leitor de tela anunciar painéis que não
  // existem — por isso os dois modos são explícitos e testados.
  it("como aba, ele promete o painel que controla", () => {
    render(
      <Segmentado
        opcoes={OPCOES}
        valor="lista"
        onChange={() => {}}
        rotulo="Seções"
        como="tablist"
        idPainel="lista-obras"
      />
    );
    const abas = within(screen.getByRole("tablist", { name: "Seções" })).getAllByRole("tab");
    expect(abas[0].getAttribute("aria-selected")).toBe("true");
    expect(abas[0].getAttribute("aria-controls")).toBe("lista-obras");
  });

  it("o grupo é UMA parada de Tab: só o escolhido é alcançável de fora", () => {
    render(<Segmentado opcoes={OPCOES} valor="compacto" onChange={() => {}} rotulo="Modo" />);
    const itens = screen.getAllByRole("radio");
    expect(itens.map((b) => b.getAttribute("tabindex"))).toEqual(["-1", "-1", "0"]);
  });

  it("a seta anda e escolhe, e circula na ponta", () => {
    const onChange = vi.fn();
    render(<Segmentado opcoes={OPCOES} valor="compacto" onChange={onChange} rotulo="Modo" />);
    const escolhido = screen.getByRole("radio", { name: /Compacto/ });
    escolhido.focus();
    tecla(escolhido, "ArrowRight");
    // último → primeiro: parar na borda faz a pessoa achar que travou
    expect(onChange).toHaveBeenLastCalledWith("lista");
  });

  it("Home e End vão para os extremos", () => {
    const onChange = vi.fn();
    render(<Segmentado opcoes={OPCOES} valor="grade" onChange={onChange} rotulo="Modo" />);
    const grade = screen.getByRole("radio", { name: /Grade/ });
    grade.focus();
    tecla(grade, "Home");
    expect(onChange).toHaveBeenLastCalledWith("lista");
    tecla(grade, "End");
    expect(onChange).toHaveBeenLastCalledWith("compacto");
  });

  it("o clique escolhe", () => {
    const onChange = vi.fn();
    render(<Segmentado opcoes={OPCOES} valor="lista" onChange={onChange} rotulo="Modo" />);
    fireEvent.click(screen.getByRole("radio", { name: /Grade/ }));
    expect(onChange).toHaveBeenCalledWith("grade");
  });

  // Dois grupos na mesma tela não podem dividir o `layoutId`: com o
  // mesmo id o indicador de um voa para dentro do outro.
  it("dois grupos na mesma tela não brigam pelo mesmo indicador", () => {
    const { container } = render(
      <>
        <Segmentado opcoes={OPCOES} valor="lista" onChange={() => {}} rotulo="A" />
        <Segmentado opcoes={OPCOES} valor="grade" onChange={() => {}} rotulo="B" />
      </>
    );
    const marcas = container.querySelectorAll(".seg-marca");
    expect(marcas).toHaveLength(2);
  });
});

describe("CardEditorial", () => {
  it("mostra duas linhas e uma única ação", () => {
    const onClick = vi.fn();
    render(
      <CardEditorial
        titulo="Sua estante está vazia"
        linha="Comece pelo que você está lendo agora."
        acao={{ rotulo: "Adicione a primeira obra", onClick }}
      />
    );
    expect(screen.getByRole("heading", { name: "Sua estante está vazia" })).toBeTruthy();
    const botoes = screen.getAllByRole("button");
    expect(botoes, "o cartão editorial tem UMA ação, por regra").toHaveLength(1);
    fireEvent.click(botoes[0]);
    expect(onClick).toHaveBeenCalledOnce();
  });

  // A arte é fundo: o que ela mostra já está dito no título logo acima.
  // `alt` com texto faria o leitor de tela ler a mesma coisa duas vezes.
  it("a arte de fundo é decoração, e carrega preguiçosa", () => {
    const { container } = render(<CardEditorial imagem="/capa.jpg" titulo="Em alta" />);
    const img = container.querySelector(".card-editorial-fundo");
    expect(img.getAttribute("alt")).toBe("");
    expect(img.getAttribute("loading")).toBe("lazy");
  });

  it("sem imagem não há rampa: ela só existe para dar contraste sobre arte", () => {
    const { container } = render(<CardEditorial titulo="Em alta" />);
    expect(container.querySelector(".card-editorial-rampa")).toBeNull();
    expect(container.querySelector(".card-editorial.com-fundo")).toBeNull();
  });
});

describe("Vazio", () => {
  it("o vazio é um convite com verbo, não um aviso", () => {
    const onClick = vi.fn();
    render(
      <Vazio
        titulo="Nenhuma obra em pausa"
        linha="Obras pausadas aparecem aqui."
        acao={{ rotulo: "Ver a estante inteira", onClick }}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Ver a estante inteira" }));
    expect(onClick).toHaveBeenCalledOnce();
  });
});

describe("Camada", () => {
  it("é um diálogo com nome", () => {
    render(
      <Camada onFechar={() => {}} rotulo="Filtros">
        <button>Aplicar</button>
      </Camada>
    );
    const dialogo = screen.getByRole("dialog", { name: "Filtros" });
    expect(dialogo.getAttribute("aria-modal")).toBe("true");
  });

  it("Escape fecha", () => {
    const fechar = vi.fn();
    render(
      <Camada onFechar={fechar} rotulo="Filtros">
        <button>Aplicar</button>
      </Camada>
    );
    tecla(window, "Escape");
    expect(fechar).toHaveBeenCalled();
  });

  it("o Tab não sai da camada", () => {
    render(
      <Camada onFechar={() => {}} rotulo="Filtros">
        <button>Aplicar</button>
        <button>Limpar</button>
      </Camada>
    );
    const [aplicar, limpar] = screen.getAllByRole("button");
    limpar.focus();
    tecla(window, "Tab");
    expect(document.activeElement, "o Tab escapou para a página atrás").toBe(aplicar);
  });

  it("o fundo não rola enquanto ela está aberta, e volta ao que era", () => {
    document.body.style.overflow = "";
    const { unmount } = render(
      <Camada onFechar={() => {}} rotulo="Filtros">
        <button>Aplicar</button>
      </Camada>
    );
    expect(document.body.style.overflow).toBe("hidden");
    unmount();
    expect(document.body.style.overflow).toBe("");
  });

  it("o foco volta para quem abriu", async () => {
    const abridor = document.createElement("button");
    document.body.appendChild(abridor);
    abridor.focus();

    const { unmount } = render(
      <Camada onFechar={() => {}} rotulo="Filtros">
        <button>Aplicar</button>
      </Camada>
    );
    unmount();
    // A devolução é adiada um quadro de propósito (ver `useFocoPreso`).
    await new Promise((r) => setTimeout(r, 0));
    expect(document.activeElement).toBe(abridor);
    abridor.remove();
  });
});
