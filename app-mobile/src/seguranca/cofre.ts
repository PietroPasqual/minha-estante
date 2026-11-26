export const LIMITE_DE_BYTES = 1600;

export type CofreNativo = {
  getItemAsync(chave: string): Promise<string | null>;
  setItemAsync(chave: string, valor: string): Promise<void>;
  deleteItemAsync(chave: string): Promise<void>;
};

export function bytesDe(texto: string): number {
  let total = 0;
  for (const ponto of texto) {
    const codigo = ponto.codePointAt(0) ?? 0;
    if (codigo < 0x80) total += 1;
    else if (codigo < 0x800) total += 2;
    else if (codigo < 0x10000) total += 3;
    else total += 4;
  }
  return total;
}

export function partir(texto: string, limite = LIMITE_DE_BYTES): string[] {
  if (limite < 4) throw new Error("limite pequeno demais para um caractere");
  const pedacos: string[] = [];
  let atual = "";
  let bytes = 0;

  for (const ponto of texto) {
    const custo = bytesDe(ponto);
    if (bytes + custo > limite) {
      pedacos.push(atual);
      atual = "";
      bytes = 0;
    }
    atual += ponto;
    bytes += custo;
  }
  if (atual !== "") pedacos.push(atual);
  return pedacos;
}

const chaveDaContagem = (chave: string) => `${chave}.n`;
const chaveDoPedaco = (chave: string, i: number) => `${chave}.${i}`;

export const VARREDURA_MAXIMA = 64;

export function criarCofre(nativo: CofreNativo, limite = LIMITE_DE_BYTES) {
  async function apagar(chave: string): Promise<void> {
    const bruta = await nativo.getItemAsync(chaveDaContagem(chave));
    const quantos = Number(bruta);
    const confiavel = bruta !== null && Number.isInteger(quantos) && quantos > 0;

    if (confiavel) {
      for (let i = 0; i < quantos; i += 1) await nativo.deleteItemAsync(chaveDoPedaco(chave, i));
    } else {
      for (let i = 0; i < VARREDURA_MAXIMA; i += 1) {
        await nativo.deleteItemAsync(chaveDoPedaco(chave, i));
      }
    }

    await nativo.deleteItemAsync(chaveDaContagem(chave));
  }

  return {
    async ler(chave: string): Promise<string | null> {
      const bruta = await nativo.getItemAsync(chaveDaContagem(chave));
      if (bruta === null) return null;
      const quantos = Number(bruta);
      if (!Number.isInteger(quantos) || quantos <= 0) {
        await apagar(chave);
        return null;
      }

      const pedacos: string[] = [];
      for (let i = 0; i < quantos; i += 1) {
        const pedaco = await nativo.getItemAsync(chaveDoPedaco(chave, i));
        if (pedaco === null) {
          await apagar(chave);
          return null;
        }
        pedacos.push(pedaco);
      }
      return pedacos.join("");
    },

    async gravar(chave: string, valor: string): Promise<void> {
      await apagar(chave);
      const pedacos = partir(valor, limite);
      for (let i = 0; i < pedacos.length; i += 1) {
        await nativo.setItemAsync(chaveDoPedaco(chave, i), pedacos[i] as string);
      }
      await nativo.setItemAsync(chaveDaContagem(chave), String(pedacos.length));
    },

    apagar,
  };
}

export type Cofre = ReturnType<typeof criarCofre>;
