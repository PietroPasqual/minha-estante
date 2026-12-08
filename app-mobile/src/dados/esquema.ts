export const COLUNAS_DO_BANCO = {
  amizades: ["id", "de", "para", "status", "created_at"],
  atividades: [
    "id",
    "user_id",
    "tipo",
    "obra_id",
    "midia_id",
    "dados",
    "created_at",
    "colecao",
    "repost_de",
  ],
  bloqueios: ["bloqueador", "bloqueado", "created_at"],
  buscas: ["termo", "tipo", "midias", "vezes", "em"],
  colecoes: ["user_id", "nome", "visibilidade", "share_id", "created_at"],
  comentarios: ["id", "atividade_id", "user_id", "texto", "imagem_url", "created_at"],
  curtidas: ["obra_id", "user_id", "created_at"],
  curtidas_atividade: ["atividade_id", "user_id", "created_at"],
  denuncias: [
    "id",
    "denunciante_id",
    "tipo_alvo",
    "alvo_id",
    "alvo_dono_id",
    "alvo_titulo",
    "motivo",
    "detalhes",
    "status",
    "created_at",
    "updated_at",
  ],
  erros: ["id", "mensagem", "pilha", "url", "agente", "contexto", "created_at"],
  grupo_membros: ["grupo_id", "user_id", "papel", "entrou_em"],
  grupo_mensagens: ["id", "grupo_id", "de", "texto", "created_at"],
  grupos: ["id", "nome", "emoji", "dono", "created_at", "obra_nome"],
  leituras: ["id", "user_id", "obra_id", "delta", "created_at"],
  mensagens: ["id", "de", "para", "texto", "created_at"],
  metas: ["user_id", "alvo", "semana", "lidos", "updated_at"],
  midias: [
    "id",
    "tipo",
    "titulo",
    "titulo_alt",
    "sinopse",
    "capa_url",
    "generos",
    "ano",
    "temporada_lancamento",
    "adulto",
    "ids_externos",
    "fonte",
    "atualizado_em",
    "criado_em",
    "total",
    "pub",
    "vezes_buscada",
    "buscada_em",
  ],
  obras: [
    "id",
    "user_id",
    "name",
    "link",
    "chapter",
    "status",
    "favorite",
    "created_at",
    "updated_at",
    "rating",
    "cover_url",
    "tags",
    "last_chapter",
    "first_chapter",
    "serie",
    "compartilhada_de",
    "pub_status",
    "tipo",
    "temporada",
    "volumes",
    "midia_id",
    "releituras",
    "finalizacoes",
    "resenha",
    "resenha_spoiler",
  ],
  obras_notas: ["obra_id", "user_id", "texto", "updated_at", "publica"],
  perfis: [
    "user_id",
    "display_name",
    "username",
    "avatar_url",
    "bio",
    "feed_tipos",
    "visibilidade",
    "titulo",
    "estante_visivel",
    "cor_destaque",
    "destaques",
    "banner_url",
    "moldura",
    "insignias",
    "status_emoji",
    "status_texto",
    "status_expira_em",
    "lendo_agora",
    "obra_da_vez",
    "lista_destaque",
    "ordem_modulos",
    "moldura_cor",
    "mostrar_nivel",
  ],
  perfis_share: ["user_id", "share_id", "share_enabled"],
  molduras_cedidas: ["user_id", "moldura", "cedida_em"],
  push_inscricoes: ["id", "user_id", "endpoint", "p256dh", "auth", "created_at"],
  push_nativo: [
    "id",
    "user_id",
    "instalacao_id",
    "plataforma",
    "ambiente",
    "token",
    "criado_em",
    "visto_em",
    "revogado_em",
  ],
  seguidores: ["seguidor", "seguido", "created_at"],
  visitas: ["dono", "total"],
} as const;

export const TABELAS = Object.keys(COLUNAS_DO_BANCO) as Tabela[];

export type Tabela = keyof typeof COLUNAS_DO_BANCO;

export type ColunaDe<T extends Tabela> = (typeof COLUNAS_DO_BANCO)[T][number];

export const SEM_TIPO_AINDA = ["conversas_lidas", "em_alta"] as const;

export const BALDES = ["avatars", "capas"] as const;

export const NUNCA_SAI_DO_DONO = {
  obras_notas: ["texto"],
  perfis_share: ["share_id"],
  mensagens: ["texto"],
  grupo_mensagens: ["texto"],
  push_nativo: ["token"],
} as const satisfies Partial<{ [T in Tabela]: readonly ColunaDe<T>[] }>;

export const FORA_DA_TELA_DO_AMIGO = {
  obras: ["resenha", "link", "first_chapter", "volumes", "compartilhada_de"],
} as const satisfies Partial<{ [T in Tabela]: readonly ColunaDe<T>[] }>;

