import { verbeteDaDica } from "./guia";
import { ACOES_DO_GUIA } from "./acoesDoGuia";

// ---------- dicas que sabem onde a pessoa está ----------
// A faixa sorteava qualquer dica: sugeria a Grade para quem já estava na
// Grade e o Sortear para quem não tinha nada na Fila. Aqui cada dica que
// depende do estado diz QUANDO vale e, quando dá, o que fazer ali mesmo —
// a dica vira atalho em vez de instrução para seguir de memória.
//
// ---------- a chave é o verbete, e a ação vem do Guia ----------
// A chave era um trecho do texto da dica. Desde que a dica virou campo
// do verbete (ver `dica` em lib/guia.js), a chave é o NOME do verbete, e
// a ação, quando a dica não tem uma própria aqui, é a mesma do botão do
// Guia (ver acoesDoGuia.js) — um lugar só para dizer "Trilha abre a
// Trilha".
//
// O que fica aqui é só o que é da DICA, e não do verbete: duas dicas
// sugerem UMA opção específica ("Prefere ver capas?" é a Grade, e não as
// três visualizações; "Ordene por Atrasados" é uma ordem, e não o
// seletor), e por isso têm condição e ação próprias.
export const CONTEXTO_DAS_DICAS = {
  "3 visualizações": {
    vale: (s) => s.viewMode !== "grade",
    acao: { rotulo: "Ver em grade", fazer: (s) => s.setView("grade") },
  },
  Ordenações: {
    vale: (s) => s.ordem !== "behind",
    acao: { rotulo: "Ordenar", fazer: (s) => s.setOrdem("behind") },
  },
};

// O contexto de uma dica: o próprio, se houver; senão a ação do Guia,
// que já traz o seu `vale` (o Sortear só com algo na Fila) — e aí a dica
// sai da roda junto com o botão. Avulsas (sem verbete) não têm nenhum.
export function contextoDa(dica) {
  const v = verbeteDaDica(dica);
  if (!v) return null;
  if (CONTEXTO_DAS_DICAS[v.nome]) return CONTEXTO_DAS_DICAS[v.nome];
  const acao = ACOES_DO_GUIA[v.nome];
  return acao ? { vale: acao.vale, acao } : null;
}

// As dicas que valem AGORA. Sem nenhuma (caso extremo), todas: a faixa
// nunca fica sem o que mostrar por causa do filtro.
export function dicasQueValem(dicas, estado) {
  const valem = dicas.filter((d) => {
    const c = contextoDa(d);
    return !c || !c.vale || c.vale(estado);
  });
  return valem.length ? valem : dicas;
}
