import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// O helper tem testes de retry e recarga. Esta guarda impede que as
// entradas voltem a ignorá-lo, como acontecia com a vista Compacto.
describe("os pedaços da estante usam a recuperação de deploy", () => {
  it.each([
    ["src/App.jsx", "ObraForm", "./features/estante/ObraForm"],
    ["src/features/estante/Estante.jsx", "Compacto", "./Compacto"],
  ])("%s adia %s com retry", (arquivo, componente, caminho) => {
    const fonte = readFileSync(arquivo, "utf8");
    expect(fonte).toContain(`const ${componente} = lazy(() => adiar(() => import("${caminho}")));`);
    expect(fonte).not.toContain(`import ${componente} from`);
  });
});
