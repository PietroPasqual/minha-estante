import { selecao } from "@/dados/esquema";
import { local, type Local } from "@/dados/local";
import type { Totais } from "@/nucleo/perfil";
import { registrar } from "@/seguranca/logger";

// ---------- o perfil fala com o servidor por aqui (Passo 12c, ADR 0039) ----------
// A tela de Perfil lê a própria linha de `perfis` (só as colunas do
// cabeçalho), grava o título e as insígnias e pede os quatro totais do
// nível à `estatisticas_publicas`, que soma o histórico inteiro — o
// aparelho guarda 182 dias, e um nível somado aqui seria menor que o que
// os outros veem.
//
// Gravar é sem fila e sem otimismo, como na web: o que a tela mostra é a
// resposta do servidor. Ler tem reserva: a última resposta fica no
// aparelho, por conta, e a tela diz de quando ela é.
export type Resposta = { data: unknown; error: { code?: string; message?: string } | null };

export type Escolha = { titulo?: string | null; insignias?: string[] };

// Tudo o que o app grava em `perfis`, uma coluna por vez: as escolhas do
// Perfil (12c) e a Privacidade (12d, `recursos/perfil/privacidade.ts`).
// A aparência que se escolhe no app (Passo 16o, ADR 0069): ids da paleta
// e do catálogo do site, e o status com o prazo.
export type CamposDaAparencia = {
  moldura?: string | null;
  moldura_cor?: string | null;
  cor_destaque?: string | null;
  status_emoji?: string | null;
  status_texto?: string | null;
  status_expira_em?: string | null;
};

export type CamposDoPerfil = Escolha &
  CamposDaAparencia & {
    visibilidade?: "privado" | "amigos" | "publico";
    estante_visivel?: "privado" | "amigos" | "publico";
    mostrar_nivel?: boolean;
  };

export type FonteDoPerfil = {
  ler(userId: string, colunas: string): Promise<Resposta>;
  // `update` e não `upsert`: a linha que não existe NÃO nasce daqui (ver
  // `salvarEscolha`).
  gravar(userId: string, campos: CamposDoPerfil, colunas: string): Promise<Resposta>;
  totais(userId: string, fuso: string): Promise<Resposta>;
};

export type PerfilDaTela = {
  displayName: string | null;
  username: string | null;
  titulo: string | null;
  insignias: string[];
  mostrarNivel: boolean;
  // A aparência escolhida no site (Passo 16m, ADR 0067): a foto, a
  // moldura e as duas cores — ids da paleta do site, nunca hex.
  foto: string | null;
  moldura: string | null;
  corDaMoldura: string | null;
  corDestaque: string | null;
  // O status ao lado do nome (Passo 16o): o prazo em ISO, ou `null` para
  // "para sempre".
  statusEmoji: string | null;
  statusTexto: string | null;
  statusExpiraEm: string | null;
};

// ---------- o erro sai sem o `details` ----------
// Numa violação de CHECK, o `details` do PostgREST traz a linha inteira
// ("Failing row contains (…)"): nome, bio, status. Daqui para cima só
// sobem o código e a mensagem, que nomeia a trava e nenhum valor.
export class FalhaDoPerfil extends Error {
  constructor(
    readonly codigo: string,
    mensagem: string
  ) {
    super(mensagem);
    this.name = "FalhaDoPerfil";
  }
}

// A conta sem linha em `perfis` (25 de 71 em 02/10): o `update` volta
// vazio, sem erro.
export const SEM_PERFIL = "sem-perfil";

export const falha = (erro: NonNullable<Resposta["error"]>) =>
  new FalhaDoPerfil(String(erro.code ?? ""), String(erro.message ?? ""));

const COLUNAS = selecao("perfis", "cabecalho");

const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);

// A foto é um endereço que a tela vai buscar: só https, e nada que o
// aparelho abra por conta própria (file:, content:, data:).
const endereco = (v: unknown) => {
  const t = texto(v);
  return t && /^https:\/\/[^\s]+$/i.test(t) ? t : null;
};

