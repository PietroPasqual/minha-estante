export const MAX_NIVEIS_PASTA = 8;

export const normalizarNomePasta = (nome) =>
  String(nome || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("pt-BR");

export const filhosDaPasta = (pastas, parentId = null) =>
  (pastas || [])
    .filter((pasta) => (pasta.parent_id || null) === (parentId || null))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

export function descendentesDaPasta(pastas, pastaId) {
  const ids = new Set();
  const fila = [pastaId];
  while (fila.length) {
    const atual = fila.shift();
    for (const pasta of pastas || []) {
      if (pasta.parent_id === atual && !ids.has(pasta.id)) {
        ids.add(pasta.id);
        fila.push(pasta.id);
      }
    }
  }
  return ids;
}

export function caminhoDaPasta(pastas, pastaId) {
  if (!pastaId) return [];
  const porId = new Map((pastas || []).map((pasta) => [pasta.id, pasta]));
  const caminho = [];
  const visitadas = new Set();
  let atual = porId.get(pastaId);
  while (atual && !visitadas.has(atual.id)) {
    visitadas.add(atual.id);
    caminho.unshift(atual);
    atual = atual.parent_id ? porId.get(atual.parent_id) : null;
  }
  return caminho;
}

export const podeMoverPasta = (pastas, pastaId, novoParentId) =>
  !novoParentId ||
  (novoParentId !== pastaId && !descendentesDaPasta(pastas, pastaId).has(novoParentId));

export function nomeDuplicadoEntreIrmas(pastas, nome, parentId, ignorarId = null) {
  const normalizado = normalizarNomePasta(nome);
  return (pastas || []).some(
    (pasta) =>
      pasta.id !== ignorarId &&
      (pasta.parent_id || null) === (parentId || null) &&
      normalizarNomePasta(pasta.nome) === normalizado
  );
}

export function pastaIdDaObra(obra, pastas) {
  if (obra?.pasta_id) return obra.pasta_id;
  if (!obra?.serie) return null;
  const serie = normalizarNomePasta(obra.serie);
  return (
    (pastas || []).find(
      (pasta) =>
        !pasta.parent_id &&
        normalizarNomePasta(pasta.origem_serie || pasta.nome) === serie
    )?.id || null
  );
}

export function obrasDaArvore(obras, pastas, pastaId) {
  const ids = descendentesDaPasta(pastas, pastaId);
  ids.add(pastaId);
  return (obras || []).filter((obra) => ids.has(pastaIdDaObra(obra, pastas)));
}

export function opcoesDePasta(pastas) {
  const saida = [];
  const visitar = (parentId, nivel) => {
    for (const pasta of filhosDaPasta(pastas, parentId)) {
      saida.push({ ...pasta, nivel, rotulo: `${"— ".repeat(nivel)}${pasta.nome}` });
      visitar(pasta.id, nivel + 1);
    }
  };
  visitar(null, 0);
  return saida;
}
