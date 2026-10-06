import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { redigir } from "@/seguranca/logger";

const APP = join(__dirname, "..", "..", "app");
const fonte = (caminho: string) => readFileSync(join(APP, caminho), "utf8");

// ---------- a tela de dentro não pode EXISTIR sem sessão ----------
// Um redirecionamento é uma tela que existe e some depois; `Stack.Protected`
// tira a rota da árvore. A diferença aparece em link, histórico e num engano
// meu numa rota — e é por isso que este teste lê a fonte em vez de confiar
// na minha lembrança.
// ---------- o recorte tem de PARAR no fechamento do bloco ----------
// A primeira versão deste teste recortava de `guard={Boolean(userId)}` até
// `guard={!userId}` — e uma tela movida para DEPOIS do `</Stack.Protected>`
// continuava dentro da janela. A mutação passou. É o mesmo defeito que o
// teste dos cabeçalhos do Passo 5 já tinha tido: janela por distância em vez
// de por estrutura.
function blocoProtegido(layout: string, guarda: string): string {
  const abre = layout.indexOf(guarda);
  if (abre < 0) return "";
  const fecha = layout.indexOf("</Stack.Protected>", abre);
  return fecha < 0 ? "" : layout.slice(abre, fecha);
}

describe("a porta de entrada", () => {
  const layout = fonte("_layout.tsx");
  const dentro = blocoProtegido(layout, "guard={Boolean(userId)}");

  it("as rotas de dentro ficam dentro de um Stack.Protected", () => {
    expect(layout).toContain("<Stack.Protected guard={Boolean(userId)}>");
  });

  it("e a de entrar, num guard invertido", () => {
    expect(layout).toContain("<Stack.Protected guard={!userId}>");
  });

  it("o recorte para no fechamento do bloco, e não na guarda seguinte", () => {
    expect(dentro).not.toBe("");
    expect(dentro).not.toContain("</Stack.Protected>");
    expect(dentro).not.toContain("guard={!userId}");
  });

  it("toda tela de dentro está protegida — nenhuma ficou fora do guard", () => {
    const telas = readdirSync(APP)
      .filter((n) => n.endsWith(".tsx") && n !== "_layout.tsx" && n !== "entrar.tsx")
      .map((n) => n.replace(/\.tsx$/, ""));

    const desprotegidas = telas.filter((t) => !dentro.includes(`name="${t}"`));
    expect(desprotegidas).toEqual([]);
  });

  it("as abas e o detalhe da obra também", () => {
    for (const rota of ["(abas)", "obra/[id]", "obra/nova"]) {
      expect(dentro).toContain(`name="${rota}"`);
    }
  });

  it("e a tela de entrar NÃO está no bloco de dentro", () => {
    expect(dentro).not.toContain('name="entrar"');
  });

  // Piscar o login na cara de quem já entrou faz a pessoa achar que foi
  // desconectada.
  it("enquanto o cofre não responde, nenhuma das duas é desenhada", () => {
    expect(layout).toContain("if (!pronto) return");
  });

  // Passo 12i (ADR 0045): abrir no tema do sistema e trocar um instante
  // depois pisca a tela inteira.
  it("a splash espera a escolha do tema, e o provedor nasce nela", () => {
    expect(layout).toContain("escolhaDoTema !== null");
    expect(layout).toContain("if (pronto) void SplashScreen.hideAsync()");
    expect(layout).toContain("escolhaInicial={escolhaDoTema} gravar={gravarEscolha}");
  });
});

// ---------- os documentos que a pessoa aceita ao criar a conta ----------
// Passo 12k (ADR 0047): a frase da tela de entrar citava "estanty.com.br"
// sem link; agora os dois documentos abrem, e a falha vai ao registro.
describe("a tela de entrar liga os documentos", () => {
  const entrar = fonte("entrar.tsx");

  it("os Termos e a Política, cada um com o seu endereço", () => {
    expect(entrar).toContain('urlDe("termos")');
    expect(entrar).toContain('urlDe("privacidade")');
    expect(entrar).toContain('accessibilityRole="link"');
  });

  it("e não engole a falha de abrir o navegador", () => {
    expect(entrar).not.toContain(".catch(() => undefined)");
    expect(entrar).toContain('registrar.aviso("não deu para abrir um documento do site", e)');
  });
});

