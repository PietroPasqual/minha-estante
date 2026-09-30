import { describe, it, expect } from "vitest";
import { obraEmLeitura, posicaoEmTexto } from "./lendoAgora";
import { TAG_ARQUIVO } from "./arquivo";

// ---------- a obra do "Lendo agora" ----------
// Duas fontes e uma ordem: o que a pessoa escolheu à mão vence o que o
// app deduz, e a dedução prefere a leitura marcada ao `updated_at`.
//
// Os casos daqui são os que a tela pode receber de verdade: a escolha
// que APAGARAM, a que ARQUIVARAM, a estante sem nada em leitura, e a
// pessoa que nunca marcou capítulo nenhum.

const obra = (id, extra = {}) => ({
  id,
  name: id,
  status: "lendo",
  tipo: "manga",
  chapter: 1,
  updated_at: "2026-01-01T00:00:00Z",
  ...extra,
});

describe("obraEmLeitura: a escolha manual vence", () => {
  const a = obra("a", { updated_at: "2026-09-01T00:00:00Z" });
  const b = obra("b", { updated_at: "2026-01-01T00:00:00Z" });

  it("devolve a escolhida mesmo quando outra é mais recente", () => {
    expect(obraEmLeitura([a, b], [], "b").id).toBe("b");
  });

  // A FK `on delete set null` zera a coluna quando a obra some do banco,
  // mas a tela pode estar com a lista velha na mão — e o app não pode
  // desenhar um bloco vazio por causa disso.
  it("obra apagada cai na automática", () => {
    expect(obraEmLeitura([a, b], [], "sumiu").id).toBe("a");
  });

  // Arquivar NÃO apaga, então a FK não ajuda aqui: quem arquivou desfez
  // a escolha, e continuar mostrando seria o app afirmando o contrário.
  it("obra arquivada cai na automática", () => {
    const arquivada = obra("b", { tags: [TAG_ARQUIVO] });
    expect(obraEmLeitura([a, arquivada], [], "b").id).toBe("a");
  });
});

describe("obraEmLeitura: a regra automática", () => {
  it("prefere a leitura marcada mais recente", () => {
    const a = obra("a", { updated_at: "2026-09-10T00:00:00Z" });
    const b = obra("b", { updated_at: "2026-01-01T00:00:00Z" });
    const leituras = [{ obra_id: "b", created_at: "2026-09-16T10:00:00Z" }];
    expect(obraEmLeitura([a, b], leituras, null).id).toBe("b");
  });

  // Editar a nota, trocar a capa ou renomear mexe no `updated_at` e nada
  // disso é ler — por isso ele é o ÚLTIMO recurso, e não o primeiro.
  it("sem leitura nenhuma, cai no updated_at de quem está em `lendo`", () => {
    const a = obra("a", { updated_at: "2026-09-10T00:00:00Z" });
    const b = obra("b", { updated_at: "2026-09-15T00:00:00Z" });
    expect(obraEmLeitura([a, b], [], null).id).toBe("b");
  });

  it("ignora leitura de obra arquivada", () => {
    const a = obra("a");
    const arq = obra("b", { tags: [TAG_ARQUIVO] });
    const leituras = [{ obra_id: "b", created_at: "2026-09-16T10:00:00Z" }];
    expect(obraEmLeitura([a, arq], leituras, null).id).toBe("a");
  });

  it("nada em leitura devolve null", () => {
    const parada = obra("a", { status: "pausado" });
    expect(obraEmLeitura([parada], [], null)).toBe(null);
  });

  it("estante vazia devolve null", () => {
    expect(obraEmLeitura([], [], null)).toBe(null);
    expect(obraEmLeitura(null, null, null)).toBe(null);
  });
});

describe("posicaoEmTexto: a unidade vem do tipo", () => {
  it("mangá conta em capítulo", () => {
    expect(posicaoEmTexto(obra("a", { chapter: 12, last_chapter: 48 }))).toBe("Capítulo 12 de 48");
  });

  it("sem total, só a posição", () => {
    expect(posicaoEmTexto(obra("a", { chapter: 12 }))).toBe("Capítulo 12");
  });

  it("anime com temporada", () => {
    const o = obra("a", { tipo: "anime", temporada: 2, chapter: 5, last_chapter: 12 });
    expect(posicaoEmTexto(o)).toBe("T2 · Episódio 5 de 12");
  });

  it("livro conta em página", () => {
    const o = obra("a", { tipo: "livro", chapter: 130, last_chapter: 320 });
    expect(posicaoEmTexto(o)).toBe("Página 130 de 320");
  });

  it("filme conta em minuto", () => {
    expect(posicaoEmTexto(obra("a", { tipo: "filme", chapter: 45 }))).toBe("Minuto 45");
  });

  // Quem visita não recebe `temporada` (não está no recorte da
  // `estante_do_perfil`), e a linha tem de continuar certa sem ela.
  it("anime sem temporada não inventa T", () => {
    const o = obra("a", { tipo: "anime", chapter: 5 });
    expect(posicaoEmTexto(o)).toBe("Episódio 5");
  });

  // Trocar o tipo de uma obra pode deixar `temporada` para trás; "T2 ·
  // Página 130" seria o app mostrando lixo de banco.
  it("tipo sem temporada ignora o campo", () => {
    const o = obra("a", { tipo: "livro", temporada: 2, chapter: 130 });
    expect(posicaoEmTexto(o)).toBe("Página 130");
  });

  it("obra sem capítulo nenhum sai em zero", () => {
    expect(posicaoEmTexto(obra("a", { chapter: null }))).toBe("Capítulo 0");
  });
});
