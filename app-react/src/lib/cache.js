// ---------- Cache local ----------
// Guarda a última resposta do banco para o app abrir mostrando os dados
// de sempre, em vez de uma tela vazia enquanto a rede responde. Depois a
// busca real acontece em segundo plano e a tela se atualiza sozinha.
//
// O cache nunca é a fonte da verdade: é só o que evita a espera inicial.

const PREFIXO = "cache:";
const VALIDADE = 7 * 86400000;   // 7 dias — depois disso, nem mostra

const chave = (nome, userId) => `${PREFIXO}${nome}:${userId}`;

export function lerCache(nome, userId) {
  if (!userId) return null;
  try {
    const cru = localStorage.getItem(chave(nome, userId));
    if (!cru) return null;

    const { em, dados } = JSON.parse(cru);
    if (!em || Date.now() - em > VALIDADE) return null;
    return dados;
  } catch (e) {
    return null;
  }
}

export function gravarCache(nome, userId, dados) {
  if (!userId) return;
  try {
    localStorage.setItem(chave(nome, userId), JSON.stringify({ em: Date.now(), dados }));
  } catch (e) {
    // sem espaço: limpa o cache antigo e desiste em silêncio
    limparCache();
  }
}

export function limparCache() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIXO))
      .forEach((k) => localStorage.removeItem(k));
  } catch (e) {}
}

// ---------- Dados de progresso da conta ----------
// Diferente do cache, estes não são guardados por usuário: são chaves
// soltas no aparelho. Sem limpar na saída, quem entrasse depois herdava
// a meta semanal, os capítulos "já conhecidos" e as conquistas de quem
// saiu. As preferências do APARELHO (tema, modo de visualização, aba,
// ordenação) não entram aqui de propósito — elas são de quem usa o
// aparelho, não da conta.
const CHAVES_DA_CONTA = ["caps:conhecidos", "novidades:ultima-conferida"];
const PREFIXOS_DA_CONTA = ["meta:", "achv:"];

export function limparDadosDaConta() {
  try {
    Object.keys(localStorage)
      .filter((k) => CHAVES_DA_CONTA.includes(k) || PREFIXOS_DA_CONTA.some((p) => k.startsWith(p)))
      .forEach((k) => localStorage.removeItem(k));
  } catch (e) {}
}


// ---------- Cache da estante ----------
// Guardar obras exige um cuidado: as criadas offline ainda têm id
// temporário. Se fossem para o cache, apareceriam duplicadas depois de
// sincronizar (uma com id temporário, outra com o id real do banco).
export function gravarObrasNoCache(userId, obras) {
  if (!userId) return;
  const semTemporarias = (obras || []).filter((o) => !String(o.id).startsWith("tmp_"));
  gravarCache("obras", userId, semTemporarias);
}
