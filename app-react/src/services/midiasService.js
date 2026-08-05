import { sb } from "../lib/supabase";
import { paraMidia } from "../lib/catalogo";
import { estaOffline } from "../lib/fila";

// ---------- Camada de serviço: catálogo canônico ----------
// Uma função só: pegar a obra que a pessoa escolheu na lista de
// sugestões e descobrir (ou criar) a linha correspondente em `midias`,
// devolvendo o uuid para guardar em `obras.midia_id`.
//
// ---------- a regra que manda neste arquivo ----------
// NADA aqui pode impedir alguém de salvar uma obra. Vínculo com o
// catálogo é enfeite: melhora trilha, ranking e descoberta, e a estante
// funciona inteira sem ele. Toda falha — offline, catálogo fora do ar,
// SQL ainda não rodado no painel — vira `null`, e a obra salva com
// `midia_id` nulo, exatamente como as que já existem.
//
// Por isso não há `throw` em lugar nenhum e o erro não vai para a
// tabela de erros: enquanto o `supabase/midias.sql` não for rodado,
// TODA escolha de sugestão falharia aqui, e isso encheria o registro de
// erro com uma coisa só, que já se sabe qual é.

const ESPERA = 8000;

// Sem isto, uma requisição pendurada deixa a promessa viva para sempre
// e o formulário fica esperando um vínculo que não vem.
const comLimite = (promessa, ms) =>
  Promise.race([
    promessa,
    new Promise((resolve) => setTimeout(() => resolve({ demorou: true }), ms)),
  ]);

export async function vincular(sugestao, tipo = "manga") {
  const params = paraMidia(sugestao, tipo);
  // Sugestão sem id externo ou sem título: a função do banco recusaria,
  // então nem sai daqui.
  if (!params) return null;

  // Offline nem tenta: seria esperar 8 segundos para falhar do mesmo
  // jeito. A obra vai para a fila e salva sem vínculo.
  if (estaOffline()) return null;

  try {
    const r = await comLimite(sb.rpc("vincular_midia", params), ESPERA);

    if (r && r.demorou) {
      console.warn("[estante] catálogo demorou demais; obra salva sem vínculo.");
      return null;
    }
    if (!r || r.error) {
      // O caso mais provável aqui não é bug: é o supabase/midias.sql
      // ainda não ter sido rodado no painel.
      console.warn("[estante] não deu para vincular ao catálogo:", r && r.error && r.error.message);
      return null;
    }
    return r.data || null;
  } catch (e) {
    console.warn("[estante] catálogo indisponível; obra salva sem vínculo.");
    return null;
  }
}
