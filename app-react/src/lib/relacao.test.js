import { describe, it, expect } from "vitest";
import {
  relacaoCom,
  podeVerPerfil,
  podeVerFeed,
  podeVerEstante,
  acaoDeSeguir,
  visibilidadeDe,
  VISIBILIDADES,
  VISIBILIDADE_PADRAO,
  estanteVisivelDe,
  ESTANTES,
  ESTANTE_PADRAO,
} from "./relacao";

const EU = "eu";
const OUTRO = "outro";

const rel = (p = {}) => ({
  euMesmo: false,
  amigo: false,
  pendente: false,
  euSigo: false,
  ...p,
});

describe("ler a relação a partir do que o store tem", () => {
  it("amizade aceita, nos dois sentidos", () => {
    const aceita = [{ de: OUTRO, para: EU, status: "aceita" }];
    expect(relacaoCom(EU, OUTRO, { amizades: aceita }).amigo).toBe(true);
    expect(
      relacaoCom(EU, OUTRO, { amizades: [{ de: EU, para: OUTRO, status: "aceita" }] }).amigo
    ).toBe(true);
  });

  it("convite parado é pendente, não amizade", () => {
    const r = relacaoCom(EU, OUTRO, { amizades: [{ de: EU, para: OUTRO, status: "pendente" }] });
    expect(r.amigo).toBe(false);
    expect(r.pendente).toBe(true);
  });

  it("amizade de terceiros não conta", () => {
    const r = relacaoCom(EU, OUTRO, {
      amizades: [{ de: "alguem", para: "outroAlguem", status: "aceita" }],
    });
    expect(r.amigo).toBe(false);
    expect(r.pendente).toBe(false);
  });

  it("seguir aceita Set ou array", () => {
    expect(relacaoCom(EU, OUTRO, { seguindo: new Set([OUTRO]) }).euSigo).toBe(true);
    expect(relacaoCom(EU, OUTRO, { seguindo: [OUTRO] }).euSigo).toBe(true);
    expect(relacaoCom(EU, OUTRO, { seguindo: ["mais alguem"] }).euSigo).toBe(false);
  });

  it("eu comigo mesmo", () => {
    expect(relacaoCom(EU, EU, {}).euMesmo).toBe(true);
    expect(relacaoCom(EU, OUTRO, {}).euMesmo).toBe(false);
    // sem sessão, ninguém é "eu mesmo"
    expect(relacaoCom(null, null, {}).euMesmo).toBe(false);
  });

  it("aguenta store vazio", () => {
    expect(relacaoCom(EU, OUTRO)).toEqual(rel());
    expect(relacaoCom(EU, OUTRO, {})).toEqual(rel());
  });
});

describe("visibilidade sem a coluna cai no padrão", () => {
  it("os três estados são os do CHECK do banco", () => {
    expect(VISIBILIDADES).toEqual(["privado", "amigos", "publico"]);
  });

  // ---------- o padrão é "amigos", e o número importa ----------
  // Este arquivo é o espelho da RLS. O padrão já foi "amigos", virou
  // "publico" (visibilidade-publica-padrao.sql, que subiu junto quem
  // nunca mexeu nisso) e voltou para "amigos" quando o passo 2 do
  // feed-desligado.sql foi rodado — ele desce de volta todo mundo que
  // estava em "publico".
  //
  // A asserção é do VALOR, e não de `VISIBILIDADE_PADRAO` contra si
  // mesmo: escrita assim, ela passaria com qualquer valor, e é
  // justamente uma troca silenciosa deste que faz o app discordar do
  // banco. Discordar aqui significa conta nova nascendo aberta no app e
  // fechada no servidor.
  it("o padrão é 'amigos' — a conta nasce fechada", () => {
    expect(VISIBILIDADE_PADRAO).toBe("amigos");
  });

  it("perfil sem a coluna, nulo, ou com lixo, cai no padrão", () => {
    for (const p of [null, {}, { visibilidade: null }, { visibilidade: "aberto" }]) {
      expect(visibilidadeDe(p)).toBe(VISIBILIDADE_PADRAO);
    }
  });

  it("e uma visibilidade válida é respeitada", () => {
    for (const v of VISIBILIDADES) {
      expect(visibilidadeDe({ visibilidade: v })).toBe(v);
    }
  });
});