// O que veio do banco (ou do aparelho) é dado, e não promessa.
export function perfilDaLinha(linha: unknown): PerfilDaTela | null {
  if (!linha || typeof linha !== "object") return null;
  const l = linha as Record<string, unknown>;
  return {
    displayName: texto(l.display_name),
    username: texto(l.username),
    titulo: texto(l.titulo),
    insignias: Array.isArray(l.insignias)
      ? (l.insignias as unknown[]).filter((i): i is string => typeof i === "string")
      : [],
    // A coluna é `not null default true`: só um `false` explícito esconde.
    mostrarNivel: l.mostrar_nivel !== false,
    foto: endereco(l.avatar_url),
    moldura: texto(l.moldura),
    corDaMoldura: texto(l.moldura_cor),
    corDestaque: texto(l.cor_destaque),
    statusEmoji: texto(l.status_emoji),
    statusTexto: texto(l.status_texto),
    statusExpiraEm: texto(l.status_expira_em),
  };
}

// ---------- o nome ----------
// O mesmo do `HeroCard` da web: o nome da conta (metadado do login), o
// apelido, ou "Leitor". As 25 contas sem linha em `perfis` só têm o
// primeiro.
export function nomeDaConta(metadado: unknown, perfil: PerfilDaTela | null): string {
  return texto(metadado) ?? perfil?.username ?? "Leitor";
}

export const chaveDoPerfil = (userId: string) => `perfil:linha:${userId}`;
export const chaveDoNivel = (userId: string) => `perfil:totais:${userId}`;

async function guardar(armazem: Local, chave: string, valor: object, oQue: string) {
  try {
    await armazem.gravar(chave, JSON.stringify(valor));
  } catch (erro) {
    // Guardar é conveniência: a resposta vale para esta abertura do mesmo
    // jeito.
    registrar.aviso(`não deu para guardar ${oQue}`, erro);
  }
}

async function lerGuardado(armazem: Local, chave: string, oQue: string): Promise<unknown> {
  try {
    const bruto = await armazem.ler(chave);
    return bruto ? (JSON.parse(bruto) as unknown) : null;
  } catch (erro) {
    registrar.aviso(`nem ${oQue} guardado`, erro);
    return null;
  }
}

const dataValida = (v: unknown): v is string =>
  typeof v === "string" && !Number.isNaN(Date.parse(v));

// ---------- ler a linha ----------
export type LeituraDoPerfil =
  // `perfil: null` é a resposta "esta conta não tem linha", e não falha
  | { origem: "servidor"; perfil: PerfilDaTela | null }
  | { origem: "aparelho"; perfil: PerfilDaTela; em: string }
  | { origem: "nenhuma" };

export async function perfilDaConta(
  fonte: FonteDoPerfil,
  userId: string,
  armazem: Local = local,
  agora: () => number = Date.now
): Promise<LeituraDoPerfil> {
  try {
    const { data, error } = await fonte.ler(userId, COLUNAS);
    if (error) throw falha(error);
    const perfil = perfilDaLinha(data);
    if (perfil) {
      await guardar(
        armazem,
        chaveDoPerfil(userId),
        { ...perfil, em: new Date(agora()).toISOString() },
        "o perfil"
      );
    } else {
      // Sem linha no servidor, a guardada é velha e não vale mais.
      try {
        await armazem.apagar(chaveDoPerfil(userId));
      } catch (erro) {
        registrar.aviso("não deu para esquecer o perfil guardado", erro);
      }
    }
    return { origem: "servidor", perfil };
  } catch (erro) {
    registrar.aviso("o perfil não veio do servidor", erro);
    const g = (await lerGuardado(armazem, chaveDoPerfil(userId), "o perfil")) as Record<
      string,
      unknown
    > | null;
    if (!g || !dataValida(g.em)) return { origem: "nenhuma" };
    return {
      origem: "aparelho",
      perfil: perfilDaLinha({
        display_name: g.displayName,
        username: g.username,
        titulo: g.titulo,
        insignias: g.insignias,
        mostrar_nivel: g.mostrarNivel,
        avatar_url: g.foto,
        moldura: g.moldura,
        moldura_cor: g.corDaMoldura,
        cor_destaque: g.corDestaque,
        status_emoji: g.statusEmoji,
        status_texto: g.statusTexto,
        status_expira_em: g.statusExpiraEm,
      }) as PerfilDaTela,
      em: g.em,
    };
  }
}

