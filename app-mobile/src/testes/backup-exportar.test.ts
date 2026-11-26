import { NadaParaExportar, type ObraDoBackup } from "@/nucleo/backup";
import {
  exportarEstante,
  fraseDaExportacao,
  fraseDaFalhaDaExportacao,
} from "@/recursos/backup/exportar";

// ---------- exportar a estante (Passo 12f, ADR 0042) ----------
const obra = (name: string, campos: Partial<ObraDoBackup> = {}): ObraDoBackup => ({
  name,
  link: null,
  chapter: 0,
  status: "lendo",
  favorite: false,
  rating: null,
  coverUrl: null,
  tags: [],
  lastChapter: null,
  primeiroCapitulo: null,
  serie: null,
  pubStatus: null,
  tipo: "manga",
  temporada: null,
  volumes: [],
  releituras: [],
  finalizacoes: [],
  resenha: null,
  resenhaSpoiler: false,
  nota: null,
  ...campos,
});

const AGORA = new Date("2026-10-02T15:00:00.000Z");

function pecas(entrega: "salvo" | "cancelado" = "salvo", obras = [obra("A"), obra("B")]) {
  return {
    obras: jest.fn(async () => obras),
    entregar: jest.fn(async (_nome: string, _texto: string) => entrega),
    marcarBackup: jest.fn(async () => {}),
    agora: () => AGORA,
  };
}

it("monta o arquivo da web com a estante inteira e o entrega com o nome da web", async () => {
  const p = pecas("salvo", [obra("A", { tags: ["_arquivada"], nota: "privada" }), obra("B")]);
  expect(await exportarEstante(p)).toEqual({ entrega: "salvo", total: 2 });
  const [nome, texto] = p.entregar.mock.calls[0] as [string, string];
  expect(nome).toBe("estanty-2026-10-02.json");
  const arquivo = JSON.parse(texto) as {
    total: number;
    obras: { tags: string[]; notes: string }[];
  };
  expect(arquivo).toMatchObject({ app: "Estanty", versao: 1, total: 2 });
  expect(arquivo.obras[0]).toMatchObject({ tags: ["_arquivada"], notes: "privada" });
});

it("a Precavido só abre quando o arquivo foi salvo", async () => {
  const salvo = pecas("salvo");
  await exportarEstante(salvo);
  expect(salvo.marcarBackup).toHaveBeenCalledTimes(1);
  const desistiu = pecas("cancelado");
  expect(await exportarEstante(desistiu)).toEqual({ entrega: "cancelado", total: 2 });
  expect(desistiu.marcarBackup).not.toHaveBeenCalled();
});

it("estante vazia não abre o seletor", async () => {
  const p = pecas("salvo", []);
  await expect(exportarEstante(p)).rejects.toBeInstanceOf(NadaParaExportar);
  expect(p.entregar).not.toHaveBeenCalled();
  expect(p.marcarBackup).not.toHaveBeenCalled();
});

it("a falha da entrega sobe, e a Precavido fica fechada", async () => {
  const p = pecas();
  p.entregar.mockRejectedValueOnce(new Error("disco cheio"));
  await expect(exportarEstante(p)).rejects.toThrow("disco cheio");
  expect(p.marcarBackup).not.toHaveBeenCalled();
});

it("sem relógio dado, a hora de agora", async () => {
  const p = { ...pecas(), agora: undefined };
  await exportarEstante(p);
  const [nome] = p.entregar.mock.calls[0] as [string, string];
  expect(nome).toMatch(/^estanty-\d{4}-\d{2}-\d{2}\.json$/);
});

describe("o que a tela diz", () => {
  it("salvo, uma ou várias; cancelado; vazio; falha", () => {
    expect(fraseDaExportacao({ entrega: "salvo", total: 1 })).toBe("Exportada 1 obra.");
    expect(fraseDaExportacao({ entrega: "salvo", total: 3 })).toBe("Exportadas 3 obras.");
    expect(fraseDaExportacao({ entrega: "cancelado", total: 3 })).toBe(
      "Nada foi salvo: o arquivo não saiu do aparelho."
    );
    expect(fraseDaFalhaDaExportacao(new NadaParaExportar())).toBe("Nada para exportar ainda.");
    expect(fraseDaFalhaDaExportacao(new Error("x"))).toBe(
      "Não deu para exportar agora. Nada foi salvo."
    );
  });
});
