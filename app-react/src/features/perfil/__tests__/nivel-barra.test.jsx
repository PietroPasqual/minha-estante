import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import NivelBarra from "../NivelBarra";
import { xpParaNivel } from "../../../lib/nivel";

// ---------- O nível no cabeçalho do perfil ----------
// O que este arquivo guarda são os SILÊNCIOS, mais do que o desenho: as
// três situações em que a barra não pode aparecer são as que, aparecendo,
// mostrariam um número errado ou uma tela de derrota.

afterEach(cleanup);

// 675 XP é exatamente o nível 10 (ver a tabela do lib/nivel.js).
const NO_NIVEL_10 = { capitulos: 675 };

describe("quando desenha", () => {
  it("mostra o número do nível", () => {
    render(<NivelBarra totais={NO_NIVEL_10} />);
    expect(screen.getByText("Nível")).toBeTruthy();
    expect(screen.getByText(/\b10\b/)).toBeTruthy();
  });

  it("a barra é um progressbar com o valor lido em voz alta", () => {
    render(<NivelBarra totais={{ capitulos: 700 }} />);
    const barra = screen.getByRole("progressbar");
    // 700 está 25 XP dentro do nível 10, que custa 790 − 675 = 115.
    const dentro = 700 - xpParaNivel(10);
    const largura = xpParaNivel(11) - xpParaNivel(10);
    expect(barra.getAttribute("aria-valuenow")).toBe(String(Math.round((dentro / largura) * 100)));
    expect(barra.getAttribute("aria-valuetext")).toBe(`Nível 10, ${dentro} de ${largura} XP`);
  });

  it("diz quanto FALTA, que é a pergunta de quem olha uma barra", () => {
    render(<NivelBarra totais={{ capitulos: 700 }} />);
    const falta = xpParaNivel(11) - 700;
    expect(screen.getByText(`faltam ${falta} XP`)).toBeTruthy();
  });

  // As quatro unidades entram juntas — é o ponto da Etapa 7. Se um dia
  // alguém somar páginas como capítulos, este número muda.
  it("soma as quatro unidades, e não só capítulos", () => {
    // 100 caps + 50 eps (100) + 200 págs (10) + 240 min (20) = 230 XP,
    // que é nível 5 (200) ainda longe do 6 (280).
    render(<NivelBarra totais={{ capitulos: 100, episodios: 50, paginas: 200, minutos: 240 }} />);
    expect(screen.getByText(/\b5\b/)).toBeTruthy();
  });
});

describe("quando some, e por quê", () => {
  // ---------- o silêncio que mais importa ----------
  // `totais` nulo é "a resposta não chegou" OU "o banco ainda não tem as
  // quatro colunas". Nos dois casos o que existe é o par de totais
  // velhos, em que livro somava com mangá — desenhar a partir dele faria
  // uma página valer um capítulo.
  it("sem os quatro totais não desenha nada", () => {
    const { container } = render(<NivelBarra totais={null} />);
    expect(container.querySelector(".perfil-nivel")).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("desligado na Privacidade não desenha nada", () => {
    const { container } = render(<NivelBarra totais={NO_NIVEL_10} mostrar={false} />);
    expect(container.querySelector(".perfil-nivel")).toBeNull();
  });

  // Uma barra vazia embaixo de "Nível 1" é a tela dizendo "você não fez
  // nada" — e é a primeira coisa que alguém vê ao criar a conta.
  it("quem nunca marcou capítulo nenhum não vê barra de derrota", () => {
    const { container } = render(
      <NivelBarra totais={{ capitulos: 0, episodios: 0, paginas: 0, minutos: 0 }} />
    );
    expect(container.querySelector(".perfil-nivel")).toBeNull();
  });

  it("mas quem já leu alguma coisa vê, mesmo ainda no nível 1", () => {
    // 10 capítulos: nível 1 ainda (o 2 custa 25), porém com XP andado.
    const { container } = render(<NivelBarra totais={{ capitulos: 10 }} />);
    expect(container.querySelector(".perfil-nivel")).not.toBeNull();
    expect(screen.getByText("faltam 15 XP")).toBeTruthy();
  });
});
