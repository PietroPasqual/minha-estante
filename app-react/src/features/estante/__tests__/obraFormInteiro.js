import { screen, fireEvent } from "@testing-library/react";

// Obra nova em branco começa pela busca no catálogo, com os campos
// manuais atrás de "Preencher à mão" (ver ObraForm.jsx). Os testes que
// existem para ESSES campos abrem o formulário inteiro por aqui — o mesmo
// toque que a pessoa daria.
export function inteiro(resultado) {
  const botao = screen.queryByRole("button", { name: "Preencher à mão" });
  if (botao) fireEvent.click(botao);
  return resultado;
}
