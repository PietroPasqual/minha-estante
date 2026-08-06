import { normalizar } from "./helpers";

// ---------- Trilha: obras que você e algum amigo acompanham ----------
// A conta vivia dentro do componente da aba, então só existia com a aba
// aberta — e a aba do topo mostrava "0" fixo, mesmo com trilhas na tela.
// Aqui é função pura sobre duas listas: dá para contar em qualquer lugar
// e testar sem tela nem banco.

// A última obra que cada amigo mexeu (é o que a lista de amigos mostra
// embaixo do nome). Sai da mesma busca da trilha, em vez de uma consulta
// só para isso.
export function ultimaDeCada(obras) {
  const ultima = {};
  (obras || []).forEach((o) => {
    const atual = ultima[o.user_id];
    if (!atual || new Date(o.updated_at) > new Date(atual.updated_at)) ultima[o.user_id] = o;
  });
  return ultima;
}

// [{ obra, partes: [{nome, eu, cap}], final }], da mais disputada para a
// menos. Só entram obras que VOCÊ também tem.
export function montarTrilhas(minhasObras, obrasAmigos, nomes = {}) {
  const minhas = {};
  (minhasObras || []).forEach((it) => {
    minhas[normalizar(it.name)] = it;
  });

  const juntas = {};
  (obrasAmigos || []).forEach((o) => {
    const k = normalizar(o.name);
    if (!minhas[k]) return;
    (juntas[k] = juntas[k] || []).push(o);
  });

  return Object.entries(juntas)
    .map(([k, naObra]) => {
      const minha = minhas[k];
      const partes = [
        { nome: "Você", eu: true, cap: Number(minha.chapter) || 0 },
        ...naObra.map((o) => ({
          nome: (nomes[o.user_id] && nomes[o.user_id].nome) || "Leitor",
          eu: false,
          cap: Number(o.chapter) || 0,
        })),
      ].sort((a, b) => b.cap - a.cap);

      const final =
        Math.max(
          Number(minha.last_chapter) || 0,
          ...naObra.map((o) => Number(o.last_chapter) || 0)
        ) || null;

      return { obra: minha, partes, final };
    })
    .sort((a, b) => b.partes.length - a.partes.length);
}