// ---------- gravar o título ou as insígnias ----------
// Só a coluna que muda, como o `salvarTitulo` e o `salvarAparencia` da web.
// A resposta precisa trazer a linha: `update` sem linha volta vazio e SEM
// erro, e dizer "título salvo" aí seria mentir.
//
// ---------- e a linha que não existe não nasce aqui ----------
// Um `upsert` criaria a linha com os padrões do banco, e o de
// `visibilidade` é 'publico': trocar um título tornaria o perfil visível
// para qualquer conta. Isso é decisão do dono, e não efeito colateral.
export async function salvarEscolha(
  fonte: FonteDoPerfil,
  userId: string,
  campos: Escolha,
  armazem: Local = local,
  agora: () => number = Date.now
): Promise<PerfilDaTela> {
  const { data, error } = await fonte.gravar(userId, campos, COLUNAS);
  if (error) throw falha(error);
  const perfil = perfilDaLinha(data);
  if (!perfil) throw new FalhaDoPerfil(SEM_PERFIL, "a conta não tem linha em perfis");
  // A resposta tem de dizer o que foi pedido.
  const confirmou =
    (!("titulo" in campos) || perfil.titulo === (campos.titulo ?? null)) &&
    (!("insignias" in campos) ||
      JSON.stringify(perfil.insignias) === JSON.stringify(campos.insignias ?? []));
  if (!confirmou) throw new FalhaDoPerfil("", "o servidor não confirmou a mudança");
  await guardar(
    armazem,
    chaveDoPerfil(userId),
    { ...perfil, em: new Date(agora()).toISOString() },
    "o perfil"
  );
  return perfil;
}

// ---------- gravar a aparência (Passo 16o, ADR 0069) ----------
// O `salvarAparencia` do site: só as colunas que mudam, `update` e nunca
// `upsert` (pelo mesmo motivo do título), e a resposta tem de dizer o que
// foi pedido. A moldura liberada é conferida na tela, como no site: o
// banco só sabe se o id existe.
const DA_TELA: Record<keyof CamposDaAparencia, keyof PerfilDaTela> = {
  moldura: "moldura",
  moldura_cor: "corDaMoldura",
  cor_destaque: "corDestaque",
  status_emoji: "statusEmoji",
  status_texto: "statusTexto",
  status_expira_em: "statusExpiraEm",
};

export async function salvarAparencia(
  fonte: FonteDoPerfil,
  userId: string,
  campos: CamposDaAparencia,
  armazem: Local = local,
  agora: () => number = Date.now
): Promise<PerfilDaTela> {
  const { data, error } = await fonte.gravar(userId, campos, COLUNAS);
  if (error) throw falha(error);
  const perfil = perfilDaLinha(data);
  if (!perfil) throw new FalhaDoPerfil(SEM_PERFIL, "a conta não tem linha em perfis");
  const confirmou = (Object.keys(campos) as (keyof CamposDaAparencia)[]).every((k) => {
    const pedido = campos[k] ?? null;
    const veio = perfil[DA_TELA[k]] ?? null;
    // O prazo volta no formato do banco ("+00:00"): compara o instante.
    if (k === "status_expira_em" && pedido && typeof veio === "string") {
      return Date.parse(pedido) === Date.parse(veio);
    }
    return veio === pedido;
  });
  if (!confirmou) throw new FalhaDoPerfil("", "o servidor não confirmou a mudança");
  await guardar(
    armazem,
    chaveDoPerfil(userId),
    { ...perfil, em: new Date(agora()).toISOString() },
    "o perfil"
  );
  return perfil;
}

