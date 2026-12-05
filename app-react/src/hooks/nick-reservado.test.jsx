import { describe, it, expect, vi } from "vitest";
import { renderHook } from "@testing-library/react";

vi.mock("../services/perfilService", () => ({ nickDisponivel: vi.fn(async () => true) }));

import { nickDisponivel } from "../services/perfilService";
import {
  classeDoAvisoNick,
  textoDoAvisoNick,
  useDisponibilidadeNick,
} from "./useDisponibilidadeNick";

// ---------- o @nick que é endereço do site ----------
// Ele vira o link do perfil (estanty.com.br/<nick>), e alguns endereços
// são do site (ver lib/perfilPorEndereco.js). O aviso aparece enquanto se
// digita, como o de "já está em uso", e sem gastar uma ida ao banco.
describe("@nick reservado", () => {
  it("é avisado na hora, em vermelho, sem perguntar ao banco", () => {
    const { result } = renderHook(() => useDisponibilidadeNick("suporte"));
    expect(result.current).toBe("reservado");
    expect(classeDoAvisoNick("reservado")).toBe("err");
    expect(textoDoAvisoNick("reservado", "suporte")).toBe(
      "@suporte é um endereço do site — escolha outro."
    );
    expect(nickDisponivel).not.toHaveBeenCalled();
  });

  // Quem já tem um destes @nicks (de antes da lista) abre Configurações e
  // vê o próprio @: ele não é "reservado" para quem já o tem.
  it("o @nick que a pessoa já tem não acusa nada", () => {
    const { result } = renderHook(() => useDisponibilidadeNick("blog", { atual: "blog" }));
    expect(result.current).toBeNull();
  });
});
