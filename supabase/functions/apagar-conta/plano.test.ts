import { describe, expect, it } from "vitest";
import {
  BALDES,
  ESSENCIAIS,
  contaAApagar,
  padraoDaCapa,
  pastaNoBalde,
  podeApagarOAuth,
} from "./plano";

// ---------- a decisão mais cara de errar do app ----------
// Apagar conta é irreversível, e o `EXCLUSAO-DE-CONTA.md` gastou duas
// seções decidindo o que fazer com o que NÃO some sozinho. Estes testes
// guardam essas decisões no código, não no documento.

const UID = "aaaaaaaa-1111-2222-3333-444444444444";
const OUTRO = "bbbbbbbb-1111-2222-3333-444444444444";

describe("quem é apagado sai do token, e de mais lugar nenhum", () => {
  it("o `sub` do token é a conta", () => {
    expect(contaAApagar(UID, {})).toBe(UID);
  });

  // O caso que faz esta função existir: com `verify_jwt`, o gateway
  // garante que o token é VÁLIDO — não que o corpo diz a verdade.
  it("mandar o id de outra pessoa no corpo não muda nada", () => {
    expect(contaAApagar(UID, { user_id: OUTRO }), "o corpo escolheu a vítima").toBe(UID);
  });

  it("sem token, ninguém é apagado", () => {
    expect(contaAApagar(null, { user_id: UID })).toBeNull();
    expect(contaAApagar("", { user_id: UID })).toBeNull();
  });
});

describe("o Auth é o último, e só quando o essencial deu certo", () => {
  // Enquanto o usuário existe, tudo é retomável: se a função morrer no
  // meio, a pessoa ainda entra e tenta de novo. Apagando o Auth antes,
  // qualquer falha depois deixa arquivos e linhas órfãos sem ninguém que
  // possa alcançá-los.
  it("com tudo essencial feito, pode", () => {
    expect(podeApagarOAuth([...ESSENCIAIS, "storage"])).toBe(true);
  });

  it("faltando UM essencial, não pode", () => {
    for (const essencial of ESSENCIAIS) {
      const menosUm = ESSENCIAIS.filter((p) => p !== essencial);
      expect(podeApagarOAuth([...menosUm, "storage"]), `faltou ${essencial}`).toBe(false);
    }
  });

  it("sem nada feito, não pode", () => {
    expect(podeApagarOAuth([])).toBe(false);
  });

  // Arquivo órfão no Storage é o único resto tolerável: ninguém o
  // alcança depois que a obra some, e a faxina do `limpar-storage.sql`
  // o pega. Travar a exclusão por causa dele deixaria a pessoa presa a
  // uma conta que ela pediu para apagar.
  it("o Storage falhar NÃO trava a exclusão", () => {
    expect(podeApagarOAuth([...ESSENCIAIS])).toBe(true);
    expect(ESSENCIAIS as readonly string[]).not.toContain("storage");
  });
});

describe("a capa que um amigo copiou", () => {
  // Seção 4.1: a capa aponta para o arquivo DESTA pessoa. Apagar a pasta
  // quebra a imagem na estante de quem copiou, então a capa vira `null`
  // lá — um `update` na obra de outra pessoa, deliberado.
  it("o padrão pega as capas desta conta, dentro do balde certo", () => {
    expect(padraoDaCapa(UID)).toBe(`%/capas/${UID}/%`);
  });

  it("e não pega a de outra conta", () => {
    const padrao = padraoDaCapa(UID);
    expect(padrao.includes(OUTRO)).toBe(false);
    // O `/` no fim é o que separa `<uid>` de `<uid>-outra-coisa`.
    expect(padrao.endsWith(`${UID}/%`)).toBe(true);
  });
});

describe("os baldes", () => {
  it("são os três em que a pessoa tem pasta própria", () => {
    expect([...BALDES]).toEqual(["avatars", "banners", "capas"]);
  });

  // Sem a barra, `uid` casaria com `uid-qualquer-coisa` numa listagem
  // por prefixo — e a função apagaria a pasta de outra pessoa.
  it("a pasta termina em barra, para o prefixo não vazar", () => {
    expect(pastaNoBalde(UID)).toBe(`${UID}/`);
    expect(pastaNoBalde(UID).endsWith("/")).toBe(true);
  });
});
