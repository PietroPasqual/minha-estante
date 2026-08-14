import { describe, it, expect } from "vitest";
import { filtrar, andar, TETO } from "./paleta";

const cmd = (rotulo) => ({ tipo: "comando", id: rotulo, rotulo, executar: () => {} });
const obra = (name, id = name) => ({ id, name });

const COMANDOS = [cmd("Nova obra"), cmd("Estatísticas"), cmd("Sortear o que ler")];

describe("o que a paleta mostra", () => {
  // Abrir e ver oito obras quaisquer não ensina nada; ver o que ela SABE
  // fazer é a única chance de alguém descobrir "Sortear" sem ir ao menu.
  it("com o campo vazio, mostra os comandos e nenhuma obra", () => {
    const r = filtrar({ termo: "", obras: [obra("Berserk")], comandos: COMANDOS });
    expect(r.map((x) => x.rotulo)).toEqual(["Nova obra", "Estatísticas", "Sortear o que ler"]);
  });

  it("digitar acha obra por pedaço do nome", () => {
    const r = filtrar({ termo: "serk", obras: [obra("Berserk"), obra("Arcane")], comandos: [] });
    expect(r.map((x) => x.rotulo)).toEqual(["Berserk"]);
  });

  it("digitar acha comando pelo rótulo", () => {
    const r = filtrar({ termo: "sortear", obras: [], comandos: COMANDOS });
    expect(r.map((x) => x.rotulo)).toEqual(["Sortear o que ler"]);
  });

  // O `normalizar` do resto do app: acento, caixa e pontuação somem dos
  // dois lados. Sem isso, quem digita sem acento não acha "Estatísticas",
  // e "Re:Zero" só seria achado com os dois pontos.
  it("acento, caixa e pontuação não atrapalham", () => {
    expect(filtrar({ termo: "ESTATISTICAS", obras: [], comandos: COMANDOS })).toHaveLength(1);
    expect(
      filtrar({ termo: "rezero", obras: [obra("Re:Zero")], comandos: [] }).map((x) => x.rotulo)
    ).toEqual(["Re:Zero"]);
  });

  // Uma obra chamada "Estatísticas" não pode empurrar o comando de mesmo
  // nome para fora do teto: comando é o que a paleta faz de próprio.
  it("comando vem antes de obra", () => {
    const r = filtrar({
      termo: "estat",
      obras: [obra("Estatísticas do mangá")],
      comandos: COMANDOS,
    });
    expect(r[0].tipo).toBe("comando");
  });

  it("obra sem nome não vira linha vazia", () => {
    const r = filtrar({ termo: "a", obras: [obra(""), null, obra("Arcane")], comandos: [] });
    expect(r.map((x) => x.rotulo)).toEqual(["Arcane"]);
  });

  it("nada que bate devolve lista vazia, e não a estante inteira", () => {
    expect(filtrar({ termo: "zzzzz", obras: [obra("Berserk")], comandos: COMANDOS })).toEqual([]);
  });
});

// ---------- o teto, que é a resposta de desempenho ----------
// O dono pediu que a paleta aguente ~5.000 obras. Filtrar 5.000 textos é
// barato; desenhar 5.000 linhas a cada tecla é o que trava.
describe("uma estante de 5.000 obras", () => {
  const MUITAS = Array.from({ length: 5000 }, (_, i) => obra(`Obra ${i}`, `id-${i}`));

  it("nunca devolve mais que o teto de OBRAS", () => {
    const r = filtrar({ termo: "obra", obras: MUITAS, comandos: COMANDOS });
    expect(r.filter((x) => x.tipo === "obra")).toHaveLength(TETO);
  });

  // Os comandos são um array fixo de menos de dez, escrito à mão: capar
  // os dois juntos escondia o último deles na tela de campo vazio, que é
  // justamente a que existe para mostrar tudo o que a paleta faz.
  it("os comandos não são capados pelo teto das obras", () => {
    const muitos = Array.from({ length: TETO + 3 }, (_, i) => cmd(`Comando ${i}`));
    expect(filtrar({ termo: "", obras: MUITAS, comandos: muitos })).toHaveLength(TETO + 3);
  });

  // A saída antecipada: com um termo comum, a varredura para assim que a
  // lista enche. Sem ela, cada tecla normalizaria 5.000 nomes.
  it("termo comum não percorre a estante inteira", () => {
    let olhadas = 0;
    const espiao = MUITAS.map((o) => ({
      id: o.id,
      get name() {
        olhadas++;
        return o.name;
      },
    }));
    filtrar({ termo: "obra", obras: espiao, comandos: [] });
    // 8 resultados: dá para parar bem antes das 5.000
    expect(olhadas).toBeLessThan(100);
  });

  // O pior caso — termo que não bate em nada — percorre tudo. Continua
  // sendo UMA passada de comparação de texto, e é aqui que se vê se ela
  // saiu cara.
  it("o pior caso continua rápido", () => {
    const antes = performance.now();
    for (let i = 0; i < 10; i++) filtrar({ termo: "zzzzz", obras: MUITAS, comandos: COMANDOS });
    const porBusca = (performance.now() - antes) / 10;
    // folga larga de propósito: o que este teste pega é uma regressão de
    // ordem de grandeza (varrer duas vezes, normalizar o termo por obra),
    // não a variação da máquina que estiver rodando
    expect(porBusca).toBeLessThan(120);
  });
});

describe("andar na lista", () => {
  it("desce e sobe", () => {
    expect(andar(0, 1, 3)).toBe(1);
    expect(andar(1, -1, 3)).toBe(0);
  });

  // A lista muda de tamanho a cada tecla; sem dar a volta, a seta trava
  // na ponta e a última linha fica inalcançável pelo teclado.
  it("dá a volta nas duas pontas", () => {
    expect(andar(2, 1, 3)).toBe(0);
    expect(andar(0, -1, 3)).toBe(2);
  });

  it("lista vazia não vira índice negativo", () => {
    expect(andar(0, 1, 0)).toBe(0);
    expect(andar(3, -1, 0)).toBe(0);
  });
});
