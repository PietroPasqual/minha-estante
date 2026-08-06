// ---------- Fatia: social ----------
// Amizades, grupos, nomes e o que cada amigo está lendo agora.
//
// AMIZADE É MÚTUA, e o app inteiro depende disso
// `amizades` guarda `de`/`para`/`status`, e só o par com status "aceita"
// libera chat, trilha e ranking. Não existe "seguir" unilateral aqui —
// se um dia existir, será tabela separada, não um status novo nesta.
//
// UMA BUSCA SÓ PARA DUAS TELAS
// `obrasDeVarios` alimenta a trilha E a linha "está lendo X" da lista de
// amigos. Eram duas consultas à mesma tabela, e a da trilha só rodava
// com a aba aberta — por isso o contador do topo mostrava 0 mesmo
// havendo obras em comum.
//
// O CACHE APARECE ANTES DA REDE
// `carregarSocial` mostra o que estava guardado e só depois busca. Sem
// isso, abrir a aba Social logo após o login dava uma tela vazia por um
// segundo. O `socialBuscadoEm` evita repetir a busca nesse intervalo.

import * as socialService from "../services/socialService";
import * as chatService from "../services/chatService";
import { ultimaDeCada } from "../lib/trilha";
import { lerCache, gravarCache } from "../lib/cache";

let socialBuscadoEm = 0; // quando o social foi carregado pela última vez

export const criarSocialSlice = (set, get) => ({
  // --- social (vai para socialSlice) ---
  naoLidas: [], // ids de amigos com mensagem não lida

  atividade: {}, // user_id -> última obra mexida
  obrasAmigos: null, // estantes dos amigos (null = ainda carregando)
  visitas: 0, // visualizações da sua estante
  amizades: [],
  nomes: {}, // user_id -> { nome, nick }
  grupos: [],
  membrosGrupo: {}, // grupo_id -> [user_id]
  marcarNaoLida: (id) => set({ naoLidas: [...new Set([...get().naoLidas, id])] }),
  carregarSocial: async (forcar = false) => {
    const { user } = get();
    if (!user) return;
    // evita repetir a busca quando a aba Social abre logo após o login
    if (!forcar && Date.now() - socialBuscadoEm < 30000) return;
    socialBuscadoEm = Date.now();
    // dados de antes aparecem na hora; a busca real vem logo atrás
    const salvo = lerCache("social", user.id);
    if (salvo) set(salvo);

    try {
      // amizades e grupos não dependem um do outro: buscam juntos
      const [amizades, { grupos, membros }] = await Promise.all([
        socialService.listarAmizades(),
        socialService.listarGrupos(user.id),
      ]);
      const ids = [...new Set(amizades.map((a) => socialService.outroLado(a, user.id)))];
      const nomes = await socialService.nomesDe(ids);

      const social = { amizades, nomes, grupos, membrosGrupo: membros };
      set(social);
      gravarCache("social", user.id, social);

      // complementos que não devem travar a tela
      const aceitos = amizades
        .filter((a) => a.status === "aceita")
        .map((a) => socialService.outroLado(a, user.id));
      // uma busca só: as estantes dos amigos alimentam a trilha E a linha
      // "está lendo X" da lista. Eram duas consultas à mesma tabela, e a
      // da trilha só acontecia com a aba aberta — por isso a aba do topo
      // mostrava 0 mesmo havendo obras em comum.
      socialService
        .obrasDeVarios(aceitos)
        .then((obrasAmigos) => set({ obrasAmigos, atividade: ultimaDeCada(obrasAmigos) }))
        .catch(() => set({ obrasAmigos: [] }));
      socialService
        .totalVisitas()
        .then((visitas) => set({ visitas }))
        .catch(() => {});
    } catch (e) {
      get().mostrarToast("Não foi possível carregar o social.");
    }
  },

  // Envia a recomendação como mensagem no chat com o amigo.
  enviarRecomendacao: async (amigoId, obra, nomeAmigo) => {
    const texto =
      `📚 Recomendo: ${obra.name}` +
      (obra.rating ? ` (dei ${obra.rating}/10)` : "") +
      (obra.link ? `\n${obra.link}` : "");
    try {
      await chatService.enviarMensagem(amigoId, texto);
      set({ recomendando: null });
      get().mostrarToast(`Recomendação enviada para ${nomeAmigo}.`);
    } catch (e) {
      get().mostrarToast(e.message || "Não foi possível enviar.");
    }
  },
});
