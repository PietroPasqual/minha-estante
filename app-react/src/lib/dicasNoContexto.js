// ---------- dicas que sabem onde a pessoa está ----------
// A faixa sorteava qualquer dica: sugeria a Grade para quem já estava na
// Grade e o Sortear para quem não tinha nada na Fila. Aqui cada dica que
// depende do estado diz QUANDO vale e, quando dá, o que fazer ali mesmo —
// a dica vira atalho em vez de instrução para seguir de memória.
//
// A chave é um trecho do texto da dica (lib/guia.js), e não a posição na
// lista: reordenar as dicas não pode trocar a ação de uma pela de outra.
// O teste confere que todo trecho daqui ainda casa com uma dica.
export const CONTEXTO_DAS_DICAS = [
  {
    trecho: "O botão de visualização vira sua estante numa prateleira",
    vale: (s) => s.viewMode !== "grade",
    acao: { rotulo: "Ver em grade", fazer: (s) => s.setView("grade") },
  },
  {
    trecho: "o app escolhe sua próxima leitura da fila",
    vale: (s) => s.obras.some((o) => o.status === "comecar"),
    acao: { rotulo: "Sortear", fazer: (s) => s.abrirRoleta() },
  },
  {
    trecho: "ficam o gráfico semanal e suas conquistas",
    acao: { rotulo: "Abrir", fazer: (s) => s.abrirStats() },
  },
  {
    trecho: 'Ordene por "Atrasados"',
    vale: (s) => s.ordem !== "behind",
    acao: { rotulo: "Ordenar", fazer: (s) => s.setOrdem("behind") },
  },
  {
    trecho: "Na aba Trilha",
    acao: { rotulo: "Abrir a Trilha", fazer: (s) => s.irParaSocial("trilha") },
  },
  {
    trecho: "Em For you você vê",
    acao: { rotulo: "Abrir", fazer: (s) => s.setSecao("alta") },
  },
  {
    trecho: "Crie uma pasta no botão",
    acao: { rotulo: "Pastas", fazer: (s) => s.abrirPastas() },
  },
];

export const contextoDa = (dica) => CONTEXTO_DAS_DICAS.find((c) => dica.includes(c.trecho));

// As dicas que valem AGORA. Sem nenhuma (caso extremo), todas: a faixa
// nunca fica sem o que mostrar por causa do filtro.
export function dicasQueValem(dicas, estado) {
  const valem = dicas.filter((d) => {
    const c = contextoDa(d);
    return !c || !c.vale || c.vale(estado);
  });
  return valem.length ? valem : dicas;
}
