import { normalizar } from "./helpers";

// ---------- Trilha: obras que você e algum amigo acompanham ----------
// A conta vivia dentro do componente da aba, então só existia com a aba
// aberta — e a aba do topo mostrava "0" fixo, mesmo com trilhas na tela.
// Aqui é função pura sobre duas listas: dá para contar em qualquer lugar
// e testar sem tela nem banco.

// A última obra que cada amigo mexeu (é o que a lista de amigos mostra
// embaixo do nome). No login ela vem do RPC de uma linha por amigo; no
// fallback de banco antigo, esta função também reduz a estante completa.
export function ultimaDeCada(obras) {
  const ultima = {};
  (obras || []).forEach((o) => {
    const atual = ultima[o.user_id];
    if (!atual || new Date(o.updated_at) > new Date(atual.updated_at)) ultima[o.user_id] = o;
  });
  return ultima;
}

// ---------- com quem, exatamente, você está disputando ----------
// Numa corrida o número que importa não é o absoluto, é a DIFERENÇA.
// "cap. 205" não diz nada sozinho; "1 atrás de Duller" diz o que fazer
// hoje à noite.
//
// O rival não é o primeiro da lista: é quem está ENCOSTADO em você — o
// de cima se você não lidera, o de baixo se lidera. Ficar em 4º e ver
// "199 atrás do primeiro" não é uma disputa, é um placar; ver "2 atrás
// do Zulli" é uma disputa.
function acharRival(partes) {
  const eu = partes.find((p) => p.eu);
  if (!eu) return null;
  const outros = partes.filter((p) => !p.eu);
  if (!outros.length) return null;

  // O mais PRÓXIMO, e não o vizinho na tabela: com você em 100, um amigo
  // em 105 e outro em 98, o de cima é quem a tabela mostra logo acima —
  // mas quem está encostado é o de 98. Empatados dão distância 0 e
  // ganham de todo mundo por construção.
  //
  // Entre dois à mesma distância vale o que está NA FRENTE: ultrapassar
  // é um plano para hoje à noite, defender uma vantagem não é.
  const perto = outros.reduce((melhor, p) => {
    const d = Math.abs(p.cap - eu.cap);
    const dm = Math.abs(melhor.cap - eu.cap);
    if (d !== dm) return d < dm ? p : melhor;
    return p.cap > eu.cap ? p : melhor;
  });

  const n = Math.abs(perto.cap - eu.cap);
  return {
    nome: perto.nome,
    userId: perto.userId,
    n,
    tipo: n === 0 ? "empate" : perto.cap > eu.cap ? "atras" : "frente",
  };
}

// Posição de disputa de verdade: quem empata OCUPA O MESMO lugar, e o
// próximo pula. Tirar a posição do índice da lista dava 🥇 e 🥈 para
// duas pessoas no mesmo capítulo — numa tela que existe para comparar,
// é a única coisa que não pode estar errada.
const posicaoDe = (partes, p) => partes.filter((o) => o.cap > p.cap).length + 1;

// [{ obra, partes, final, minhaPos, total, rival }], da disputa mais
// APERTADA para a mais folgada. Só entram obras que VOCÊ também tem.
//
// A ordem antiga era por quantidade de gente, e enterrava justamente o
// que vale olhar: uma obra em que você está um capítulo atrás importa
// mais do que uma de quatro pessoas em que você está duzentos na frente.
// Empate no aperto desempata pelo tamanho da corrida.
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
        {
          nome: "Você",
          eu: true,
          cap: Number(minha.chapter) || 0,
          userId: null,
          quando: minha.updated_at || null,
        },
        ...naObra.map((o) => ({
          nome: (nomes[o.user_id] && nomes[o.user_id].nome) || "Leitor",
          eu: false,
          cap: Number(o.chapter) || 0,
          userId: o.user_id,
          quando: o.updated_at || null,
        })),
      ]
        .sort((a, b) => b.cap - a.cap)
        .map((p, _i, todas) => ({ ...p, pos: posicaoDe(todas, p) }));

      const final =
        Math.max(
          Number(minha.last_chapter) || 0,
          ...naObra.map((o) => Number(o.last_chapter) || 0)
        ) || null;

      return {
        obra: minha,
        partes,
        final,
        minhaPos: partes.find((p) => p.eu).pos,
        total: partes.length,
        rival: acharRival(partes),
      };
    })
    .sort((a, b) => {
      // Sem rival não existe na prática (uma trilha só entra na lista se
      // houver ao menos um amigo na obra), mas se existisse ela é a
      // menos disputada de todas — vai para o fim.
      const apertoA = a.rival ? a.rival.n : Infinity;
      const apertoB = b.rival ? b.rival.n : Infinity;
      if (apertoA !== apertoB) return apertoA - apertoB;
      return b.total - a.total;
    });
}
