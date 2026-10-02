import {
  CAMPOS_DA_OBRA,
  NadaParaExportar,
  TAMANHO_MAX,
  VERSAO,
  montarBackup,
  nomeDoBackup,
  obraParaBackup,
  textoDoBackup,
} from "@/nucleo/backup";
import vetores from "@/nucleo/vetores/backup.json";
import { juntarNotas, peneirarObras } from "@/recursos/estante/baixar";

// ---------- o arquivo de backup, contra a web (ADR 0007 e 0042) ----------
const AGORA = Date.parse("2026-10-02T15:00:00.000Z");

// O caminho do app: a obra desce do servidor (peneirar + juntar as notas)
// e sai para o arquivo. Tem de sair o mesmo `limparObra` da web.
function peloApp(linha: Record<string, unknown>) {
  const [obra] = juntarNotas(peneirarObras([linha], AGORA), [
    { obra_id: linha.id, texto: linha.notes, publica: linha.notes_publica },
  ]);
  if (!obra) throw new Error("a obra do vetor não desceu");
  return obraParaBackup(obra);
}

describe("as regras", () => {
  it("os mesmos campos, na mesma ordem, a mesma versão e o mesmo limite", () => {
    expect([...CAMPOS_DA_OBRA]).toEqual(vetores.CAMPOS_DA_OBRA);
    expect(VERSAO).toBe(vetores.VERSAO);
    expect(TAMANHO_MAX).toBe(vetores.TAMANHO_MAX);
  });

  it.each(vetores.obras.map((c) => [c.obra.name, c] as const))(
    "%s sai do aparelho como sai da web",
    (_n, caso) => {
      const saida = peloApp(caso.obra);
      expect(saida).toEqual(caso.limpa);
      // e na mesma ordem de campos
      expect(Object.keys(saida)).toEqual(Object.keys(caso.limpa));
    }
  );

  it("a marca de publicar não viaja: reimportada, a anotação nasce privada", () => {
    const publicada = vetores.obras.find((c) => c.obra.notes_publica)?.obra;
    expect(publicada).toBeTruthy();
    const saida = peloApp(publicada as Record<string, unknown>);
    expect(saida).not.toHaveProperty("notes_publica");
    expect(saida.notes).toBe("lida no ônibus");
  });
});

describe("o arquivo", () => {
  const obras = vetores.obras.map((c) => {
    const [o] = juntarNotas(peneirarObras([c.obra], AGORA), []);
    return o as NonNullable<typeof o>;
  });

  it("o envelope da web, com o total e a hora", () => {
    const b = montarBackup(obras, new Date(AGORA));
    expect(Object.keys(b)).toEqual(["app", "versao", "exportado_em", "total", "obras"]);
    expect(b).toMatchObject({
      app: "Estanty",
      versao: 1,
      exportado_em: "2026-10-02T15:00:00.000Z",
      total: 5,
    });
    expect(b.obras).toHaveLength(5);
  });

  it("indentado como o da web, e volta igual", () => {
    const b = montarBackup(obras, new Date(AGORA));
    const texto = textoDoBackup(b);
    expect(texto.split("\n")[1]).toBe('  "app": "Estanty",');
    expect(JSON.parse(texto)).toEqual(b);
  });

  it("estante vazia não vira arquivo", () => {
    expect(() => montarBackup([], new Date(AGORA))).toThrow(NadaParaExportar);
    expect(() => montarBackup([], new Date(AGORA))).toThrow("Nada para exportar ainda.");
  });

  it("o nome do arquivo é o da web, com a data em UTC", () => {
    expect(nomeDoBackup(new Date("2026-10-02T23:30:00-03:00"))).toBe("estanty-2026-10-03.json");
    expect(nomeDoBackup(new Date(AGORA))).toBe("estanty-2026-10-02.json");
  });
});
