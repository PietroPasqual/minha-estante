import { escreverJson, lerJson, remover } from "./armazenamento";

const PREFIXO = "estante:rascunho-obra:v1";
const VALIDADE = 7 * 24 * 60 * 60 * 1000;

// O usuário faz parte da chave para um rascunho nunca aparecer na conta
// de outra pessoa que use o mesmo navegador. Na edição, cada obra tem a
// sua própria gaveta. O cadastro em branco mantém a chave antiga, mas
// cada obra trazida pela descoberta tem um contexto separado por tipo
// e título. Cadastrar dentro de uma pasta também tem sua própria gaveta.
// Não removemos pontuação ou ideogramas: isto identifica um
// preenchimento específico, não é uma busca aproximada por nome.
export const chaveRascunhoObra = (userId, formAberto) => {
  if (!userId || !formAberto) return null;
  const nome = String(formAberto.name || "")
    .trim()
    .normalize("NFC");
  const origem = nome ? JSON.stringify([formAberto.tipo || "manga", nome]) : null;
  const contexto = formAberto.id
    ? `editar:${formAberto.id}`
    : formAberto.serie
      ? `pasta:${JSON.stringify([formAberto.serie, origem])}`
      : origem
        ? `descoberta:${origem}`
        : "nova";
  return `${PREFIXO}:${userId}:${contexto}`;
};

export const lerRascunhoObra = (chave, agora = Date.now()) => {
  if (!chave) return null;
  const guardado = lerJson(chave, null);
  if (!guardado || typeof guardado.dados !== "object") {
    remover(chave);
    return null;
  }
  if (!Number.isFinite(guardado.atualizadoEm) || agora - guardado.atualizadoEm > VALIDADE) {
    remover(chave);
    return null;
  }
  return guardado.dados;
};

export const salvarRascunhoObra = (chave, dados, atualizadoEm = Date.now()) => {
  if (!chave) return;
  escreverJson(chave, { atualizadoEm, dados });
};

export const limparRascunhoObra = (chave) => {
  if (chave) remover(chave);
};

export const rascunhoMudou = (atual, inicial) => JSON.stringify(atual) !== JSON.stringify(inicial);
