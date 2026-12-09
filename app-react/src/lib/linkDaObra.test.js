import { describe, expect, it } from "vitest";
import { urlDoLink } from "./linkDaObra";

// Os mesmos casos do `urlDoLink` do app (app-mobile/src/nucleo/edicao.ts):
// o botão "Abrir em <host> ↗" aparece nas duas telas pelos mesmos links.
describe("urlDoLink", () => {
  it.each([
    ["https://mangadex.org/title/1", "https://mangadex.org/title/1"],
    ["http://exemplo.com", "http://exemplo.com"],
    ["  https://exemplo.com/a  ", "https://exemplo.com/a"],
    ["mangadex.org/title/1", "https://mangadex.org/title/1"],
    ["www.exemplo.com.br", "https://www.exemplo.com.br"],
    ["exemplo.com:8080/x", "https://exemplo.com:8080/x"],
  ])("%s abre como %s", (link, url) => {
    expect(urlDoLink(link)).toBe(url);
  });

  it.each([
    ["Netflix"],
    ["a banca da esquina"],
    [""],
    ["   "],
    [null],
    [undefined],
    ["https://"],
    ["javascript:alert(1)"],
    ["ftp://exemplo.com"],
  ])("%s não vira botão", (link) => {
    expect(urlDoLink(link)).toBeNull();
  });
});
