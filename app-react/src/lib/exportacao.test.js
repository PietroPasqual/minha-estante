import { describe, expect, it } from "vitest";
import { FONTES, arquivosEnviados, montarCompleto, nomeDoArquivo } from "./exportacao";

// ---------- "exportar estante" não era "exportar meus dados" ----------
// A única exportação que existia levava as obras. Perfil, anotações,
// leituras, coleções, amizades, seguidores, mensagens, publicações,
// denúncias e o que foi enviado ao Storage não saíam de jeito nenhum: a
// pessoa não tinha como levar embora nem como conferir o que o app
// guarda dela.

describe("o manifesto cobre o que a auditoria pediu", () => {
  const tabelas = FONTES.map((f) => f.tabela);

  it.each([
    ["perfil", "perfis"],
    ["obras", "obras"],
    ["anotações", "obras_notas"],
    ["leituras", "leituras"],
    ["coleções", "colecoes"],
    ["amigos", "amizades"],
    ["seguidores", "seguidores"],
    ["mensagens", "mensagens"],
    ["configurações", "metas"],
    ["denúncias feitas", "denuncias"],
  ])("%s sai na exportação completa", (_nome, tabela) => {
    expect(tabelas).toContain(tabela);
  });

  it("cada chave aparece uma vez só", () => {
    const chaves = FONTES.map((f) => f.chave);
    expect(new Set(chaves).size).toBe(chaves.length);
  });

  // Filtrar por uma coluna que a tabela não tem devolve vazio EM
  // SILÊNCIO — o pior resultado possível numa exportação.
  it("nenhuma fonte filtra por `por` e `ou` ao mesmo tempo", () => {
    for (const f of FONTES) expect(!!(f.por && f.ou), f.chave).toBe(false);
  });

  // Amizade e seguir têm dois lados, e os dois são dado desta pessoa.
  it.each(["amizades", "seguidores", "mensagens"])("%s sai dos dois lados", (tabela) => {
    const f = FONTES.find((x) => x.tabela === tabela);
    expect(f.ou, `${tabela} só traria metade`).toHaveLength(2);
  });

  // A RLS de grupo é por participação: filtrar por `user_id` numa tabela
  // que não tem essa coluna devolveria vazio.
  it.each(["grupos", "grupo_membros", "grupo_mensagens", "denuncias"])(
    "%s confia na política, sem filtro próprio",
    (tabela) => {
      const f = FONTES.find((x) => x.tabela === tabela);
      expect(f.por).toBeUndefined();
      expect(f.ou).toBeUndefined();
    }
  );
});

describe("as referências aos arquivos enviados", () => {
  const doStorage = (n) => `https://x.supabase.co/storage/v1/object/public/capas/u1/${n}.jpg`;

  it("junta avatar, capa e imagem de comentário", () => {
    const r = arquivosEnviados({
      perfil: [{ avatar_url: doStorage("avatar") }],
      obras: [{ cover_url: doStorage("capa") }],
      comentarios: [{ imagem_url: doStorage("post") }],
    });
    expect(r).toHaveLength(3);
  });

  // Capa vinda de catálogo externo não é arquivo desta pessoa: listá-la
  // como "seu arquivo enviado" seria mentira, e ela não some se a conta
  // for apagada.
  it("ignora URL que não é do Storage", () => {
    const r = arquivosEnviados({
      obras: [{ cover_url: "https://uploads.mangadex.org/covers/x.jpg" }, { cover_url: null }],
    });
    expect(r).toEqual([]);
  });

  it("não repete o mesmo arquivo", () => {
    const url = doStorage("mesma");
    expect(arquivosEnviados({ obras: [{ cover_url: url }, { cover_url: url }] })).toHaveLength(1);
  });

  it("sem nada, devolve lista vazia em vez de estourar", () => {
    expect(arquivosEnviados()).toEqual([]);
    expect(arquivosEnviados({ obras: null })).toEqual([]);
  });
});

describe("o arquivo montado", () => {
  const quando = new Date("2026-08-27T15:04:05Z");

  it("diz quantas linhas de cada coisa", () => {
    const a = montarCompleto({ dados: { obras: [1, 2, 3], mensagens: [] }, quando });
    expect(a.contagem).toEqual({ obras: 3, mensagens: 0 });
  });

  it("sem erro nenhum, é declarado completo", () => {
    const a = montarCompleto({ dados: { obras: [] }, quando });
    expect(a.completo).toBe(true);
    expect(a).not.toHaveProperty("incompleto");
  });

  // Uma tabela que o servidor recusou tem de APARECER: senão a pessoa
  // guarda um arquivo achando que ele tem tudo. É a mesma ausência
  // silenciosa que fazia a importação mentir.
  it("com uma tabela faltando, diz qual e por quê", () => {
    const a = montarCompleto({
      dados: { obras: [1], mensagens: [] },
      erros: [{ o_que: "mensagens", motivo: "o servidor recusou a leitura" }],
      quando,
    });
    expect(a.completo).toBe(false);
    expect(a.incompleto).toEqual([{ o_que: "mensagens", motivo: "o servidor recusou a leitura" }]);
  });

  // Quem abrir isto daqui a um ano precisa saber que não é um backup
  // restaurável — e a tela onde estava escrito já terá sumido.
  it("o aviso de que não é restaurável vai DENTRO do arquivo", () => {
    const a = montarCompleto({ dados: {}, quando });
    expect(a.aviso).toMatch(/não é.*restaurável/i);
    expect(a.aviso).toMatch(/Exportar estante/);
    expect(a.tipo).toBe("dados-completos");
  });

  it("o nome do arquivo leva a data", () => {
    expect(nomeDoArquivo(quando)).toBe("estanty-meus-dados-2026-08-27.json");
  });
});
