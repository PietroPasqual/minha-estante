import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ligarFecharSelectNoToque, _reiniciar } from "./select-toque";

// ---------- tocar de novo tem de FECHAR ----------
// Fotografado pelo usuário: "quando eu abro não consigo fechar, somente
// clicando fora". O `appearance: base-select` trocou a janelinha do
// sistema por um popover ancorado, e no TOQUE o navegador não alterna:
// o mesmo gesto dispensa o popover e reativa o botão.
//
// Medido no Chromium 141 com toque de verdade pelo CDP:
//   mouse: 1o abre, 2o FECHA
//   toque: 1o abre, 2o continua aberto
// Com o `preventDefault`: abre, fecha no 2o, reabre no 3o — e escolher
// uma opção segue mudando o valor, disparando um `change` e fechando.
//
// jsdom não tem `base-select` nem o seletor `:open`, então aqui se
// verifica a DECISÃO (quando prevenir), que é a parte que é nossa. O
// comportamento do navegador foi medido nele, não simulado aqui.

const montar = ({ aberto = true, comOption = false } = {}) => {
  document.body.innerHTML = "";
  const select = document.createElement("select");
  const option = document.createElement("option");
  select.append(option);
  document.body.append(select);
  // `:open` não existe em jsdom: `matches` é trocado pelo que o
  // navegador responderia
  select.matches = (s) => (s === ":open" ? aberto : false);
  return { select, alvo: comOption ? option : select };
};

const tocar = (alvo, pointerType) => {
  const ev = new Event("pointerdown", { bubbles: true, cancelable: true });
  ev.pointerType = pointerType;
  alvo.dispatchEvent(ev);
  return ev.defaultPrevented;
};

beforeEach(() => {
  _reiniciar();
  ligarFecharSelectNoToque();
});

describe("no toque, o select aberto fecha em vez de reabrir", () => {
  it("toque no controle ABERTO é prevenido", () => {
    const { alvo } = montar({ aberto: true });
    expect(tocar(alvo, "touch")).toBe(true);
  });

  // Prevenir com a lista fechada tiraria a única forma de abrir.
  it("toque no controle FECHADO passa direto", () => {
    const { alvo } = montar({ aberto: false });
    expect(tocar(alvo, "touch")).toBe(false);
  });

  // ---------- o defeito que a validação pegou ----------
  // A `<option>` também mora dentro do `<select>`, e sem excluí-la o
  // `preventDefault` cancelava o toque NA OPÇÃO. Medido no navegador
  // com a primeira versão: a lista abria, fechava e reabria certo, mas
  // escolher parou de funcionar — valor intacto, nenhum `change`, lista
  // aberta. Passava nos outros testes deste arquivo.
  it("toque numa OPÇÃO nunca é prevenido", () => {
    const { alvo } = montar({ aberto: true, comOption: true });
    expect(alvo.tagName).toBe("OPTION");
    expect(tocar(alvo, "touch")).toBe(false);
  });

  // No mouse o navegador já alterna certo; mexer ali seria consertar o
  // que não está quebrado — e arriscar quebrar.
  it("com mouse, nada é prevenido", () => {
    const { alvo } = montar({ aberto: true });
    expect(tocar(alvo, "mouse")).toBe(false);
  });

  it("fora de um select, nada é prevenido", () => {
    document.body.innerHTML = "<div id=x>oi</div>";
    expect(tocar(document.getElementById("x"), "touch")).toBe(false);
  });

  // Em navegador sem `base-select` o seletor `:open` não existe e
  // `matches` LANÇA. Uma exceção num ouvinte de `pointerdown` mataria o
  // gesto inteiro — e ali o defeito nem existe.
  //
  // O primeiro teste que escrevi aqui era `expect(...).not.toThrow()`, e
  // ele passava mesmo SEM o guarda: exceção dentro de um ouvinte não
  // sobe pelo `dispatchEvent`, ela é reportada à parte. O mutante que
  // apagava o guarda passou por ele. O que prova o guarda é não haver
  // erro REPORTADO.
  it("navegador que não conhece :open não quebra", () => {
    const { alvo } = montar({ aberto: true });
    alvo.matches = () => {
      throw new SyntaxError(":open não é um seletor conhecido");
    };
    const erros = [];
    const anota = (e) => erros.push(e.message || String(e));
    window.addEventListener("error", anota);
    const prevenido = tocar(alvo, "touch");
    window.removeEventListener("error", anota);

    expect(erros, "o ouvinte deixou escapar uma exceção").toEqual([]);
    expect(prevenido).toBe(false);
  });

  // O StrictMode monta duas vezes em desenvolvimento. Dois ouvintes
  // iguais não somariam defeito aqui, mas somam em qualquer ouvinte que
  // conte alguma coisa — e a trava é barata.
  it("ligar duas vezes instala um ouvinte só", () => {
    const espia = vi.spyOn(document, "addEventListener");
    ligarFecharSelectNoToque();
    ligarFecharSelectNoToque();
    expect(espia).not.toHaveBeenCalled();
    espia.mockRestore();
  });
});

