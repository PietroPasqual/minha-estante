import { describe, it, expect, afterEach } from "vitest";
import { readFileSync, globSync } from "node:fs";
import { render, cleanup, act } from "@testing-library/react";
import { LazyMotion } from "motion/react";
import domMax from "../../lib/animacoes";
import Modal from "../Modal";

afterEach(cleanup);

// ---------- por que este arquivo existe ----------
// A Motion inteira entrava no caminho crítico (32 kB gzip, com
// `modulepreload`). Agora só o núcleo dela entra, e as features pesadas
// (`domMax`, ~28 kB) vêm por `import()` DEPOIS da primeira pintura — ver
// o LazyMotion em main.jsx e lib/animacoes.js.
//
// Isso tem dois jeitos de quebrar em SILÊNCIO, e os testes normais não
// pegam nenhum: eles renderizam sem o LazyMotion de main.jsx, então um
// `m.div` sem features vira uma <div> sem animação e tudo "passa".
describe("as animações continuam de pé com as features carregadas", () => {
  // O `initial` vira estilo inline mesmo SEM as features (a Motion
  // precisa desenhar o estado inicial de qualquer jeito) — então
  // afirmar "tem style" não prova nada. O que separa os dois casos é a
  // animação CHEGAR AO FIM: com as features o modal vai de opacity 0
  // para 1; sem elas ele fica parado no 0, ou seja, invisível.
  it("o modal sai do estado inicial e chega ao visível", async () => {
    render(
      <LazyMotion features={domMax}>
        <Modal onClose={() => {}} rotulo="Teste">
          <p>conteúdo</p>
        </Modal>
      </LazyMotion>
    );

    expect(document.querySelector(".overlay").style.opacity).toBe("0");

    await act(async () => {
      await new Promise((r) => setTimeout(r, 400));
    });

    expect(document.querySelector(".overlay").style.opacity).toBe("1");
    expect(document.querySelector(".modal").style.opacity).toBe("1");
  });
});

// O `strict` do LazyMotion (main.jsx) LANÇA se alguém usar `motion.algo`
// no lugar de `m.algo` — em produção isso seria a tela inteira em
// branco. Este teste é a rede que pega antes de chegar lá.
describe("ninguém voltou a usar `motion.` no lugar de `m.`", () => {
  it("nenhum arquivo do app desenha com o `motion` animado", () => {
    const arquivos = globSync("src/**/*.{js,jsx}").filter((a) => !a.includes("__tests__"));
    const culpados = arquivos.filter((a) => /\bmotion\.[a-z]/.test(readFileSync(a, "utf8")));
    expect(culpados).toEqual([]);
  });
});
