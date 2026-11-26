import { criarVinculoDaEscolha } from "@/recursos/descobrir/vinculoDaEscolha";

// ---------- o vínculo de uma escolha na Nova obra (ADR 0031) ----------
function promessaManual() {
  let resolver: (id: string | null) => void = () => {};
  const promessa = new Promise<string | null>((r) => {
    resolver = r;
  });
  return { promessa, resolver };
}

describe("o vínculo sai na frente e não é esperado", () => {
  it("antes da resposta não há vínculo; depois, há", async () => {
    const { promessa, resolver } = promessaManual();
    const vinculo = criarVinculoDaEscolha(() => promessa);
    const pronto = vinculo.escolher({ titulo: "Berserk", ids: { anilist: 1 } }, "manga");
    expect(vinculo.midiaId).toBeNull();
    resolver("m-1");
    await pronto;
    expect(vinculo.midiaId).toBe("m-1");
  });

  it("manda a sugestão e o tipo da hora da escolha", async () => {
    const vincular = jest.fn(async () => "m-1");
    const vinculo = criarVinculoDaEscolha(vincular);
    const sugestao = { titulo: "Frieren", ids: { anilist: 2 } };
    await vinculo.escolher(sugestao, "anime");
    expect(vincular).toHaveBeenCalledWith(sugestao, "anime");
  });

  it("escolher de novo apaga o anterior, e a resposta velha não volta", async () => {
    const primeira = promessaManual();
    const segunda = promessaManual();
    const respostas = [primeira.promessa, segunda.promessa];
    const vinculo = criarVinculoDaEscolha(() => respostas.shift() as Promise<string | null>);
    const a = vinculo.escolher({ titulo: "A" }, "manga");
    const b = vinculo.escolher({ titulo: "B" }, "manga");
    primeira.resolver("m-velho");
    await a;
    expect(vinculo.midiaId).toBeNull();
    segunda.resolver(null);
    await b;
    // a segunda falhou: sem vínculo, e não com o da primeira
    expect(vinculo.midiaId).toBeNull();
  });

  it("escolher de novo apaga o vínculo que já tinha chegado, na hora", async () => {
    const segunda = promessaManual();
    const respostas = [Promise.resolve("m-1"), segunda.promessa];
    const vinculo = criarVinculoDaEscolha(() => respostas.shift() as Promise<string | null>);
    await vinculo.escolher({ titulo: "A" }, "manga");
    expect(vinculo.midiaId).toBe("m-1");
    void vinculo.escolher({ titulo: "B" }, "manga");
    expect(vinculo.midiaId).toBeNull();
    segunda.resolver(null);
  });

  it("trocar o tipo apaga o vínculo, inclusive o que ainda está a caminho", async () => {
    const { promessa, resolver } = promessaManual();
    const vinculo = criarVinculoDaEscolha(() => promessa);
    const pronto = vinculo.escolher({ titulo: "Vinland Saga" }, "manga");
    vinculo.esquecer();
    resolver("m-manga");
    await pronto;
    expect(vinculo.midiaId).toBeNull();

    const outro = criarVinculoDaEscolha(async () => "m-2");
    await outro.escolher({ titulo: "X" }, "manga");
    outro.esquecer();
    expect(outro.midiaId).toBeNull();
  });

  it("a falha do vinculador não escapa", async () => {
    const vinculo = criarVinculoDaEscolha(async () => {
      throw new Error("sem rede");
    });
    await expect(vinculo.escolher({ titulo: "X" }, "manga")).resolves.toBeUndefined();
    expect(vinculo.midiaId).toBeNull();
  });
});