// ---------- o nível: os quatro totais ----------
// A `estatisticas_publicas` devolve uma linha (ou uma lista de uma). Sem
// `total_paginas` e `total_minutos` é a versão antiga da função (dois
// totais), e o nível dela seria outro número: `null`, como na web.
export function totaisDaResposta(data: unknown): Totais | null {
  const linha = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
  if (!linha || typeof linha !== "object") return null;
  if (linha.total_paginas === undefined || linha.total_minutos === undefined) return null;
  const numero = (v: unknown, qual: string) => {
    // `Number(null)` é 0: um total que não veio não é "nada lido".
    if (v === null || v === "" || typeof v === "boolean") throw new Error(`${qual} não veio`);
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) throw new Error(`${qual} não veio`);
    return n;
  };
  return {
    capitulos: numero(linha.total_capitulos, "o total de capítulos"),
    episodios: numero(linha.total_episodios, "o total de episódios"),
    paginas: numero(linha.total_paginas, "o total de páginas"),
    minutos: numero(linha.total_minutos, "o total de minutos"),
  };
}

export type LeituraDoNivel =
  | { origem: "servidor"; totais: Totais | null }
  | { origem: "aparelho"; totais: Totais; em: string }
  | { origem: "nenhuma" };

export async function nivelDaConta(
  fonte: FonteDoPerfil,
  userId: string,
  fuso: string,
  armazem: Local = local,
  agora: () => number = Date.now
): Promise<LeituraDoNivel> {
  try {
    const { data, error } = await fonte.totais(userId, fuso);
    if (error) throw falha(error);
    const totais = totaisDaResposta(data);
    if (totais) {
      await guardar(
        armazem,
        chaveDoNivel(userId),
        { ...totais, em: new Date(agora()).toISOString() },
        "os totais do nível"
      );
    }
    return { origem: "servidor", totais };
  } catch (erro) {
    registrar.aviso("os totais do nível não vieram do servidor", erro);
    const g = await lerGuardado(armazem, chaveDoNivel(userId), "os totais do nível");
    if (!g || typeof g !== "object" || !dataValida((g as { em?: unknown }).em)) {
      return { origem: "nenhuma" };
    }
    const c = g as Record<string, unknown>;
    try {
      const totais = totaisDaResposta({
        total_capitulos: c.capitulos,
        total_episodios: c.episodios,
        total_paginas: c.paginas,
        total_minutos: c.minutos,
      });
      return totais ? { origem: "aparelho", totais, em: c.em as string } : { origem: "nenhuma" };
    } catch {
      return { origem: "nenhuma" };
    }
  }
}

// ---------- o que a tela diz quando gravar falha ----------
// Sempre "nada mudou": a gravação não tem fila nem otimismo, então a falha
// deixa o perfil exatamente como estava — e a pessoa precisa saber disso.
export function fraseDaFalhaDoPerfil(erro: unknown, oQue: string): string {
  if (erro instanceof FalhaDoPerfil && erro.codigo === SEM_PERFIL) {
    return (
      "O seu perfil ainda não existe no servidor: ele nasce na primeira vez que você o salva " +
      "na web. Nada mudou."
    );
  }
  // 23514: um CHECK do banco recusou (título fora da lista, insígnia
  // repetida ou a quarta).
  if (erro instanceof FalhaDoPerfil && erro.codigo === "23514") {
    return `O servidor recusou ${oQue}. Nada mudou.`;
  }
  return `Não foi possível salvar ${oQue}. Nada mudou: confira a internet e tente de novo.`;
}
