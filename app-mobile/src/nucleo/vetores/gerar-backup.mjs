// ---------- O gerador dos vetores do arquivo de backup ----------
// Ver docs/decisoes/0007 e 0042. `lib/backup.js` diz o que uma obra leva
// para o arquivo (`CAMPOS_DA_OBRA`, lista de aceite), a versão que a web
// escreve e o limite de tamanho que ela lê. O app escreve o MESMO arquivo
// (`src/nucleo/backup.ts`): exportado no celular, ele precisa entrar pela
// importação da web, e o contrário.
//
// As obras daqui têm a forma da loja da web: a linha de `obras` como o
// banco devolve, com `notes` e `notes_publica` juntados de `obras_notas`
// (o `juntarNotas` do estanteService). O teste do app faz o caminho dele —
// a descida (`peneirarObras` + `juntarNotas`) e a exportação — e confere
// que sai o mesmo `limparObra`.
//
//   cd app-react
//   npx esbuild src/lib/backup.js --bundle --format=esm --platform=node \
//     --outdir=/tmp/claude-0/web-backup
//   node ../app-mobile/src/nucleo/vetores/gerar-backup.mjs

import { writeFileSync } from "node:fs";

import {
  CAMPOS_DA_OBRA,
  TAMANHO_MAX,
  VERSAO,
  limparObra,
} from "/tmp/claude-0/web-backup/backup.js";

const linha = (n, campos) => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  user_id: "11111111-1111-4111-8111-111111111111",
  name: `Obra ${n}`,
  link: null,
  chapter: 0,
  status: "lendo",
  favorite: false,
  rating: null,
  cover_url: null,
  tags: [],
  last_chapter: null,
  first_chapter: null,
  serie: null,
  pub_status: null,
  tipo: "manga",
  temporada: null,
  volumes: null,
  releituras: [],
  finalizacoes: [],
  resenha: null,
  resenha_spoiler: false,
  midia_id: null,
  compartilhada_de: null,
  created_at: "2026-03-01T12:00:00.000Z",
  updated_at: "2026-09-30T12:00:00.000Z",
  notes: null,
  notes_publica: false,
  ...campos,
});

const obras = [
  linha(1, {}),
  linha(2, {
    name: "Berserk",
    link: "https://exemplo.invalid/berserk",
    chapter: 364,
    status: "finalizado",
    favorite: true,
    rating: 10,
    cover_url: "https://exemplo.invalid/capa.jpg",
    tags: ["seinen", "fantasia"],
    last_chapter: 374,
    first_chapter: 1,
    serie: "Clássicos",
    pub_status: "lancamento",
    volumes: [
      { v: 1, de: 1, ate: 9 },
      { v: 2, de: 10, ate: 20 },
    ],
    releituras: ["2025-01-02"],
    finalizacoes: ["2024-12-30", "2025-06-01"],
    resenha: "Uma obra-prima.",
    resenha_spoiler: true,
    midia_id: "22222222-2222-4222-8222-222222222222",
    notes: "lida no ônibus",
    notes_publica: true,
  }),
  linha(3, {
    name: "Breaking Bad",
    tipo: "serie",
    temporada: 3,
    chapter: 7,
    status: "em_pausa",
    tags: ["_arquivada"],
    notes: "anotação privada",
    notes_publica: false,
  }),
  linha(4, { name: "Duna", tipo: "livro", chapter: 412, status: "comecar", rating: 7.5 }),
  linha(5, { name: "Akira", tipo: "filme", chapter: 124, status: "dropado" }),
];

const saida = {
  gerado_de: "app-react/src/lib/backup.js",
  CAMPOS_DA_OBRA,
  VERSAO,
  TAMANHO_MAX,
  obras: obras.map((obra) => ({ obra, limpa: limparObra(obra) })),
};

writeFileSync(new URL("./backup.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(`backup.json: ${obras.length} obras, ${CAMPOS_DA_OBRA.length} campos`);
