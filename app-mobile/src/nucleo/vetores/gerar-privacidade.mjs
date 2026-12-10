// ---------- O gerador dos vetores de quem vê o quê ----------
// Ver docs/decisoes/0007 e 0040. `lib/relacao.js` é o espelho, na web, das
// políticas do banco: os três valores de `perfis.visibilidade` e de
// `perfis.estante_visivel`, o padrão de cada um, e quem vê o perfil e a
// estante conforme a relação. O app porta em `src/nucleo/privacidade.ts`
// para a tela de Privacidade dizer, antes de a pessoa escolher, o que cada
// escolha abre e fecha.
//
//   cd app-react
//   npx esbuild src/lib/relacao.js --bundle --format=esm --platform=node \
//     --outdir=/tmp/claude-0/web-privacidade
//   node ../app-mobile/src/nucleo/vetores/gerar-privacidade.mjs

import { writeFileSync } from "node:fs";

import {
  ESTANTES,
  ESTANTE_PADRAO,
  VISIBILIDADES,
  VISIBILIDADE_PADRAO,
  estanteVisivelDe,
  podeVerEstante,
  podeVerPerfil,
  visibilidadeDe,
} from "/tmp/claude-0/web-privacidade/relacao.js";

// O que vem do banco, e o que pode vir torto.
const valores = ["privado", "amigos", "publico", "PUBLICO", "", null, 3];
const lidos = [null, {}, ...valores.map((v) => ({ visibilidade: v, estante_visivel: v }))].map(
  (perfil) => ({
    perfil,
    visibilidade: visibilidadeDe(perfil),
    estante: estanteVisivelDe(perfil),
  })
);

// Toda relação que a regra distingue, contra todo valor.
const relacoes = {
  nenhuma: null,
  euMesmo: { euMesmo: true, amigo: false, pendente: false, euSigo: false },
  amigo: { euMesmo: false, amigo: true, pendente: false, euSigo: false },
  convitePendente: { euMesmo: false, amigo: false, pendente: true, euSigo: false },
  soSegue: { euMesmo: false, amigo: false, pendente: false, euSigo: true },
  desconhecido: { euMesmo: false, amigo: false, pendente: false, euSigo: false },
};
const quemVe = Object.entries(relacoes).flatMap(([nome, relacao]) =>
  valores.map((valor) => ({
    relacao: nome,
    valor,
    perfil: podeVerPerfil(relacao, valor),
    estante: podeVerEstante(relacao, valor),
  }))
);

const saida = {
  gerado_de: "app-react/src/lib/relacao.js",
  VISIBILIDADES,
  VISIBILIDADE_PADRAO,
  ESTANTES,
  ESTANTE_PADRAO,
  relacoes,
  lidos,
  quemVe,
};

writeFileSync(
  new URL("./privacidade.json", import.meta.url),
  JSON.stringify(saida, null, 2) + "\n"
);
console.log(`privacidade.json: ${lidos.length} leituras, ${quemVe.length} relações × valores`);
