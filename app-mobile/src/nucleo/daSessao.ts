// ---------- o que vale só para a sessão em que foi lido (Passo 14a) ----------
// A tela Ler guarda duas coisas lidas do aparelho por causa de UMA sessão:
// a soma dos capítulos desde que ela começou, e a obra dela. Antes, quando
// a sessão acabava, um efeito zerava o guardado no próprio corpo — o que
// desenhava a tela duas vezes seguidas (o aviso `set-state-in-effect` do
// React). Agora o guardado leva a chave da sessão a que pertence, e vale
// só enquanto a chave for a mesma: sessão nova, ou nenhuma, cai no padrão
// sem ninguém precisar apagar nada.
export type DaChave<T> = { chave: string; valor: T };

export function valorDaChave<T>(guardado: DaChave<T> | null, chave: string | null, padrao: T): T {
  return guardado !== null && guardado.chave === chave ? guardado.valor : padrao;
}

// A soma do progresso desde o começo da sessão. Instante contra instante:
// as leituras que descem do servidor vêm como "+00:00" e as gravadas aqui
// como "Z", e comparar o TEXTO das duas erraria na fronteira.
export function somaDesde(
  linhas: readonly { created_at: string; delta: number }[],
  desde: number
): number {
  return linhas.filter((l) => Date.parse(l.created_at) >= desde).reduce((t, l) => t + l.delta, 0);
}
