import { describe, it, expect, beforeEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// ---------- por que este teste roda o script do index.html ----------
// O bloco de recuperação PRECISA ser inline no HTML: ele existe
// justamente para os casos em que o pacote do app não carrega, então não
// pode depender de nenhum import. Isso o deixaria sem teste nenhum — e
// ele é o último recurso entre "o app não abriu" e "a pessoa desistiu".
//
// A saída é extrair o texto do <script> e executá-lo com dependências de
// mentira no lugar dos globais, passando-as como parâmetros (parâmetro
// sombreia global). Assim o que se testa é o código que vai ao ar, e não
// uma cópia dele que pode divergir em silêncio.
const html = readFileSync(resolve(process.cwd(), "index.html"), "utf8");
const blocos = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const fonte = blocos.find((b) => b.includes("Quando o app não monta"));

const NOMES = ["window", "document", "location", "sessionStorage", "caches", "navigator", "setTimeout"]; // prettier-ignore

function montarCena({ jaTentou = [] } = {}) {
  const guardado = new Map(jaTentou.map((k) => [k, "1"]));
  const ouvintes = [];
  const agendados = [];
  // O botão "Recarregar" já foi um `onclick=` escrito dentro do
  // `innerHTML`. Com a CSP por hash ele deixou de funcionar — hash não
  // alcança atributo de evento — e virou `addEventListener`, então o
  // dublê do esqueleto precisa saber devolver o botão.
  const cliques = [];
  const botao = { addEventListener: (tipo, fn) => tipo === "click" && cliques.push(fn) };
  const esqueleto = {
    innerHTML: "",
    querySelector: (sel) => (sel === "button" && esqueleto.innerHTML.includes("<button") ? botao : null),
  };
  const apagados = [];
  const desregistrados = [];
  const origem = "https://estanty.com.br";
  const moduloExterno = {
    tagName: "SCRIPT",
    type: "module",
    src: "https://static.cloudflareinsights.com/beacon.min.js",
  };
  const moduloDoApp = {
    tagName: "SCRIPT",
    type: "module",
    src: origem + "/src/main.jsx",
  };

  const cena = {
    ouvintes,
    agendados,
    esqueleto,
    // Clicar de verdade: chamar o que o script pendurou no botão.
    clicarEmRecarregar: () => cliques.forEach((fn) => fn()),
    cliques,
    apagados,
    desregistrados,
    location: {
      origin: origem,
      pathname: "/",
      search: "",
      hash: "",
      replace: vi.fn(),
      // O botao "Recarregar" da tela final chama `reload`, e nao
      // `replace`: ver o teste do clique, mais abaixo.
      reload: vi.fn(),
    },
    caches: {
      keys: () => Promise.resolve(["estanty-v5"]),
      delete: (k) => {
        apagados.push(k);
        return Promise.resolve(true);
      },
    },
    sessionStorage: {
      getItem: (k) => guardado.get(k) ?? null,
      setItem: (k, v) => guardado.set(k, v),
    },
  };

  const janela = {
    addEventListener: (tipo, fn) => ouvintes.push({ tipo, fn }),
    caches: cena.caches,
  };
  const doc = {
    // O externo vem primeiro de propósito: a seleção precisa usar a
    // origem, não a posição do módulo na lista.
    scripts: [moduloExterno, moduloDoApp],
    querySelector: () => esqueleto,
  };
  const nav = {
    serviceWorker: {
      getRegistrations: () =>
        Promise.resolve([
          {
            unregister: () => {
              desregistrados.push(1);
              return Promise.resolve(true);
            },
          },
        ]),
    },
  };
  const agendar = (fn, ms) => agendados.push({ fn, ms });

  new Function(...NOMES, fonte)(
    janela,
    doc,
    cena.location,
    cena.sessionStorage,
    cena.caches,
    nav,
    agendar
  );

  // o script escuta `error` na captura; disparar é chamar o ouvinte com
  // a mesma referência do <script type="module"> do app
  cena.falharOScriptDoApp = () => {
    const ouvinte = ouvintes.find((o) => o.tipo === "error");
    ouvinte.fn({ target: moduloDoApp });
  };
  cena.falharModuloExterno = () => {
    const ouvinte = ouvintes.find((o) => o.tipo === "error");
    ouvinte.fn({ target: moduloExterno });
  };
  return cena;
}

const esperarPromessas = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => vi.clearAllMocks());

describe("o script existe e é extraível", () => {
  it("achou o bloco de recuperação no index.html", () => {
    expect(fonte).toBeTruthy();
  });

  it("declara a entrada principal como módulo da própria origem", () => {
    expect(html).toContain(
      '<script type="module" src="/src/main.jsx"></script>'
    );
  });
});

describe("falha de módulo externo", () => {
  it("não limpa o cache nem recarrega o app", async () => {
    const cena = montarCena();
    cena.falharModuloExterno();
    await esperarPromessas();

    expect(cena.apagados).toEqual([]);
    expect(cena.desregistrados).toHaveLength(0);
    expect(cena.location.replace).not.toHaveBeenCalled();
    expect(cena.esqueleto.innerHTML).toBe("");
  });
});

