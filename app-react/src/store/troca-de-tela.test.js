import { describe, it, expect, beforeEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

vi.mock("../services/socialService", () => ({
  registrarVisita: vi.fn(async () => {}),
}));

import { useStore } from "./useStore";

// Estado de quem estava no meio de alguma coisa na estante: cinco obras
// marcadas e uma exclusão esperando o "Confirmar?".
const noMeioDeAlgo = () => {
  useStore.setState({
    secao: "lib",
    selecionadas: ["a", "b", "c", "d", "e"],
    confirmarId: "a",
    amigoAberto: { id: "u9", nome: "Fulano" },
    amigoPerfilAberto: { id: "u9", nome: "Fulano" },
    fichaAberta: { midia_id: "m1", titulo: "Berserk" },
  });
};

const limpo = () => {
  const s = useStore.getState();
  return {
    selecionadas: s.selecionadas,
    confirmarId: s.confirmarId,
    amigoAberto: s.amigoAberto,
    amigoPerfilAberto: s.amigoPerfilAberto,
    fichaAberta: s.fichaAberta,
  };
};

const VAZIO = {
  selecionadas: [],
  confirmarId: null,
  amigoAberto: null,
  amigoPerfilAberto: null,
  fichaAberta: null,
};

beforeEach(() => {
  useStore.setState({ naoLidas: [], chatAberto: null, abaSocial: "amigos" });
});

// ---------- a seleção sobrevivia à troca de tela ----------
// Marcar cinco obras, ir ao Perfil e voltar deixava a barra de seleção
// na tela, com uma seleção que a pessoa já tinha esquecido que fez — e
// um "Arquivar" a um toque. O "Confirmar?" da exclusão tinha o mesmo
// problema em três das cinco portas.
describe("trocar de tela larga o que era da tela anterior", () => {
  const portas = [
    ["setSecao", () => useStore.getState().setSecao("perfil")],
    ["abrirPerfil", () => useStore.getState().abrirPerfil()],
    ["fecharPerfil", () => useStore.getState().fecharPerfil()],
    ["irParaSocial", () => useStore.getState().irParaSocial("grupos")],
    ["abrirChat", () => useStore.getState().abrirChat("amigo", "u2", "Beltrano")],
    ["irParaObra", () => useStore.getState().irParaObra({ id: "o1", status: "comecar" })],
    ["irParaCatalogo", () => useStore.getState().irParaCatalogo("berserk")],
  ];

  for (const [nome, trocar] of portas) {
    it(`${nome} limpa a seleção e o "Confirmar?"`, () => {
      noMeioDeAlgo();
      trocar();
      expect(limpo()).toEqual(VAZIO);
    });
  }

  // O termo digitado vai junto: é o que faz o atalho poupar a digitação
  // em vez de só trocar de tela.
  it("irParaCatalogo leva o termo para a seção da descoberta", () => {
    noMeioDeAlgo();
    useStore.getState().irParaCatalogo("  berserk  ", "anime");
    expect(useStore.getState().secao).toBe("alta");
    expect(useStore.getState().buscaCatalogo).toBe("berserk");
    expect(useStore.getState().tipoCatalogo).toBe("anime");
  });

  it("cada porta ainda leva para onde deveria", () => {
    noMeioDeAlgo();
    useStore.getState().abrirPerfil();
    expect(useStore.getState().secao).toBe("perfil");

    useStore.getState().fecharPerfil();
    expect(useStore.getState().secao).toBe("lib");

    useStore.getState().irParaSocial("grupos");
    expect(useStore.getState().secao).toBe("social");
    expect(useStore.getState().abaSocial).toBe("grupos");
  });

  // Este teste já teve um comentário errado: dizia que inverter a ordem
  // do spread fecharia a conversa. Não fecha — `chatAberto` não está no
  // reset, então a ordem não muda nada HOJE. Só apareceu ao inverter a
  // ordem de propósito e ver o teste continuar verde.
  //
  // Ele fica como conferência simples de que o reset não engoliu o que a
  // ação veio fazer. Quem guarda a ordem é o teste do `chatAberto` logo
  // abaixo, junto com a decisão que o justifica.
  it("abrirChat abre a conversa", () => {
    noMeioDeAlgo();
    useStore.getState().abrirChat("amigo", "u2", "Beltrano");
    // O `rascunho` vazio é o caso normal: só o botão de cutucar da
    // Trilha passa texto, e a caixa da conversa nasce vazia sem ele.
    expect(useStore.getState().chatAberto).toEqual({
      tipo: "amigo",
      id: "u2",
      nome: "Beltrano",
      rascunho: "",
    });
    expect(useStore.getState().abaSocial).toBe("amigos");
  });

  // A conversa aberta NÃO entra no reset: sair para o Perfil e voltar ao
  // Social com ela ainda aberta é o que se espera de uma conversa. Quem
  // a fecha é o `setAbaSocial`, que é outra pergunta.
  it("a conversa aberta sobrevive a ir e voltar", () => {
    useStore.getState().abrirChat("amigo", "u2", "Beltrano");
    useStore.getState().abrirPerfil();
    expect(useStore.getState().chatAberto).toBeTruthy();
  });
});

// ---------- o teste que existe para não haver uma SEXTA porta ----------
// O defeito não foi alguém escrever o reset errado: foi o reset ter cinco
// cópias, cada uma esquecendo uma chave diferente. Qualquer coisa mais
// esperta que ler o arquivo como texto deixaria passar exatamente o caso
// que aconteceu — alguém acrescentar uma ação nova que mexe na `secao` e
// montar o `set` à mão.
describe("toda ação que troca a seção passa pelo mesmo reset", () => {
  const fonte = readFileSync(resolve(process.cwd(), "src/store/uiSlice.js"), "utf8");

  // ---------- o detector, que já nasceu cego uma vez ----------
  // A primeira versão era `/set\(\{([^}]*\bsecao:[^}]*)\}/g` e achou 4 das
  // 5 portas. Duas falhas de uma vez:
  //
  //  - exigia `secao:` com dois-pontos, e o `setSecao` escreve a forma
  //    abreviada `{ ...AO_TROCAR_DE_TELA, secao }`;
  //  - `[^}]*` para no primeiro `}`, e o `abrirChat` tem um objeto
  //    aninhado (`chatAberto: { tipo, id, nome }`) que cortava a leitura
  //    no meio.
  //
  // Ou seja: o teste que existe para impedir que uma porta fique de fora
  // ficou ele mesmo com uma porta de fora — e só apareceu porque a
  // contagem abaixo é um número exato. Se fosse `> 1`, teria passado.
  //
  // Agora ele conta chaves de verdade em vez de adivinhar com regex.
  const corpoDoSet = (texto, inicio) => {
    let nivel = 0;
    for (let i = inicio; i < texto.length; i++) {
      if (texto[i] === "{") nivel++;
      else if (texto[i] === "}" && --nivel === 0) return texto.slice(inicio, i + 1);
    }
    return "";
  };

  const trocas = [];
  for (const m of fonte.matchAll(/set\(\s*\{/g)) {
    const corpo = corpoDoSet(fonte, m.index + m[0].length - 1);
    // `\bsecao\b` e não `secao:`: pega a forma abreviada também
    if (/\bsecao\b/.test(corpo)) trocas.push(corpo);
  }

  // Sete desde que a descoberta ganhou duas portas próprias: o "Abrir na
  // minha estante" volta para a estante COM uma obra, e o "Buscar no
  // catálogo" da busca da estante vai para "Em alta" COM um termo. As
  // duas também precisam largar o que era da tela anterior.
  it("são exatamente 7 portas que mudam a seção", () => {
    expect(trocas).toHaveLength(7);
  });

  it("todas espalham AO_TROCAR_DE_TELA", () => {
    const semReset = trocas.filter((t) => !t.includes("...AO_TROCAR_DE_TELA"));
    expect(semReset).toEqual([]);
  });

  // O reset em si: se alguém tirar uma chave dele, o esquecimento volta —
  // só que agora nas cinco portas de uma vez.
  const resetEmTexto = () => {
    const bloco = fonte.slice(fonte.indexOf("const AO_TROCAR_DE_TELA"));
    return bloco.slice(0, bloco.indexOf("};"));
  };

  it("o reset cobre a seleção, o Confirmar? e a ficha", () => {
    const corpo = resetEmTexto();
    for (const chave of [
      "selecionadas",
      "confirmarId",
      "amigoAberto",
      "amigoPerfilAberto",
      // A ficha da descoberta tem um "Abrir na minha estante" que troca
      // de seção: sem o reset, ela ficaria aberta por cima da estante
      // falando de uma lista que não está mais na tela.
      "fichaAberta",
    ]) {
      expect(corpo).toContain(chave);
    }
  });

  // ---------- e NÃO cobre a conversa ----------
  // Esta é a decisão de projeto, escrita onde dá para tropeçar nela: a
  // conversa aberta atravessa a troca de tela de propósito.
  //
  // Ela também é o que torna a ORDEM do spread inofensiva no `abrirChat`.
  // No dia em que alguém acrescentar `chatAberto` aqui, este teste cai
  // primeiro — antes de o `abrirChat` começar a abrir e fechar a conversa
  // no mesmo `set`, que é um defeito bem mais difícil de enxergar.
  it("a conversa NÃO entra no reset", () => {
    expect(resetEmTexto()).not.toContain("chatAberto");
  });
});
