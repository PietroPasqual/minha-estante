import { COLUNAS_DO_BANCO, type Tabela } from "@/dados/esquema";

// ---------- "exportar todos os meus dados" (Passo 12h, ADR 0044) ----------
// O manifesto da web (`lib/exportacao.js`), conferido por vetor
// (`gerar-exportacao.mjs`): de que tabela sai cada parte, e como cada uma é
// filtrada pela pessoa. O arquivo que sai do celular é o mesmo que sai do
// navegador: tudo o que existe desta conta no banco, para levar embora,
// para conferir o que o app guarda e para antes de apagar a conta. Ele NÃO
// volta pela importação, e diz isso por dentro.
//
// Quem decide o que a pessoa pode ler é a RLS, e não este arquivo: a
// consulta roda com a sessão dela. As fontes sem filtro (grupos,
// denúncias) dependem só da política; as outras filtram pela pessoa.
export type Fonte = {
  chave: string;
  tabela: Tabela;
  por?: string;
  ou?: readonly string[];
};

export const FONTES: readonly Fonte[] = [
  // --- quem é ---
  { chave: "perfil", tabela: "perfis", por: "user_id" },
  { chave: "estante_publica", tabela: "perfis_share", por: "user_id" },
  { chave: "configuracoes_de_meta", tabela: "metas", por: "user_id" },

  // --- o que lê ---
  { chave: "obras", tabela: "obras", por: "user_id" },
  { chave: "anotacoes", tabela: "obras_notas", por: "user_id" },
  { chave: "colecoes", tabela: "colecoes", por: "user_id" },
  { chave: "sessoes_de_leitura", tabela: "leituras", por: "user_id" },

  // --- com quem: os dois lados são dado desta pessoa ---
  { chave: "amizades", tabela: "amizades", ou: ["de", "para"] },
  { chave: "seguidores", tabela: "seguidores", ou: ["seguidor", "seguido"] },
  { chave: "mensagens", tabela: "mensagens", ou: ["de", "para"] },

  // Grupo é do grupo: a RLS entrega só os de que a pessoa participa.
  { chave: "grupos", tabela: "grupos" },
  { chave: "grupos_membros", tabela: "grupo_membros" },
  { chave: "grupos_mensagens", tabela: "grupo_mensagens" },

  // --- o que publicou ---
  { chave: "publicacoes", tabela: "atividades", por: "user_id" },
  { chave: "comentarios", tabela: "comentarios", por: "user_id" },
  { chave: "curtidas_em_obras", tabela: "curtidas", por: "user_id" },
  { chave: "curtidas_em_publicacoes", tabela: "curtidas_atividade", por: "user_id" },

  // --- o resto ---
  { chave: "denuncias_feitas", tabela: "denuncias" },
  { chave: "aparelhos_com_aviso", tabela: "push_inscricoes", por: "user_id" },
  { chave: "visitas_ao_perfil", tabela: "visitas", por: "dono" },
];

export const VERSAO_COMPLETA = 1;

// ---------- as colunas: explícitas, e não o curinga da web ----------
// A web pede `select("*")`; o app nunca (regra 3, e o teste do esquema
// recusa). A lista é a da tabela inteira (`COLUNAS_DO_BANCO`, conferida
// contra o SQL do repositório), menos o que não é dado da pessoa e sim
// material de criptografia: as chaves da inscrição de aviso do navegador
// (`p256dh`, `auth`). Elas não dizem nada sobre ninguém e, num arquivo que
// a pessoa manda por e-mail, só servem para quem não devia tê-las.
export const FORA_DA_EXPORTACAO: Partial<Record<Tabela, readonly string[]>> = {
  push_inscricoes: ["p256dh", "auth"],
};

export function colunasDaExportacao(tabela: Tabela): string {
  const fora = new Set(FORA_DA_EXPORTACAO[tabela] ?? []);
  return (COLUNAS_DO_BANCO[tabela] as readonly string[]).filter((c) => !fora.has(c)).join(",");
}

// Ordem única, para a paginação não repetir nem pular linhas empatadas: a
// mesma da web (`ORDEM_EXPORTACAO` do backupService). Tabela sem `id` tem
// de estar aqui — e o teste exige.
export const ORDEM_DA_EXPORTACAO: Partial<Record<Tabela, readonly string[]>> = {
  perfis: ["user_id"],
  perfis_share: ["user_id"],
  metas: ["user_id"],
  obras_notas: ["obra_id"],
  colecoes: ["user_id", "nome"],
  seguidores: ["seguidor", "seguido"],
  grupo_membros: ["grupo_id", "user_id"],
  curtidas: ["obra_id", "user_id"],
  curtidas_atividade: ["atividade_id", "user_id"],
  visitas: ["dono"],
};

export const ordemDe = (tabela: Tabela): readonly string[] => ORDEM_DA_EXPORTACAO[tabela] ?? ["id"];

