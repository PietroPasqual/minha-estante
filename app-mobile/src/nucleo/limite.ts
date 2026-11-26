// ---------- limite de requisição das APIs públicas ----------
// O problema não é o 429 em si; é o que se faz com ele. Um 429 virando
// lista vazia é indistinguível de "não achei nada": a pessoa apaga uma
// letra, digita de novo, e cada tentativa empurra o limite mais para
// frente. O app pediria mais justamente quando devia pedir menos.

// O Retry-After tem dois formatos no HTTP, e servidor nenhum avisa qual vai
// mandar: segundos ("30") ou data ("Wed, 21 Oct 2015 07:28:00 GMT").
// Devolve segundos, ou null quando não dá para saber — null é "não sei",
// diferente de 0, que é "pode ir agora".
export function segundosDeRetry(
  cabecalho: string | null | undefined,
  agora: number = Date.now()
): number | null {
  if (cabecalho === null || cabecalho === undefined) return null;

  const txt = String(cabecalho).trim();
  if (!txt) return null;

  if (/^\d+$/.test(txt)) return parseInt(txt, 10);

  // Sem letra nem dois-pontos não é data nenhuma — e "-5" ou "5.5" não são
  // segundos válidos. Sem esta linha o Date.parse aceitaria "-5" como ano e
  // devolveria "pode ir agora", que é o contrário do que um 429 pede.
  if (!/[a-zA-Z:]/.test(txt)) return null;

  const quando = Date.parse(txt);
  if (Number.isNaN(quando)) return null;

  // Data no passado (relógio fora de hora, resposta que demorou a chegar)
  // significa que já passou: zero, e não negativo.
  return Math.max(0, Math.ceil((quando - agora) / 1000));
}

// ---------- o porteiro ----------
// De propósito ele não faz requisição nenhuma: assim a decisão fica
// testável sem rede, e quem chama só pergunta "posso?" antes de sair.
//
//   padrao  quanto esperar quando o 429 vem sem Retry-After.
//   teto    limite do que se aceita obedecer. Sem ele, um cabeçalho errado
//           (ou malicioso) de 86400 tiraria a busca do ar por um dia
//           inteiro, e a pessoa não teria como destravar.
export function criarPorteiro({ padrao = 60, teto = 300 } = {}) {
  let liberadoEm = 0;

  return {
    espera(agora: number = Date.now()): number {
      return Math.max(0, Math.ceil((liberadoEm - agora) / 1000));
    },

    barrado(agora: number = Date.now()): boolean {
      return agora < liberadoEm;
    },

    barrar(cabecalho: string | null | undefined, agora: number = Date.now()): number {
      const pedido = segundosDeRetry(cabecalho, agora);
      const segundos = Math.min(teto, pedido === null ? padrao : Math.max(0, pedido));
      liberadoEm = Math.max(liberadoEm, agora + segundos * 1000);
      return segundos;
    },

    liberar(): void {
      liberadoEm = 0;
    },
  };
}

export type Porteiro = ReturnType<typeof criarPorteiro>;