// ---------- os dois níveis ----------
// A linha que separa "seguir" de "amizade", e que existe para seguir
// não virar um jeito de contornar a política "amigos veem obras".
describe("seguir continua não abrindo a estante", () => {
  it("no padrão, seguir não abre — é a linha entre os dois níveis", () => {
    expect(podeVerEstante(rel({ euSigo: true }))).toBe(false);
    expect(podeVerEstante(rel({ euSigo: true }), "amigos")).toBe(false);
  });

  it("quando abre para quem só segue, quem abriu foi o EIXO, não o seguir", () => {
    // O mesmo `publico` abre para o estranho que nem segue: o que
    // decidiu foi `estante_visivel`, e seguir não somou nada.
    expect(podeVerEstante(rel({ euSigo: true }), "publico")).toBe(true);
    expect(podeVerEstante(rel(), "publico")).toBe(true);
  });

  it("amigo abre; eu mesmo também", () => {
    expect(podeVerEstante(rel({ amigo: true }))).toBe(true);
    expect(podeVerEstante(rel({ euMesmo: true }))).toBe(true);
  });

  it("convite parado não abre", () => {
    expect(podeVerEstante(rel({ pendente: true }))).toBe(false);
  });
});

// ---------- o segundo eixo, os nove cruzamentos ----------
// 3 relações x 3 valores. A tabela inteira, escrita à mão, porque é
// justamente aqui que uma regra de privacidade erra sem ninguém ver: um
// `true` a mais numa célula não quebra tela nenhuma.
describe("estante_visivel x relação: os nove cruzamentos", () => {
  const ESTRANHO = rel();
  const SEGUIDOR = rel({ euSigo: true });
  const AMIGO = rel({ amigo: true });

  // prettier-ignore
  const TABELA = [
    // relação      privado  amigos  publico
    ["estranho", ESTRANHO, false,   false,  true],
    ["seguidor", SEGUIDOR, false,   false,  true],
    ["amigo",    AMIGO,    false,   true,   true],
  ];

  for (const [nome, relacao, comPrivado, comAmigos, comPublico] of TABELA) {
    it(`${nome}: privado=${comPrivado}, amigos=${comAmigos}, publico=${comPublico}`, () => {
      expect(podeVerEstante(relacao, "privado")).toBe(comPrivado);
      expect(podeVerEstante(relacao, "amigos")).toBe(comAmigos);
      expect(podeVerEstante(relacao, "publico")).toBe(comPublico);
    });
  }

  // A décima célula, que não está na tabela porque não é uma relação
  // com outra pessoa: eu comigo mesmo. "Só eu" quer dizer só eu.
  it("eu mesmo vejo minha estante em qualquer valor, privado inclusive", () => {
    for (const v of ESTANTES) expect(podeVerEstante(rel({ euMesmo: true }), v)).toBe(true);
  });

  it("privado fecha para o amigo — é o que faz o controle valer alguma coisa", () => {
    expect(podeVerEstante(AMIGO, "amigos")).toBe(true);
    expect(podeVerEstante(AMIGO, "privado")).toBe(false);
  });

  it("sem relação nenhuma, nada abre", () => {
    expect(podeVerEstante(null, "publico")).toBe(false);
    expect(podeVerEstante(undefined, "publico")).toBe(false);
  });
});

// ---------- o eixo é SEPARADO da visibilidade do perfil ----------
// O motivo de existir uma segunda coluna em vez de um quarto valor na
// primeira: dá para aparecer sem mostrar o que se lê, e dá para mostrar
// o que se lê para quem já é amigo sem aparecer para estranho.
describe("os dois eixos não se confundem", () => {
  it("perfil público com estante fechada: aparece, mas não mostra o que lê", () => {
    expect(podeVerPerfil(rel(), "publico")).toBe(true);
    expect(podeVerEstante(rel(), "amigos")).toBe(false);
  });

  it("perfil privado com estante de amigos: o amigo lê a estante mesmo assim", () => {
    // A política "amigos podem ver obras" nunca dependeu de
    // `visibilidade`, e continua não dependendo.
    expect(podeVerPerfil(rel({ amigo: true }), "privado")).toBe(true);
    expect(podeVerEstante(rel({ amigo: true }), "amigos")).toBe(true);
  });
});

describe("o padrão do eixo da estante", () => {
  it("é `amigos` — o que o app praticava antes da coluna existir", () => {
    expect(ESTANTE_PADRAO).toBe("amigos");
    expect(estanteVisivelDe(null)).toBe(ESTANTE_PADRAO);
    expect(estanteVisivelDe({})).toBe(ESTANTE_PADRAO);
    expect(estanteVisivelDe({ estante_visivel: "sim" })).toBe(ESTANTE_PADRAO);
  });

  it("valor conhecido passa inteiro", () => {
    for (const v of ESTANTES) expect(estanteVisivelDe({ estante_visivel: v })).toBe(v);
  });

  // Se um valor entrar na lista sem entrar no `check` do banco (ou o
  // contrário), este teste é o primeiro a reclamar.
  it("os três nomes são os mesmos de `perfis.visibilidade`", () => {
    expect(ESTANTES).toEqual(VISIBILIDADES);
  });
});

