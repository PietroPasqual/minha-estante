import { describe, it, expect } from "vitest";
import { segundosDeRetry, criarPorteiro } from "./limite";

const AGORA = Date.parse("2026-08-05T12:00:00Z");

describe("segundosDeRetry: os dois formatos do cabeçalho", () => {
  it("segundos vêm como número", () => {
    expect(segundosDeRetry("30", AGORA)).toBe(30);
    expect(segundosDeRetry("0", AGORA)).toBe(0);
    expect(segundosDeRetry(" 45 ", AGORA)).toBe(45);
    expect(segundosDeRetry(90, AGORA)).toBe(90);
  });

  it("data HTTP vira a diferença até lá", () => {
    expect(segundosDeRetry("Wed, 05 Aug 2026 12:00:30 GMT", AGORA)).toBe(30);
    expect(segundosDeRetry("Wed, 05 Aug 2026 12:02:00 GMT", AGORA)).toBe(120);
  });

  // Relógio do aparelho fora de hora ou resposta que demorou a chegar:
  // já passou, então é zero — nunca negativo, que viraria espera ao contrário.
  it("data no passado é zero, não negativo", () => {
    expect(segundosDeRetry("Wed, 05 Aug 2026 11:59:00 GMT", AGORA)).toBe(0);
  });

  // null é "não sei", e quem chama decide o padrão. Diferente de 0,
  // que é "pode ir agora".
  it("ausente ou impossível de ler devolve null", () => {
    expect(segundosDeRetry(null, AGORA)).toBe(null);
    expect(segundosDeRetry(undefined, AGORA)).toBe(null);
    expect(segundosDeRetry("", AGORA)).toBe(null);
    expect(segundosDeRetry("   ", AGORA)).toBe(null);
    expect(segundosDeRetry("logo", AGORA)).toBe(null);
    expect(segundosDeRetry("-5", AGORA)).toBe(null);
  });
});

describe("porteiro", () => {
  it("nasce liberado", () => {
    const p = criarPorteiro();
    expect(p.barrado(AGORA)).toBe(false);
    expect(p.espera(AGORA)).toBe(0);
  });

  it("barra pelo tempo que o cabeçalho pediu", () => {
    const p = criarPorteiro();
    expect(p.barrar("30", AGORA)).toBe(30);
    expect(p.barrado(AGORA)).toBe(true);
    expect(p.espera(AGORA)).toBe(30);
    expect(p.espera(AGORA + 20000)).toBe(10);
  });

  it("libera sozinho quando o tempo passa", () => {
    const p = criarPorteiro();
    p.barrar("30", AGORA);
    expect(p.barrado(AGORA + 29000)).toBe(true);
    expect(p.barrado(AGORA + 30000)).toBe(false);
    expect(p.espera(AGORA + 30000)).toBe(0);
  });

  it("sem cabeçalho usa a janela do AniList", () => {
    const p = criarPorteiro();
    expect(p.barrar(null, AGORA)).toBe(60);
  });

  // Um cabeçalho de 86400 (errado, ou de um serviço hostil) tiraria a
  // busca do ar por um dia, sem o usuário ter como destravar.
  it("não obedece a espera absurda", () => {
    const p = criarPorteiro();
    expect(p.barrar("86400", AGORA)).toBe(300);
    expect(p.espera(AGORA)).toBe(300);
  });

  // "Retry-After: 0" quer dizer "já pode" — mas se veio junto de um 429,
  // repetir na hora seria bater de novo na mesma porta fechada.
  it("um segundo é o mínimo depois de um 429", () => {
    const p = criarPorteiro();
    expect(p.barrar("0", AGORA)).toBe(1);
  });

  it("duas respostas seguidas não encurtam a pausa da primeira", () => {
    const p = criarPorteiro();
    p.barrar("120", AGORA);
    p.barrar("5", AGORA + 1000);
    expect(p.espera(AGORA + 1000)).toBe(119);
  });

  it("dá para destravar à mão", () => {
    const p = criarPorteiro();
    p.barrar("120", AGORA);
    p.liberar();
    expect(p.barrado(AGORA)).toBe(false);
  });

  it("o teto e o padrão são ajustáveis", () => {
    const p = criarPorteiro({ padrao: 10, teto: 20 });
    expect(p.barrar(null, AGORA)).toBe(10);
    p.liberar();
    expect(p.barrar("999", AGORA)).toBe(20);
  });
});
