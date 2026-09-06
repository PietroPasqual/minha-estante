// ---------- A paleta de comandos (⌘K) ----------
// Aqui mora tudo que a paleta SABE: quais são os comandos e o que
// sobrevive ao que foi digitado. O desenho e o teclado ficam no
// componente; assim esta parte é pura e testável sem tela.
//
// ---------- por que não instalar `cmdk` ----------
// A biblioteca do padrão resolve o difícil (foco, aria, rolagem do item
// marcado) e traz junto o que este app não quer: outro sistema de
// estilo. O `Modal` daqui já tem trava de foco, ESC e devolução de foco
// a quem abriu — o que faltava era ISTO, que são duas funções.
//
// E há a regra da casa: cinco dependências de runtime. Uma sexta
// precisa pagar mais do que 60 linhas.

const normal = (s) =>
  String(s || "")
    .toLowerCase()
    .trim();

// ---------- os comandos ----------
// Recebe a loja em vez de importá-la para continuar pura: o teste passa
// um objeto de mentira e confere que cada rótulo chama a ação certa —
// sem montar componente nenhum.
//
// `t` tem identidade como padrão porque a tradução é opcional: quem
// testa a lista não precisa carregar o dicionário para exercitá-la.
//
// ---------- por que ESTES nove ----------
// São os caminhos que hoje estão espalhados por três lugares diferentes
// (cabeçalho, barra de ferramentas, menu "⋯ Mais"). O que ficou de fora
// ficou por um motivo, não por esquecimento:
//
//  - arquivar, excluir, marcar capítulo: agem sobre UMA obra, e a
//    paleta não tem obra escolhida — ela leva até ela, e lá os botões do
//    card já existem;
//  - idioma, guia, sair: são configuração, e configuração se procura uma
//    vez por ano no cabeçalho, não com atalho de teclado.
export function comandosDaPaleta(loja, t = (x) => x) {
  return [
    { id: "nova", rotulo: t("Nova obra"), executar: () => loja.abrirForm() },
    { id: "stats", rotulo: t("Estatísticas"), executar: () => loja.abrirStats() },
    { id: "sortear", rotulo: t("Sortear uma obra"), executar: () => loja.abrirRoleta() },
    { id: "ir-estante", rotulo: t("Ir para a Estante"), executar: () => loja.setSecao("lib") },
    { id: "ir-social", rotulo: t("Ir para o Social"), executar: () => loja.irParaSocial("amigos") },
    { id: "ir-perfil", rotulo: t("Ir para o Perfil"), executar: () => loja.abrirPerfil() },
    { id: "ver-lista", rotulo: t("Ver em lista"), executar: () => loja.setView("lista") },
    { id: "ver-grade", rotulo: t("Ver em grade"), executar: () => loja.setView("grade") },
    { id: "ver-compacto", rotulo: t("Ver em compacto"), executar: () => loja.setView("compacto") },
  ];
}

// ---------- quem começa com o que foi digitado vem antes ----------
// Não é busca aproximada (fuzzy) e não deve virar: "ber" achar "Berserk"
// é o caso real; "brsk" achar "Berserk" é o caso de demonstração. O que
// esta ordem resolve é concreto — digitando "one", "One Piece" precisa
// vir antes de "Bone Collector", senão o Enter abre a obra errada.
//
// O desempate é alfabético para a lista não dançar entre uma tecla e a
// próxima: `sort` estável só garante a ordem de ENTRADA, e a entrada
// aqui é a estante inteira, que se reordena sozinha a cada leitura.
const porEncaixe = (obras, q) =>
  [...obras].sort((a, b) => {
    const ea = normal(a.name).startsWith(q) ? 0 : 1;
    const eb = normal(b.name).startsWith(q) ? 0 : 1;
    return ea - eb || String(a.name).localeCompare(String(b.name));
  });

// ---------- o que a lista mostra ----------
// Devolve UMA lista, e não "comandos" e "obras" separados, porque o
// teclado precisa de um índice só: com duas listas, a seta para baixo
// teria que saber pular de uma para a outra, e é aí que esse tipo de
// tela erra.
//
// ---------- por que a busca vazia não lista obras ----------
// A paleta abre mostrando o que dá para FAZER. Despejar 142 obras antes
// de qualquer tecla transforma a resposta em rolagem, e a primeira delas
// (a que o Enter executaria) seria a que por acaso foi mexida por
// último — um comando perigoso de graça.
//
// ---------- e por que as obras não têm teto ----------
// Cortar em oito seria esconder resultado sem dizer, e o que a pessoa
// procura pode ser o nono. A lista rola; digitar mais uma letra é o
// jeito de encurtar, e ele está na mão de quem procura.
export function filtrarPaleta({ termo = "", obras = [], comandos = [] } = {}) {
  const q = normal(termo);

  const dosComandos = (q ? comandos.filter((c) => normal(c.rotulo).includes(q)) : comandos).map(
    (c) => ({ chave: `cmd:${c.id}`, tipo: "comando", rotulo: c.rotulo, comando: c })
  );

  const daEstante = q
    ? porEncaixe(
        (obras || []).filter((o) => normal(o && o.name).includes(q)),
        q
      ).map((o) => ({ chave: `obra:${o.id}`, tipo: "obra", rotulo: o.name, obra: o }))
    : [];

  return [...dosComandos, ...daEstante];
}
