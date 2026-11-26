import { local, type Local } from "@/dados/local";
import { registrar } from "@/seguranca/logger";

// ---------- o que as conquistas precisam do servidor (Passo 12b, ADR 0038) ----------
// Cinco conquistas dependem do que o aparelho não guarda: amigos aceitos
// (Sociável, Rede formada), grupos (Em boa companhia, Comunidade) e obras
// trazidas da estante de um amigo (Boa indicação — a coluna
// `compartilhada_de` não desce). A Meta batida precisa do alvo da semana,
// que mora em `metas`. São quatro contagens da PRÓPRIA conta, sem uma linha
// de dado de ninguém: a resposta é só o número.
//
// A última resposta fica guardada no aparelho, por conta: sem rede, a tela
// mostra o que o servidor disse da última vez, e diz de quando. Sem resposta
// nenhuma, as cinco aparecem como "falta conferir" — e não trancadas, que
// seria afirmar que a pessoa não tem o que talvez tenha.
export type Contagens = {
  amigos: number;
  grupos: number;
  importadas: number;
  // o alvo da meta semanal; `metas` sem linha é o padrão do banco, 30
  alvo: number;
  em: string;
};

export type Contagem = { count: number | null; error: { message?: string } | null };

export type FonteDasContagens = {
  amigos(userId: string): Promise<Contagem>;
  grupos(userId: string): Promise<Contagem>;
  importadas(userId: string): Promise<Contagem>;
  alvo(userId: string): Promise<number | null>;
};

export const ALVO_DO_BANCO = 30;

export const chaveDasContagens = (userId: string) => `conquistas:contagens:${userId}`;

const numero = (c: Contagem, qual: string): number => {
  if (c.error) throw new Error(`a contagem de ${qual} falhou: ${c.error.message ?? "erro"}`);
  // `Number(null)` é 0: sem esta guarda, a contagem que não veio viraria
  // "nenhum amigo" — o número inventado que esta função existe para evitar.
  if (typeof c.count !== "number" || !Number.isInteger(c.count) || c.count < 0) {
    throw new Error(`a contagem de ${qual} não veio`);
  }
  return c.count;
};

export async function buscarContagens(
  fonte: FonteDasContagens,
  userId: string,
  armazem: Local = local,
  agora: () => number = Date.now
): Promise<Contagens> {
  const [amigos, grupos, importadas, alvo] = await Promise.all([
    fonte.amigos(userId),
    fonte.grupos(userId),
    fonte.importadas(userId),
    fonte.alvo(userId),
  ]);
  const contagens: Contagens = {
    amigos: numero(amigos, "amigos"),
    grupos: numero(grupos, "grupos"),
    importadas: numero(importadas, "obras importadas"),
    alvo: alvo ?? ALVO_DO_BANCO,
    em: new Date(agora()).toISOString(),
  };
  try {
    await armazem.gravar(chaveDasContagens(userId), JSON.stringify(contagens));
  } catch (erro) {
    // Guardar é conveniência: a resposta vale para esta abertura do mesmo
    // jeito.
    registrar.aviso("não deu para guardar as contagens das conquistas", erro);
  }
  return contagens;
}

// O que veio do aparelho é dado, e não promessa: guardado torto é "nada".
export function lerContagens(bruto: string | null): Contagens | null {
  if (!bruto) return null;
  try {
    const c = JSON.parse(bruto) as Record<string, unknown>;
    const inteiro = (v: unknown) =>
      Number.isInteger(v) && (v as number) >= 0 ? (v as number) : null;
    const amigos = inteiro(c.amigos);
    const grupos = inteiro(c.grupos);
    const importadas = inteiro(c.importadas);
    const alvo = inteiro(c.alvo);
    if (amigos === null || grupos === null || importadas === null || alvo === null) return null;
    if (typeof c.em !== "string") return null;
    return { amigos, grupos, importadas, alvo, em: c.em };
  } catch {
    return null;
  }
}

export type Resultado = { contagens: Contagens | null; aoVivo: boolean };

// O servidor primeiro; se ele não responde, o que ficou guardado; se nada
// ficou, `null`.
export async function contagensDaConta(
  fonte: FonteDasContagens,
  userId: string,
  armazem: Local = local
): Promise<Resultado> {
  try {
    return { contagens: await buscarContagens(fonte, userId, armazem), aoVivo: true };
  } catch (erro) {
    registrar.aviso("as contagens das conquistas não vieram do servidor", erro);
    try {
      return {
        contagens: lerContagens(await armazem.ler(chaveDasContagens(userId))),
        aoVivo: false,
      };
    } catch (erroLocal) {
      registrar.aviso("nem as contagens guardadas das conquistas", erroLocal);
      return { contagens: null, aoVivo: false };
    }
  }
}

// ---------- a Coruja não fecha ----------
// A conquista sai das leituras entre 0h e 5h, e o aparelho só guarda os
// últimos 182 dias: sem marca, ela trancaria de novo seis meses depois. A
// web resolve com a marca `achv:coruja` no navegador; aqui a marca é da
// conta, neste aparelho, e apagar a conta a leva junto.
export const chaveDaCoruja = (userId: string) => `conquistas:coruja:${userId}`;

export async function corujaMarcada(userId: string, armazem: Local = local): Promise<boolean> {
  try {
    return (await armazem.ler(chaveDaCoruja(userId))) === "1";
  } catch (erro) {
    registrar.aviso("não deu para ler a marca da coruja", erro);
    return false;
  }
}

export async function marcarCoruja(userId: string, armazem: Local = local): Promise<void> {
  try {
    await armazem.gravar(chaveDaCoruja(userId), "1");
  } catch (erro) {
    registrar.aviso("não deu para guardar a marca da coruja", erro);
  }
}

// ---------- a Precavido (Passo 12f, ADR 0042) ----------
// Abre quando a pessoa exporta a estante NESTE aparelho e o sistema
// confirma que o arquivo foi salvo ou mandado. A marca da web é do
// navegador e não chega aqui: o backup feito lá o app não tem como saber.
export const chaveDoBackup = (userId: string) => `conquistas:backup:${userId}`;

export async function backupMarcado(userId: string, armazem: Local = local): Promise<boolean> {
  try {
    return (await armazem.ler(chaveDoBackup(userId))) === "1";
  } catch (erro) {
    registrar.aviso("não deu para ler a marca do backup", erro);
    return false;
  }
}

export async function marcarBackup(userId: string, armazem: Local = local): Promise<void> {
  try {
    await armazem.gravar(chaveDoBackup(userId), "1");
  } catch (erro) {
    registrar.aviso("não deu para guardar a marca do backup", erro);
  }
}