// ---------- senha nunca em log ----------
// Regra 7. O redator já existe desde o Passo 3; este teste confere que ele
// cobre os nomes que a tela de entrada usa de verdade.
describe("o que a tela de entrada não pode registrar", () => {
  it.each(["senha", "password", "novaSenha", "current-password", "email", "e_mail"])(
    "%s é redigido",
    (chave) => {
      const saida = JSON.stringify(redigir({ [chave]: "segredo-de-verdade" }));
      expect(saida).not.toContain("segredo-de-verdade");
    }
  );

  it("um objeto de credencial inteiro não vaza nada", () => {
    const saida = JSON.stringify(
      redigir({ email: "ana@exemplo.com", password: "senha1", access_token: "eyJabc" })
    );
    expect(saida).not.toContain("ana@exemplo.com");
    expect(saida).not.toContain("senha1");
    expect(saida).not.toContain("eyJabc");
  });

  it("a tela de entrar não passa a senha para o logger", () => {
    const tela = fonte("entrar.tsx");
    const chamadas = [...tela.matchAll(/registrar\.\w+\([^)]*\)/g)].map((m) => m[0]);
    const comSenha = chamadas.filter((c) => /senha|email|password/i.test(c));
    expect(comSenha).toEqual([]);
  });

  it("nem a de conta", () => {
    const tela = fonte("conta.tsx");
    const chamadas = [...tela.matchAll(/registrar\.\w+\([^)]*\)/g)].map((m) => m[0]);
    expect(chamadas.filter((c) => /senha|email|password/i.test(c))).toEqual([]);
  });
});

// ---------- a exclusão não pode prometer o que o servidor não fez ----------
// A tela lê `faltou` e decide o que dizer. Um "conta apagada" fixo seria a
// mentira mais cara que esta tela pode contar — e o passo
// `denuncias_anonimizadas` falha de verdade hoje, para quem já denunciou ou
// foi denunciado.
describe("a tela de apagar conta", () => {
  const tela = fonte("apagar-conta.tsx");

  it("nunca escreve uma frase de sucesso fixa", () => {
    expect(tela).not.toMatch(/"Conta apagada/);
    expect(tela).not.toMatch(/Pronto, sua conta foi/);
  });

  it("a pendência sai do `mensagemDoQueFaltou`, e não de um texto na tela", () => {
    expect(tela).toContain("mensagemDoQueFaltou(r.faltou)");
  });

  it("os três estados de falha têm caminho próprio", () => {
    for (const estado of ["nao-publicada", "erro", "faltou"]) {
      expect(tela).toContain(`r.estado === "${estado}"`);
    }
  });

  it("nenhum caminho de falha deixa o passo em `apagando`", () => {
    const inicio = tela.indexOf("const executar");
    const corpo = tela.slice(inicio, tela.indexOf("\n  return (", inicio));
    expect(corpo).toContain("apagarConta(");
    // O bloco de cada falha vai do `if (r.estado === "X")` até o `return;`
    // que o fecha. Recortar por estrutura, e não por distância — foi assim
    // que a janela do guard errou antes.
    for (const estado of ["nao-publicada", "erro", "faltou"]) {
      const abre = corpo.indexOf(`r.estado === "${estado}"`);
      expect(abre).toBeGreaterThan(-1);
      const bloco = corpo.slice(abre, corpo.indexOf("return;", abre));
      expect(bloco).toContain('setPasso("confirmar")');
    }
  });

  it("a senha é conferida antes de qualquer coisa ser apagada", () => {
    expect(tela.indexOf("reautenticar")).toBeLessThan(tela.indexOf("apagarConta("));
  });

  it("a sessão local sai depois de apagar — ela não vale mais nada", () => {
    const corpo = tela.slice(tela.indexOf("const executar"));
    expect(corpo.indexOf("sair(")).toBeGreaterThan(corpo.indexOf("apagarConta("));
  });

  // Guardar no aparelho dados de uma conta que a pessoa pediu para apagar é
  // exatamente o que esta tela existe para evitar.
  it("as linhas locais da conta também vão embora, e SÓ no sucesso", () => {
    const inicio = tela.indexOf("const executar");
    const corpo = tela.slice(inicio, tela.indexOf("\n  return (", inicio));
    expect(corpo).toContain("limparAConta(faxinaDaConta(), userId)");

    // Antes da limpeza, todos os caminhos de falha já retornaram.
    const limpeza = corpo.indexOf("limparAConta");
    for (const estado of ["nao-publicada", "erro", "faltou"]) {
      expect(corpo.indexOf(`r.estado === "${estado}"`)).toBeLessThan(limpeza);
    }
  });

  it("e a tela de sair NÃO apaga as linhas locais", () => {
    const conta = fonte("conta.tsx");
    expect(conta).not.toContain("limparAConta");
    expect(conta).not.toContain("faxinaDaConta");
  });

  it("a tela diz que a contagem é só deste aparelho", () => {
    expect(tela).toContain("Esta contagem é do que está neste aparelho");
  });

  // Até o 12g, a tela dizia que o app não exportava e mandava para o site.
  // Desde o 12h (ADR 0044), a cópia sai pelo próprio app — e a frase antiga
  // não pode sobrar, que seria mentir no passo mais irreversível do app.
  it("a cópia sai pelo app, e a frase de que ele não exporta não sobrou", () => {
    expect(tela).toContain("<ExportarMeusDados");
    expect(tela).not.toContain("O app ainda não exporta");
  });
});