// ---------- quando o navegador reabre mesmo com o preventDefault ----------
// Fotografado pelo usuário em 13/10 no campo Pasta: o 2o toque ainda
// deixava a lista aberta no celular dele. Medido aqui num navegador que
// reabre a lista depois do toque (simulado): a versão só com o
// `preventDefault` ficava aberta; com a intenção registrada, fecha.
describe("o toque no controle aberto FECHA, mesmo que o navegador reabra", () => {
  // jsdom não tem lista: `aberto` faz o papel dela, e mudar a
  // `appearance` a fecha, como no Chromium (é o que `fecharLista` usa)
  const montarVivo = () => {
    document.body.innerHTML = "";
    const select = document.createElement("select");
    const option = document.createElement("option");
    select.append(option);
    document.body.append(select);
    const estado = { aberto: true };
    select.matches = (s) => (s === ":open" ? estado.aberto : false);
    Object.defineProperty(select, "offsetWidth", {
      get() {
        if (select.style.appearance === "auto") estado.aberto = false;
        return 100;
      },
    });
    return { select, option, estado };
  };
  const clicar = (alvo) => {
    const ev = new MouseEvent("click", { bubbles: true, cancelable: true });
    alvo.dispatchEvent(ev);
    return ev.defaultPrevented;
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "performance"] });
  });
  afterEach(() => vi.useRealTimers());

  const soltar = (alvo) => {
    const ev = new Event("pointerup", { bubbles: true, cancelable: true });
    ev.pointerType = "touch";
    alvo.dispatchEvent(ev);
  };

  // Achado da revisão: contada do `pointerdown`, a janela esgotava num
  // toque segurado e a reabertura do fim do gesto escapava.
  it("um toque segurado não esgota a janela antes de o dedo sair", () => {
    const { select, estado } = montarVivo();
    tocar(select, "touch");
    vi.advanceTimersByTime(1000); // segurando
    soltar(select);
    estado.aberto = true; // o navegador reabre no fim do gesto
    vi.advanceTimersByTime(50);
    expect(estado.aberto).toBe(false);
    expect(clicar(select)).toBe(true);
  });

  it("o click do mesmo gesto é cancelado e a lista fecha", () => {
    const { select, estado } = montarVivo();
    expect(tocar(select, "touch")).toBe(true);
    expect(clicar(select)).toBe(true);
    expect(estado.aberto).toBe(false);
  });

  it("se o navegador reabrir logo depois, a lista fecha de novo", () => {
    const { select, estado } = montarVivo();
    tocar(select, "touch");
    clicar(select);
    estado.aberto = true; // o navegador reabriu
    vi.advanceTimersByTime(50);
    expect(estado.aberto).toBe(false);
  });

  // Passada a janela, a lista é da pessoa de novo: abrir de propósito
  // não pode ser desfeito por um toque antigo.
  it("depois da janela, ninguém mais fecha a lista", () => {
    const { select, estado } = montarVivo();
    tocar(select, "touch");
    soltar(select);
    clicar(select);
    vi.advanceTimersByTime(1000);
    estado.aberto = true;
    vi.advanceTimersByTime(100);
    expect(estado.aberto).toBe(true);
  });

  it("um toque novo no controle FECHADO zera a intenção anterior", () => {
    const { select, estado } = montarVivo();
    tocar(select, "touch");
    clicar(select);
    expect(estado.aberto).toBe(false);
    // tocou de novo para reabrir, dentro da janela
    expect(tocar(select, "touch")).toBe(false);
    estado.aberto = true;
    expect(clicar(select)).toBe(false);
    vi.advanceTimersByTime(50);
    expect(estado.aberto).toBe(true);
  });

  // Aparelho com tela de toque e mouse: fechou com o dedo e reabriu com
  // o mouse logo em seguida. O clique do mouse não é do gesto anterior.
  it("um clique de mouse logo depois do toque não é cancelado", () => {
    const { select, estado } = montarVivo();
    tocar(select, "touch");
    soltar(select);
    clicar(select);
    expect(estado.aberto).toBe(false);
    expect(tocar(select, "mouse")).toBe(false);
    estado.aberto = true; // o mouse reabriu
    expect(clicar(select)).toBe(false);
    vi.advanceTimersByTime(50);
    expect(estado.aberto).toBe(true);
  });

  it("escolher uma opção não é cancelado", () => {
    const { option, estado } = montarVivo();
    expect(tocar(option, "touch")).toBe(false);
    expect(clicar(option)).toBe(false);
    vi.advanceTimersByTime(50);
    expect(estado.aberto).toBe(true);
  });

  it("um click sem toque antes (mouse, teclado) passa direto", () => {
    const { select, estado } = montarVivo();
    expect(clicar(select)).toBe(false);
    expect(estado.aberto).toBe(true);
  });
});

