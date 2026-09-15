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
