import { render } from "@testing-library/react-native";

import { ICONES_CONQUISTA, IconeDaConquista } from "@/componentes/IconesConquista";
import { ProvedorDeTema } from "@/design/tema";
import { CONQUISTAS } from "@/nucleo/conquistas";

// ---------- cada conquista tem desenho (ADR 0038) ----------
// A chave é o nome, como na web: renomear uma conquista sem trazer o ícone
// junto é o jeito de errar que este teste pega.
describe("os ícones das conquistas", () => {
  it("as 43 têm desenho, nem uma a mais, nem uma a menos", () => {
    expect(Object.keys(ICONES_CONQUISTA).sort()).toEqual(CONQUISTAS.map((c) => c.nome).sort());
  });

  it("desenham, abertas e trancadas, e o nome desconhecido cai no cadeado", () => {
    for (const nome of [...CONQUISTAS.map((c) => c.nome), "Não existe"]) {
      for (const trancada of [false, true]) {
        const { toJSON, unmount } = render(
          <ProvedorDeTema>
            <IconeDaConquista nome={nome} trancada={trancada} />
          </ProvedorDeTema>
        );
        expect(toJSON()).toBeTruthy();
        unmount();
      }
    }
  });
});
