import { local } from "@/dados/local";
import { obterCliente } from "@/dados/supabase";
import { fonteDaDescoberta } from "@/recursos/descobrir/contexto";
import { criarFonteDeEpisodios, type FonteDeEpisodios } from "@/recursos/assistindo/peloEpisodio";

// A fonte de verdade da conferência pelo episódio: a Edge Function
// `buscar-tmdb` (a chave do TMDB fica no servidor), o vínculo do catálogo
// compartilhado e o cache no banco local do aparelho.
let fonte: FonteDeEpisodios | null = null;

export function fonteDeEpisodios(): FonteDeEpisodios {
  if (fonte) return fonte;
  const cliente = obterCliente();
  fonte = criarFonteDeEpisodios({
    invocar: async (nome, corpo) => cliente.functions.invoke(nome, { body: corpo }),
    midias: (ids, colunas) => fonteDaDescoberta().midias(ids, colunas),
    local,
  });
  return fonte;
}