// ---------- e o alvo de toque da opção ----------
// A lista passou a ser desenhada por nós, e com ela veio a conta de
// sempre: medida no Chromium a 360px, cada opção dava 33px. O sistema
// desenhava as dele com folga; a nossa herdou o padding do `.menu-lista`,
// que nasceu para o mouse. Depois da regra: 44px no celular, e os 33px
// seguem no computador, onde o alvo é o ponteiro.
describe("a opção é grande o bastante para o dedo", () => {
  const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");

  it("a regra existe no bloco de alvos de toque", () => {
    const i = css.indexOf("@media (max-width: 559px) and (pointer: coarse)");
    expect(i, "o bloco de alvos de toque sumiu").toBeGreaterThan(-1);
    const bloco = css.slice(i, css.indexOf("\n  }", i));
    expect(bloco).toMatch(/option\s*\{\s*min-height:\s*44px/);
  });

  // Fora do `@supports` a `<option>` é do sistema, e impor altura nela
  // estraga a lista nativa em vez de melhorá-la.
  //
  // A primeira versão deste teste procurava o `@supports` mais próximo
  // ACIMA e contava chaves até a regra. Passava com a regra fora dele:
  // o `@media` de alvos de toque ainda estava aberto naquele ponto, e a
  // contagem dava positivo por causa dele, não do `@supports`. O mutante
  // que tirava a regra de dentro sobreviveu. Agora se monta a PILHA de
  // at-rules na posição exata e se pergunta se ela contém o `@supports`.
  const pilhaEm = (alvo) => {
    const pilha = [];
    let i = 0;
    let inicio = 0;
    while (i < alvo) {
      if (css.startsWith("/*", i)) {
        const f = css.indexOf("*/", i);
        i = f === -1 ? css.length : f + 2;
        continue;
      }
      if (css[i] === "{") {
        const cabeca = css
          .slice(inicio, i)
          .replace(/\/\*[\s\S]*?\*\//g, " ")
          .trim();
        pilha.push(cabeca.startsWith("@") ? cabeca : "\0regra");
        inicio = i + 1;
      } else if (css[i] === "}") {
        pilha.pop();
        inicio = i + 1;
      } else if (css[i] === ";") inicio = i + 1;
      i++;
    }
    return pilha;
  };

  it("e mora dentro do @supports do base-select", () => {
    const i = css.indexOf("option { min-height: 44px; }");
    expect(i, "a regra dos 44px sumiu").toBeGreaterThan(-1);
    const pilha = pilhaEm(i);
    expect(pilha, `a regra escapou do @supports — está em ${pilha.join(" > ")}`).toContain(
      "@supports (appearance: base-select)"
    );
    expect(pilha).toContain("@media (max-width: 559px) and (pointer: coarse)");
  });
});
