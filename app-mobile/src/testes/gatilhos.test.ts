import {
  ESPACAMENTO_MINIMO_MS,
  GATILHOS,
  criarPorteiro,
  deveSincronizar,
  gatilhoDoEstado,
  valeTentar,
  type Ambiente,
  type Gatilho,
} from "@/sync/gatilhos";

const pronto: Ambiente = { temRede: true, emPrimeiroPlano: true, temSessao: true };

describe("valeTentar", () => {
  it.each(GATILHOS)("sem sessão, %s não tenta", (gatilho) => {
    expect(valeTentar(gatilho, { ...pronto, temSessao: false })).toBe(false);
  });

  it.each(GATILHOS)("sem rede, %s não tenta", (gatilho) => {
    expect(valeTentar(gatilho, { ...pronto, temRede: false })).toBe(false);
  });

  it("em segundo plano, o gatilho de primeiro plano não tenta", () => {
    expect(valeTentar("primeiro-plano", { ...pronto, emPrimeiroPlano: false })).toBe(false);
  });

  it("o gatilho de segundo plano existe justamente para isso", () => {
    expect(valeTentar("segundo-plano", { ...pronto, emPrimeiroPlano: false })).toBe(true);
  });

  it("o manual vale mesmo com o app indo para trás", () => {
    expect(valeTentar("manual", { ...pronto, emPrimeiroPlano: false })).toBe(true);
  });
});

// ---------- por que não tentar sem rede ----------
// Uma rodada sem rede é uma rodada inteira de falhas, e cada falha gasta
// uma tentativa do backoff. Sete delas e a operação vai para a quarentena
// sem nunca ter chegado perto do servidor — a pessoa perde a alteração por
// causa de um metrô, não de um defeito.
describe("o porteiro do espaçamento", () => {
  let relogio = 0;
  const porteiro = () => criarPorteiro(() => relogio);

  beforeEach(() => {
    relogio = 1_000_000;
  });

  it("o primeiro disparo sempre passa", () => {
    expect(porteiro().permite("rede-voltou")).toBe(true);
  });

  it("a rede piscando não dispara três vezes", () => {
    const p = porteiro();
    expect(p.permite("rede-voltou")).toBe(true);
    relogio += 500;
    expect(p.permite("rede-voltou")).toBe(false);
    relogio += 500;
    expect(p.permite("rede-voltou")).toBe(false);
  });

  it("passado o espaçamento, volta a passar", () => {
    const p = porteiro();
    p.permite("rede-voltou");
    relogio += ESPACAMENTO_MINIMO_MS + 1;
    expect(p.permite("primeiro-plano")).toBe(true);
  });

  it("o manual NUNCA é engolido — a tela tem de reagir ao toque", () => {
    const p = porteiro();
    p.permite("rede-voltou");
    expect(p.permite("manual")).toBe(true);
    expect(p.permite("manual")).toBe(true);
  });

  it("o manual reinicia a janela para os automáticos", () => {
    const p = porteiro();
    p.permite("manual");
    expect(p.permite("rede-voltou")).toBe(false);
  });

  it("esquecer solta a janela — é o que a troca de conta usa", () => {
    const p = porteiro();
    p.permite("rede-voltou");
    p.esquecer();
    expect(p.permite("rede-voltou")).toBe(true);
  });
});

describe("deveSincronizar", () => {
  let relogio = 1_000_000;
  const porteiro = () => criarPorteiro(() => relogio);

  it("diz sim quando tudo está no lugar", () => {
    expect(deveSincronizar("primeiro-plano", pronto, porteiro())).toEqual({ sim: true });
  });

  it("nomeia o motivo de não, em vez de só recusar", () => {
    expect(deveSincronizar("manual", { ...pronto, temSessao: false }, porteiro())).toEqual({
      sim: false,
      porque: "sem-sessao",
    });
    expect(deveSincronizar("manual", { ...pronto, temRede: false }, porteiro())).toEqual({
      sim: false,
      porque: "sem-rede",
    });
  });

  it("a falta de sessão é dita antes da falta de rede — é a mais decisiva", () => {
    const r = deveSincronizar(
      "manual",
      { temSessao: false, temRede: false, emPrimeiroPlano: true },
      porteiro()
    );
    expect(r.porque).toBe("sem-sessao");
  });

  it("dois disparos juntos: o segundo diz por que não foi", () => {
    const p = porteiro();
    deveSincronizar("rede-voltou", pronto, p);
    expect(deveSincronizar("rede-voltou", pronto, p)).toEqual({
      sim: false,
      porque: "muito-junto",
    });
  });

  it("os cinco gatilhos do prompt estão todos declarados", () => {
    const esperados: Gatilho[] = [
      "sessao-restaurada",
      "rede-voltou",
      "primeiro-plano",
      "manual",
      "segundo-plano",
    ];
    expect([...GATILHOS].sort()).toEqual([...esperados].sort());
  });
});

// ---------- ir para trás também sobe ----------
// Antes só o "active" disparava: o que a pessoa mudou e deixou para trás
// esperava a próxima abertura do app para chegar ao site.
describe("o estado do app como gatilho", () => {
  it("voltar à frente é o primeiro plano; ir para trás é o segundo plano", () => {
    expect(gatilhoDoEstado("active")).toBe("primeiro-plano");
    expect(gatilhoDoEstado("background")).toBe("segundo-plano");
  });

  it("o inactive não dispara nada", () => {
    expect(gatilhoDoEstado("inactive")).toBeNull();
  });

  it("o segundo plano sincroniza mesmo com o app fora da frente", () => {
    const porteiro = criarPorteiro(() => 0);
    const atras = { ...pronto, emPrimeiroPlano: false };
    expect(deveSincronizar("segundo-plano", atras, porteiro)).toEqual({ sim: true });
  });
});
