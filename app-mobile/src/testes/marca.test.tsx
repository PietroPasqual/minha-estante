import { render, screen } from "@testing-library/react-native";

import { AvisoConfig } from "@/componentes/AvisoConfig";
import { Marca } from "@/componentes/Marca";
import { ProvedorDeTema } from "@/design/tema";
import { PROPORCOES_DA_PILHA } from "@/design/tokens";

const comTema = (no: React.ReactElement) => render(<ProvedorDeTema>{no}</ProvedorDeTema>);

describe("Marca", () => {
  it("anuncia só o nome, e não as três barras", () => {
    comTema(<Marca />);
    expect(screen.getByLabelText("Estanty")).toBeTruthy();
  });

  it("a barra do meio guarda a proporção do ícone", () => {
    expect(PROPORCOES_DA_PILHA.larguraDaBarraDoMeio).toBeCloseTo(0.78, 2);
  });
});

describe("AvisoConfig", () => {
  it("nomeia cada variável ausente em vez de dizer só que falhou", () => {
    comTema(
      <AvisoConfig
        config={{
          ok: false,
          faltando: ["EXPO_PUBLIC_SUPABASE_ANON_KEY"],
          invalidas: ["EXPO_PUBLIC_SUPABASE_URL"],
        }}
      />
    );

    expect(screen.getByText("EXPO_PUBLIC_SUPABASE_ANON_KEY")).toBeTruthy();
    expect(screen.getByText("EXPO_PUBLIC_SUPABASE_URL")).toBeTruthy();
    expect(screen.getByText("não definida")).toBeTruthy();
    expect(screen.getByText("com valor inválido")).toBeTruthy();
  });

  it("diz que nada foi perdido — a falha é de build, não de dado", () => {
    comTema(<AvisoConfig config={{ ok: false, faltando: [], invalidas: [] }} />);
    expect(screen.getByText(/Nada foi perdido/)).toBeTruthy();
  });
});