export const COLUNAS = {
  // A recarga da história não precisa do `user_id`: a RLS já limita a
  // resposta ao dono, e pedir a coluna só a traria de volta para ser jogada
  // fora. `id` entra porque é ele que impede a contagem dobrada.
  leituras: {
    proprias: ["id", "obra_id", "delta", "created_at"],
  },
  // A semana vem junto: uma linha de uma semana antiga não é o alvo de
  // agora, e sem ela não dá para saber disso.
  metas: {
    proprias: ["alvo", "semana", "lidos"],
  },
  obras: {
    proprias: COLUNAS_DO_BANCO.obras,
    deAmigo: [
      "id",
      "user_id",
      "name",
      "chapter",
      "last_chapter",
      "status",
      "tipo",
      "cover_url",
      "favorite",
      "rating",
      "tags",
      "updated_at",
      "midia_id",
    ],
    publicas: [
      "id",
      "name",
      "chapter",
      "last_chapter",
      "status",
      "tipo",
      "cover_url",
      "rating",
      "tags",
    ],
  },
  perfis: {
    proprias: COLUNAS_DO_BANCO.perfis,
    deAmigo: ["user_id", "display_name", "username", "avatar_url", "bio", "titulo", "visibilidade"],
    publicas: ["user_id", "display_name", "username", "avatar_url", "bio", "titulo"],
    // A tela de Perfil (Passo 12c, ADR 0039): o nome, o que se escolhe e se
    // o nível aparece. A linha inteira traria bio, avatar, status e as
    // escolhas da vitrine, que esta tela não mostra.
    // A foto, a cor e a moldura entram no Passo 16m (ADR 0067): o avatar do
    // topo e o do Perfil desenham a moldura escolhida no site.
    cabecalho: [
      "user_id",
      "display_name",
      "username",
      "titulo",
      "insignias",
      "mostrar_nivel",
      "avatar_url",
      "moldura",
      "moldura_cor",
      "cor_destaque",
      // O status ao lado do nome (Passo 16o, ADR 0069).
      "status_emoji",
      "status_texto",
      "status_expira_em",
    ],
    // "Editar nome, @nick e bio" (Passo 16n, ADR 0068): o que a tela edita.
    conta: ["user_id", "display_name", "username", "bio"],
    // A Privacidade (Passo 12d, ADR 0040): os três controles, e nada mais.
    privacidade: ["user_id", "visibilidade", "estante_visivel", "mostrar_nivel"],
  },
  obras_notas: {
    proprias: COLUNAS_DO_BANCO.obras_notas,
  },
  // A ficha da Descobrir (Passo 9e, ADR 0031). `midias` é o catálogo
  // compartilhado, legível por quem tem conta; `ids_externos`, `fonte`,
  // `vezes_buscada` e `buscada_em` são manutenção do catálogo e não têm o
  // que fazer numa tela — o mesmo recorte do `CAMPOS_DA_FICHA` da web.
  midias: {
    // O "Para você" (Passo 9g, ADR 0033) só precisa do id do AniList de
    // cada obra vinculada: a pergunta "quem gostou desta" é feita lá.
    vinculo: ["id", "ids_externos"],
    // Para o casamento de streamings (ADR 0076): títulos alternativos e id do TMDB.
    aliases: ["id", "titulo", "titulo_alt", "ids_externos"],
    publicas: [
      "id",
      "tipo",
      "titulo",
      "titulo_alt",
      "sinopse",
      "capa_url",
      "generos",
      "ano",
      "adulto",
      "total",
      "pub",
    ],
  },
  perfis_share: {
    proprias: COLUNAS_DO_BANCO.perfis_share,
  },
  // As molduras de presente (Passo 16o, ADR 0069): a RLS entrega só as da
  // própria conta, e o app só precisa do id.
  molduras_cedidas: {
    proprias: ["moldura"],
  },
  push_nativo: {
    proprias: [
      "id",
      "instalacao_id",
      "plataforma",
      "ambiente",
      "criado_em",
      "visto_em",
      "revogado_em",
    ],
  },
  mensagens: {
    proprias: COLUNAS_DO_BANCO.mensagens,
  },
  // Os Bloqueados (Passo 12j, ADR 0046): quem e desde quando. O
  // `bloqueador` é a própria pessoa, e não precisa voltar.
  bloqueios: {
    proprias: ["bloqueado", "created_at"],
  },
} as const satisfies Partial<{
  [T in Tabela]: Partial<Record<Escopo, readonly ColunaDe<T>[]>>;
}>;

export type Escopo =
  | "proprias"
  | "deAmigo"
  | "publicas"
  | "vinculo"
  | "aliases"
  | "cabecalho"
  | "privacidade"
  | "conta";

export type TabelaComColunas = keyof typeof COLUNAS;

export function selecao<T extends TabelaComColunas>(
  tabela: T,
  escopo: keyof (typeof COLUNAS)[T]
): string {
  return (COLUNAS[tabela][escopo] as readonly string[]).join(",");
}