// A página que se pede de cada vez. O servidor pode devolver menos (o teto
// dele), e por isso a leitura só para numa página VAZIA.
export const PAGINA = 500;

// ---------- os arquivos que a pessoa enviou ----------
// Deduzidos do que as linhas apontam: o Storage não é listado direto (os
// baldes são públicos para leitura, e uma listagem daria os de todo
// mundo). São REFERÊNCIAS, e não os arquivos.
type ComUrls = {
  perfil?: unknown;
  obras?: unknown;
  comentarios?: unknown;
};

const campo = (linhas: unknown, nome: string): unknown[] =>
  Array.isArray(linhas)
    ? linhas.map((l) =>
        l && typeof l === "object" ? (l as Record<string, unknown>)[nome] : undefined
      )
    : [];

export function arquivosEnviados({ perfil, obras, comentarios }: ComUrls = {}): string[] {
  const urls = [
    ...campo(perfil, "avatar_url"),
    ...campo(obras, "cover_url"),
    ...campo(comentarios, "imagem_url"),
  ].filter((u): u is string => typeof u === "string" && u.includes("/storage/v1/object/"));
  return [...new Set(urls)];
}

// ---------- o arquivo ----------
export type ParteQueFaltou = { o_que: string; motivo: string };

export type ArquivoCompleto = {
  app: "Estanty";
  tipo: "dados-completos";
  versao: number;
  exportado_em: string;
  aviso: string;
  completo: boolean;
  incompleto?: ParteQueFaltou[];
  contagem: Record<string, number>;
  arquivos_enviados: string[];
  dados: Record<string, unknown>;
};

export const AVISO_DO_ARQUIVO =
  "Este arquivo é uma cópia dos seus dados, para leitura. Ele NÃO é " +
  "restaurável pela importação do app — para isso, use 'Exportar estante'.";

// `incompleto` não é enfeite: uma tabela que o servidor recusou tem de
// aparecer, senão a pessoa guarda um arquivo achando que ele tem tudo.
export function montarCompleto({
  dados = {},
  erros = [],
  quando = new Date(),
}: {
  dados?: Record<string, unknown>;
  erros?: readonly ParteQueFaltou[];
  quando?: Date;
}): ArquivoCompleto {
  const contagem: Record<string, number> = {};
  for (const chave of Object.keys(dados)) {
    const v = dados[chave];
    contagem[chave] = Array.isArray(v) ? v.length : 0;
  }
  return {
    app: "Estanty",
    tipo: "dados-completos",
    versao: VERSAO_COMPLETA,
    exportado_em: quando.toISOString(),
    aviso: AVISO_DO_ARQUIVO,
    completo: erros.length === 0,
    ...(erros.length ? { incompleto: [...erros] } : {}),
    contagem,
    arquivos_enviados: arquivosEnviados(dados as ComUrls),
    dados,
  };
}

// O nome da web: a data em UTC.
export const nomeDoArquivo = (quando: Date) =>
  `estanty-meus-dados-${quando.toISOString().slice(0, 10)}.json`;

// ---------- o que o servidor disse, em português ----------
// O `motivoLegivel` do backupService da web: vai para o `incompleto` do
// arquivo, e é o que a pessoa lê para saber o que faltou e por quê. O
// código vai junto quando existe — é ele que identifica o caso no suporte.
export function motivoLegivel(e: unknown): string {
  const erro = (e && typeof e === "object" ? e : {}) as { code?: unknown; message?: unknown };
  const codigo = String(erro.code || "");
  if (codigo === "23505") return "já existe uma obra igual";
  if (codigo === "42501") return "o servidor recusou a gravação";
  if (codigo === "23514" || codigo === "22P02") {
    return "algum valor está fora do que o banco aceita";
  }
  if (codigo === "PGRST204" || codigo === "42703") {
    return "o arquivo tem um campo que o banco não conhece";
  }
  const msg = String(erro.message || "");
  if (/fetch|network|timeout/i.test(msg)) return "a conexão caiu no meio";
  return codigo ? `recusada pelo servidor (${codigo})` : "recusada pelo servidor";
}

// ---------- a frase do fim ----------
// A da web, com o plural acertado ("1 parte faltou", e não "parte(s)").
export const totalDeRegistros = (a: Pick<ArquivoCompleto, "contagem">) =>
  Object.values(a.contagem).reduce((s, n) => s + n, 0);

export function fraseDosDados(a: Pick<ArquivoCompleto, "contagem" | "completo" | "incompleto">) {
  const n = totalDeRegistros(a);
  const registros = `${n} ${n === 1 ? "registro" : "registros"}`;
  if (a.completo) return `Seus dados saíram: ${registros}.`;
  const k = a.incompleto?.length ?? 0;
  return `${n === 1 ? "Saiu" : "Saíram"} ${registros}, mas ${k} ${k === 1 ? "parte faltou" : "partes faltaram"} — veja "incompleto" no arquivo.`;
}