// ---------- 1ª causa: index.html velho ----------
// Aponta para /assets/ que o deploy renomeou. Limpar e recarregar
// resolve na hora.
describe("primeira falha: limpa o cache e recarrega", () => {
  it("apaga os caches, desregistra o service worker e recarrega", async () => {
    const cena = montarCena();
    cena.falharOScriptDoApp();
    await esperarPromessas();

    expect(cena.apagados).toEqual(["estanty-v5"]);
    expect(cena.desregistrados).toHaveLength(1);
    expect(cena.location.replace).toHaveBeenCalledTimes(1);
    expect(cena.location.replace.mock.calls[0][0]).toMatch(/^\/\?recarga=\d+$/);
  });

  it("preserva o que já estava na URL (um ?lista=, por exemplo)", async () => {
    const cena = montarCena();
    cena.location.search = "?lista=tok-1";
    cena.falharOScriptDoApp();
    await esperarPromessas();

    const url = cena.location.replace.mock.calls[0][0];
    expect(url).toContain("lista=tok-1");
    expect(url).toMatch(/recarga=\d+/);
  });
});

// ---------- 2ª causa: o deploy ainda está subindo ----------
// O index.html novo já está no ar pedindo arquivos que ainda não
// terminaram de publicar. Limpar não adianta — o que resolve é esperar.
describe("segunda falha: espera o deploy terminar e tenta de novo", () => {
  it("avisa que está atualizando, sem botão, e agenda a recarga", async () => {
    const cena = montarCena({ jaTentou: ["recarga-limpa"] });
    cena.falharOScriptDoApp();
    await esperarPromessas();

    expect(cena.esqueleto.innerHTML).toContain("Terminando de atualizar");
    expect(cena.esqueleto.innerHTML).not.toContain("<button");
    expect(cena.location.replace).not.toHaveBeenCalled();

    const espera = cena.agendados.find((a) => a.ms > 0 && a.ms < 20000);
    expect(espera).toBeTruthy();
  });

  it("passado o tempo, recarrega de verdade", async () => {
    const cena = montarCena({ jaTentou: ["recarga-limpa"] });
    cena.falharOScriptDoApp();
    await esperarPromessas();

    cena.agendados.find((a) => a.ms > 0 && a.ms < 20000).fn();
    await esperarPromessas();

    expect(cena.location.replace).toHaveBeenCalledTimes(1);
  });
});

// ---------- fim da linha ----------
describe("terceira falha: desiste e explica", () => {
  it("mostra a mensagem com botão e não recarrega sozinho", async () => {
    const cena = montarCena({ jaTentou: ["recarga-limpa", "recarga-espera"] });
    cena.falharOScriptDoApp();
    await esperarPromessas();

    expect(cena.esqueleto.innerHTML).toContain("Não consegui carregar o app");
    expect(cena.esqueleto.innerHTML).toContain("<button");
    expect(cena.location.replace).not.toHaveBeenCalled();
  });

  // ---------- o botão precisa RECARREGAR, e não só existir ----------
  // O `toContain("<button")` acima passa com um botão morto. E foi
  // exatamente esse o risco quando a CSP passou a listar hash em vez de
  // `'unsafe-inline'`: o `onclick=` do HTML deixou de ser executado,
  // sem erro visível, no último recurso de quem já não conseguiu abrir
  // o app.
  it("o botão não tem onclick, e clicar nele recarrega", async () => {
    const cena = montarCena({ jaTentou: ["recarga-limpa", "recarga-espera"] });
    cena.falharOScriptDoApp();
    await esperarPromessas();

    expect(cena.esqueleto.innerHTML, "onclick= é bloqueado pela CSP").not.toContain("onclick");
    expect(cena.cliques, "ninguém escuta o clique do botão").toHaveLength(1);

    cena.clicarEmRecarregar();
    expect(cena.location.reload, "o botão Recarregar não faz nada").toHaveBeenCalledTimes(1);
  });

  // A versão anterior falava só em conexão e bloqueador de script, e
  // mandava procurar no lugar errado quem só teve o azar de abrir o app
  // no meio de um deploy.
  it("o texto cita a atualização recente antes da conexão", async () => {
    const cena = montarCena({ jaTentou: ["recarga-limpa", "recarga-espera"] });
    cena.falharOScriptDoApp();
    await esperarPromessas();

    const texto = cena.esqueleto.innerHTML;
    expect(texto).toContain("atualizado");
    expect(texto.indexOf("atualizado")).toBeLessThan(texto.indexOf("conexão"));
  });
});

// O `recarga=` empilhava a cada tentativa e a barra de endereço virava
// um paredão de números.
describe("o parâmetro de recarga não se empilha", () => {
  it("troca o recarga antigo em vez de somar outro", async () => {
    const cena = montarCena();
    cena.location.search = "?recarga=111&lista=tok-1";
    cena.falharOScriptDoApp();
    await esperarPromessas();

    const url = cena.location.replace.mock.calls[0][0];
    expect(url.match(/recarga=/g)).toHaveLength(1);
    expect(url).not.toContain("recarga=111");
    expect(url).toContain("lista=tok-1");
  });
});

// Aba anônima, cookies barrados: LER o sessionStorage estoura. Sem o
// try/catch, a exceção derrubaria o resto e a pessoa ficaria no
// esqueleto girando, sem nem a mensagem de erro.
describe("armazenamento bloqueado não derruba a recuperação", () => {
  it("cai direto na mensagem, sem explodir", async () => {
    const cena = montarCena();
    cena.sessionStorage.getItem = () => {
      throw new Error("bloqueado");
    };
    expect(() => cena.falharOScriptDoApp()).not.toThrow();
    await esperarPromessas();

    expect(cena.esqueleto.innerHTML).toContain("Não consegui carregar o app");
  });
});