describe("o perfil", () => {
  it("amigo vê, mesmo com o perfil privado", () => {
    // a política antiga do banco continua lá, e fechá-la quebraria a
    // tela de convites, que precisa do nome de quem convidou
    expect(podeVerPerfil(rel({ amigo: true }), "privado")).toBe(true);
    expect(podeVerPerfil(rel({ pendente: true }), "privado")).toBe(true);
  });

  it("quem só segue depende da visibilidade", () => {
    expect(podeVerPerfil(rel({ euSigo: true }), "amigos")).toBe(true);
    expect(podeVerPerfil(rel({ euSigo: true }), "publico")).toBe(true);
    expect(podeVerPerfil(rel({ euSigo: true }), "privado")).toBe(false);
  });

  it("estranho só vê perfil público", () => {
    expect(podeVerPerfil(rel(), "publico")).toBe(true);
    expect(podeVerPerfil(rel(), "amigos")).toBe(false);
    expect(podeVerPerfil(rel(), "privado")).toBe(false);
  });
});

describe("o feed", () => {
  it("amigo e eu mesmo sempre", () => {
    expect(podeVerFeed(rel({ amigo: true }), "privado")).toBe(true);
    expect(podeVerFeed(rel({ euMesmo: true }), "privado")).toBe(true);
  });

  // Ter um convite parado não é relação nenhuma ainda: o feed é o
  // conteúdo, não o cartão de visita.
  it("convite parado NÃO abre o feed, ao contrário do perfil", () => {
    expect(podeVerPerfil(rel({ pendente: true }), "amigos")).toBe(true);
    expect(podeVerFeed(rel({ pendente: true }), "amigos")).toBe(false);
  });

  it("quem segue vê, menos se o perfil for privado", () => {
    expect(podeVerFeed(rel({ euSigo: true }), "amigos")).toBe(true);
    expect(podeVerFeed(rel({ euSigo: true }), "privado")).toBe(false);
  });

  // Igual ao perfil agora: `publico` abre o feed para qualquer pessoa
  // logada, mesmo sem seguir. `amigos` continua exigindo seguir —
  // é o que diferencia as duas visibilidades para quem não é amigo.
  it("perfil público entrega o feed para qualquer um, mesmo sem seguir", () => {
    expect(podeVerPerfil(rel(), "publico")).toBe(true);
    expect(podeVerFeed(rel(), "publico")).toBe(true);
    expect(podeVerFeed(rel(), "amigos")).toBe(false);
  });
});

// ---------- as duas bordas do diagnóstico ----------
describe("sigo alguém que depois fecha o perfil", () => {
  it("a relação continua e para de valer; reabrir devolve o acesso", () => {
    const r = rel({ euSigo: true });
    expect(podeVerPerfil(r, "amigos")).toBe(true);
    // fechou
    expect(podeVerPerfil(r, "privado")).toBe(false);
    expect(podeVerFeed(r, "privado")).toBe(false);
    // reabriu — a mesma relação, sem seguir de novo
    expect(podeVerPerfil(r, "amigos")).toBe(true);
    expect(podeVerFeed(r, "amigos")).toBe(true);
  });
});

describe("desfaço a amizade mas continuo seguindo", () => {
  it("perde a estante; mantém perfil e feed", () => {
    const antes = rel({ amigo: true, euSigo: true });
    const depois = rel({ amigo: false, euSigo: true });

    expect(podeVerEstante(antes, "amigos")).toBe(true);
    expect(podeVerEstante(depois, "amigos")).toBe(false);

    expect(podeVerPerfil(depois, "amigos")).toBe(true);
    expect(podeVerFeed(depois, "amigos")).toBe(true);
  });

  it("e se eu também deixar de seguir, não sobra nada", () => {
    const nada = rel();
    expect(podeVerEstante(nada, "amigos")).toBe(false);
    expect(podeVerPerfil(nada, "amigos")).toBe(false);
    expect(podeVerFeed(nada, "amigos")).toBe(false);
  });
});

describe("o botão", () => {
  it("diz Seguir ou Seguindo", () => {
    expect(acaoDeSeguir(rel()).acao).toBe("seguir");
    expect(acaoDeSeguir(rel({ euSigo: true })).acao).toBe("deixar");
    expect(acaoDeSeguir(rel({ euSigo: true })).rotulo).toBe("Seguindo");
  });

  // Seguir a si mesmo é recusado pelo CHECK do banco; a tela não deve
  // nem oferecer.
  it("não aparece no próprio perfil", () => {
    expect(acaoDeSeguir(rel({ euMesmo: true }))).toBe(null);
    expect(acaoDeSeguir(null)).toBe(null);
  });

  // Seguir e ser amigo convivem: são níveis, não alternativas.
  it("aparece mesmo para quem já é amigo", () => {
    expect(acaoDeSeguir(rel({ amigo: true })).acao).toBe("seguir");
  });
});
