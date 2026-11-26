// ---------- Comece por aqui ----------
// Três passos no topo do Guia, para quem ainda não fez o básico. Eles
// SOMEM quando os três estão feitos: para quem já usa o app, o bloco
// seria só uma faixa a mais entre o título e o que se veio procurar.
//
// Os passos são os do app LOGADO, e por isso não reaproveitam os de
// PrimeirosPassos.jsx (a ajuda pública), que começam por "Crie seu
// perfil" — coisa que quem abre este Guia já fez.
//
// `feito` lê só o estado reduzido que o GuiaModal monta (contagens e
// booleanos), e não a loja inteira: o Guia não deve redesenhar a cada
// capítulo marcado.
export const PASSOS_INICIAIS = [
  {
    id: "obra",
    titulo: "Adicione uma obra",
    texto: "O que você está lendo ou assistindo agora",
    feito: (e) => e.temObra,
    acao: { rotulo: "Adicionar", fazer: (s) => s.abrirForm() },
  },
  {
    id: "progresso",
    titulo: "Marque onde parou",
    texto: "Toque no número do capítulo no card e digite",
    feito: (e) => e.temProgresso,
  },
  {
    id: "amigo",
    titulo: "Chame um amigo",
    texto: "Pelo @nick, na aba Amigos",
    feito: (e) => e.temAmigo,
    acao: { rotulo: "Abrir Amigos", fazer: (s) => s.irParaSocial("amigos") },
  },
];

// O estado reduzido. Filme não tem capítulo: um filme marcado como
// finalizado também conta como "marcou onde parou".
export const estadoInicial = (s) => ({
  temObra: s.obras.length > 0,
  temProgresso: s.obras.some((o) => Number(o.chapter) > 0 || o.status === "finalizado"),
  // Convite mandado já conta: o passo é CHAMAR, e o aceite não depende
  // de quem chamou.
  temAmigo: (s.amizades || []).length > 0,
});

export const faltaComecar = (e) => PASSOS_INICIAIS.some((p) => !p.feito(e));
