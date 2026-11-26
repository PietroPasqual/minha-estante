// ---------- o verbete que leva até lá ----------
// O Guia explicava onde cada coisa mora e deixava a pessoa ir sozinha,
// de memória. Onde o app já tem a ação pronta na loja, o verbete ganha
// um botão que faz o caminho — a mesma ideia das dicas da faixa (ver
// dicasNoContexto.js), e várias das mesmas ações.
//
// Só entra aqui o que leva a um LUGAR que existe sempre. "Capítulo
// rápido" ou "Selecionar várias" dependem de um card na tela, e um
// botão que não tem para onde ir é pior que nenhum.
//
// A chave é o `nome` do verbete, pela mesma razão do ICONE_GUIA: um
// nome renomeado sem trazer a ação junto quebra o teste, e não some
// em silêncio.
//
// `vale` (opcional) esconde o botão quando ele não faria nada: Sortear
// com a Fila vazia abre uma roleta sem opções.
const configEm = (painel) => (s) => {
  // `setSecao` zera o painel de Configurações (ver AO_TROCAR_DE_TELA);
  // por isso o painel é aberto DEPOIS, no mesmo gesto.
  s.setSecao("perfil");
  s.abrirConfigEm(painel);
};

export const ACOES_DO_GUIA = {
  Pastas: { rotulo: "Abrir Pastas", fazer: (s) => s.abrirPastas() },
  Sortear: {
    rotulo: "Sortear",
    vale: (s) => s.obras.some((o) => o.status === "comecar"),
    fazer: (s) => s.abrirRoleta(),
  },
  Estatísticas: { rotulo: "Abrir", fazer: (s) => s.abrirStats() },
  Conquistas: { rotulo: "Ver medalhas", fazer: (s) => s.abrirStats() },
  Trilha: { rotulo: "Abrir a Trilha", fazer: (s) => s.irParaSocial("trilha") },
  Amigos: { rotulo: "Abrir Amigos", fazer: (s) => s.irParaSocial("amigos") },
  "For you": { rotulo: "Abrir", fazer: (s) => s.setSecao("alta") },
  Feed: { rotulo: "Abrir", fazer: (s) => s.setSecao("feed") },
  "Quem vê sua estante": { rotulo: "Privacidade", fazer: configEm("privacidade") },
  "Estante pública": { rotulo: "Privacidade", fazer: configEm("privacidade") },
  Backup: { rotulo: "Seus dados", fazer: configEm("dados") },
};

export const acaoDoVerbete = (nome, estado) => {
  const a = ACOES_DO_GUIA[nome];
  return a && (!a.vale || a.vale(estado)) ? a : null;
};
