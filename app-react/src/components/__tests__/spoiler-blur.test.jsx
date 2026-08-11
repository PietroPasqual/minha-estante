import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import SpoilerBlur from "../SpoilerBlur";

afterEach(cleanup);

describe("SpoilerBlur", () => {
  it("começa escondido, com o aviso visível", () => {
    render(<SpoilerBlur>Frodo destrói o anel.</SpoilerBlur>);
    expect(screen.getByText(/Contém spoiler/i)).toBeTruthy();
    expect(screen.getByRole("button")).toBeTruthy();
  });

  it("um toque revela o texto", () => {
    render(<SpoilerBlur>Frodo destrói o anel.</SpoilerBlur>);
    fireEvent.click(screen.getByRole("button"));
    expect(screen.getByText("Frodo destrói o anel.")).toBeTruthy();
    expect(screen.queryByText(/Contém spoiler/i)).toBeNull();
    // revelado, o texto não é mais um botão
    expect(screen.queryByRole("button")).toBeNull();
  });
});
