import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  AVISO_DO_LINK_ANTIGO,
  FRASES,
  SITE,
  TEXTO_DA_ESTANTE,
  TITULO_DA_FOLHA,
  chaveDoAvisoDoLinkAntigo,
  conteudoDaFolha,
  estanteDaLinha,
  fraseDaFalha,
  linkDaEstante,
  resultadoDaFolha,
} from "@/nucleo/compartilhar";
import { DESTINO_DA_RECUPERACAO } from "@/recursos/auth/servico";

// ---------- a estante pública (ADR 0036) ----------
const TOKEN = "0f8e7d6c-5b4a-4321-9876-0123456789ab";

describe("o endereço", () => {
  it("é o da web: a raiz do site com `?share=`", () => {
    expect(linkDaEstante(TOKEN)).toBe(`https://estanty.com.br/?share=${TOKEN}`);
    expect(SITE).toBe("https://estanty.com.br");
  });

  it("só um uuid vira link", () => {
    for (const ruim of [null, undefined, "", "abc", 42, `${TOKEN}&x=1`, ` ${TOKEN}`]) {
      expect(linkDaEstante(ruim)).toBeNull();
    }
  });

  it("a recuperação de senha sai da mesma constante", () => {
    expect(DESTINO_DA_RECUPERACAO).toBe(SITE);
  });
});

describe("a linha de `perfis_share` vira o estado da tela", () => {
  it("ligada com link", () => {
    expect(estanteDaLinha({ user_id: "u", share_id: TOKEN, share_enabled: true })).toEqual({
      shareId: TOKEN,
      ligada: true,
    });
  });

  it("sem linha: desligada e sem link (53 de 71 contas em 01/10)", () => {
    expect(estanteDaLinha(null)).toEqual({ shareId: null, ligada: false });
    expect(estanteDaLinha(undefined)).toEqual({ shareId: null, ligada: false });
  });

  it("só `true` liga, e só uuid é token — falha fechada", () => {
    expect(estanteDaLinha({ share_id: "lixo", share_enabled: "true" })).toEqual({
      shareId: null,
      ligada: false,
    });
    expect(estanteDaLinha({ share_id: TOKEN, share_enabled: 1 })).toEqual({
      shareId: TOKEN,
      ligada: false,
    });
  });
});

describe("o que vai na folha do sistema", () => {
  const link = `https://estanty.com.br/?share=${TOKEN}`;

  it("iOS: o endereço no campo próprio", () => {
    expect(conteudoDaFolha("ios", link)).toEqual({
      conteudo: { message: "Minha estante no Estanty", url: link },
      opcoes: { subject: "Estanty" },
    });
  });

  it("Android (e o resto): o endereço DENTRO do texto, senão chegaria só a frase", () => {
    const { conteudo, opcoes } = conteudoDaFolha("android", link);
    expect(conteudo).toEqual({ title: "Estanty", message: `Minha estante no Estanty\n${link}` });
    expect(conteudo.message).toContain(link);
    expect(opcoes).toEqual({ dialogTitle: "Estanty" });
    expect(conteudoDaFolha("web", link).conteudo.message).toContain(link);
  });

  it("cancelar não é falha, e nem sucesso que pede aviso", () => {
    expect(resultadoDaFolha("dismissedAction")).toBe("cancelado");
    expect(resultadoDaFolha("sharedAction")).toBe("compartilhado");
    // a folha abriu e voltou: não há o que reclamar
    expect(resultadoDaFolha(undefined)).toBe("compartilhado");
  });
});

describe("as frases de falha", () => {
  const rede = { message: "TypeError: Network request failed" };
  const outra = { code: "42501", message: "permission denied for table perfis_share" };

  it("sem conexão diz que é a conexão", () => {
    expect(fraseDaFalha("ler", rede)).toMatch(/^Sem conexão/);
    expect(fraseDaFalha("alterar", rede)).toMatch(/^Sem conexão/);
    expect(fraseDaFalha("girar", rede)).toMatch(/^Sem conexão.*link novo/);
  });

  it("o resto diz o que não deu", () => {
    expect(fraseDaFalha("ler", outra)).toBe("Não foi possível ler a sua estante pública.");
    expect(fraseDaFalha("alterar", outra)).toBe("Não foi possível alterar a estante pública.");
    expect(fraseDaFalha("girar", outra)).toBe("Não foi possível gerar um link novo.");
    expect(fraseDaFalha("alterar", null)).toBe("Não foi possível alterar a estante pública.");
  });

  it("nenhuma promete que nada mudou — a resposta pode ter se perdido depois de gravar", () => {
    for (const acao of ["ler", "alterar", "girar"] as const) {
      for (const erro of [rede, outra]) expect(fraseDaFalha(acao, erro)).not.toMatch(/nada mudou/i);
    }
  });
});

describe("o aviso do link antigo", () => {
  it("uma chave por conta, a mesma da web", () => {
    expect(chaveDoAvisoDoLinkAntigo("ana")).toBe("aviso-link-antigo:ana");
    expect(chaveDoAvisoDoLinkAntigo("bruno")).not.toBe(chaveDoAvisoDoLinkAntigo("ana"));
  });
});

// ---------- as frases são as da web ----------
// O `EstantePublicaCard.jsx` não exporta nada puro para um vetor: as frases
// moram no JSX. Este teste lê o arquivo, junta as quebras de linha e confere
// que cada frase do app ainda está lá — se a web mudar uma, ele avisa.
describe("as frases e o endereço são os da web", () => {
  const web = readFileSync(
    join(__dirname, "../../../app-react/src/features/perfil/EstantePublicaCard.jsx"),
    "utf8"
  ).replace(/\s+/g, " ");

  it("o aviso do link antigo, palavra por palavra", () => {
    expect(web).toContain(AVISO_DO_LINK_ANTIGO);
  });

  it("os avisos de sucesso, o título e o texto da folha", () => {
    for (const frase of [FRASES.ligada, FRASES.desligada, FRASES.girado]) {
      expect(web).toContain(frase);
    }
    expect(web).toContain(`titulo: "${TITULO_DA_FOLHA}"`);
    expect(web).toContain(`texto: "${TEXTO_DA_ESTANTE}"`);
  });

  it("a chave do aviso e o formato do endereço", () => {
    expect(web).toContain("`aviso-link-antigo:${userId}`");
    expect(web).toContain("?share=${perfil.share_id}");
  });
});
