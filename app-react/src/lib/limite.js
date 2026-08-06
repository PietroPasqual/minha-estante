// ---------- Limite de requisição das APIs públicas ----------
// O AniList aceita 90 requisições por minuto e cai para 30 quando está
// degradado. A lista de sugestões dispara uma busca a cada pausa de
// digitação — chegar lá é mais fácil do que parece com o formulário
// aberto e o nome sendo corrigido.
//
// O problema não é o 429 em si; é o que o app fazia com ele. Um 429
// virava lista vazia, indistinguível de "não achei nada". A pessoa
// apagava uma letra, digitava de novo, e cada tentativa empurrava o
// limite mais para frente. O app pedia mais justamente quando devia
// pedir menos.

// O cabeçalho Retry-After tem dois formatos no HTTP, e servidor nenhum
// avisa qual vai mandar: segundos ("30") ou data ("Wed, 21 Oct 2015
// 07:28:00 GMT"). Devolve segundos, ou null quando não dá para saber —
// null é "não sei", diferente de 0, que é "pode ir agora".
export function segundosDeRetry(cabecalho, agora = Date.now()) {
  if (cabecalho === null || cabecalho === undefined) return null;

  const txt = String(cabecalho).trim();
  if (!txt) return null;

  if (/^\d+$/.test(txt)) return parseInt(txt, 10);

  // Sem letra nem dois-pontos não é data nenhuma — e "-5" ou "5.5" não
  // são segundos válidos. Sem esta linha o Date.parse aceitaria "-5"
  // como um ano e devolveria "pode ir agora", que é o contrário do que
  // um 429 está pedindo.
  if (!/[a-zA-Z:]/.test(txt)) return null;

  const quando = Date.parse(txt);
  if (isNaN(quando)) return null;

  // Data no passado (relógio fora de hora, resposta que demorou a
  // chegar) significa que já passou: zero, não negativo.
  return Math.max(0, Math.ceil((quando - agora) / 1000));
}

// ---------- O porteiro ----------
// Guarda até quando não se deve bater na porta. É de propósito que ele
// não faça requisição nenhuma: assim a decisão fica testável sem rede, e
// o serviço só pergunta "posso?" antes de sair.
//
//   padrao  quanto esperar quando o 429 vem sem Retry-After. Um minuto,
//           que é a janela do AniList.
//   teto    limite do que se aceita obedecer. Sem ele, um cabeçalho
//           errado (ou malicioso) de 86400 tiraria a busca do ar por um
//           dia inteiro, e o usuário não teria como destravar.
export function criarPorteiro({ padrao = 60, teto = 300 } = {}) {
  let liberadoEm = 0;

  return {
    // Segundos que ainda faltam. 0 quando está liberado — o serviço usa
    // isso para decidir, e a tela para explicar a espera.
    espera(agora = Date.now()) {
      return Math.max(0, Math.ceil((liberadoEm - agora) / 1000));
    },

    barrado(agora = Date.now()) {
      return agora < liberadoEm;
    },

    // Recebe o cabeçalho cru para o serviço não precisar saber o formato.
    barrar(cabecalho, agora = Date.now()) {
      const pedido = segundosDeRetry(cabecalho, agora);
      const segundos = Math.min(pedido === null ? padrao : Math.max(pedido, 1), teto);

      // Nunca encurta uma espera já em vigor: se duas chamadas voltarem
      // 429 quase juntas, a segunda não pode desfazer a pausa da primeira.
      liberadoEm = Math.max(liberadoEm, agora + segundos * 1000);
      return segundos;
    },

    liberar() {
      liberadoEm = 0;
    },
  };
}
