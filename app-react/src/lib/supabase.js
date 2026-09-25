import { createClient } from "@supabase/supabase-js";
import { criarFetchQueRenova } from "./sessaoRecusada";

// ---------- Cliente do Supabase ----------
// As credenciais vêm do ambiente: arquivo .env aqui, painel da
// Cloudflare Pages na publicação. O .env.example lista os nomes, sem os
// valores.
//
// Sobre a "anon key": ela é PÚBLICA por natureza — vai junto com o
// JavaScript para o navegador de qualquer visitante, não há como
// escondê-la. Quem protege os dados é a RLS do banco, não o sigilo da
// chave. Tirá-la do código serve para outra coisa: poder apontar para um
// projeto de testes sem editar arquivo, e não obrigar quem clona o
// repositório a mexer no banco de produção.

const URL = import.meta.env.VITE_SUPABASE_URL;
const CHAVE = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Quem lê isto é o AvisoConfig, que põe o motivo NA TELA. Só o
// console.error abaixo não bastava: o site já foi ao ar uma vez sem as
// variáveis, e quem tentou entrar viu "Failed to fetch" — a mensagem do
// navegador para um domínio que não existe, que não diz nada a ninguém.
export const semCredenciais = !URL || !CHAVE;

if (semCredenciais) {
  // Sem lançar exceção de propósito: um throw aqui, no import, deixaria
  // a tela branca e sem explicação. Assim o app carrega, as requisições
  // falham com os avisos que ele já sabe mostrar, e o motivo fica escrito
  // no console.
  console.error(
    "[Estanty] Faltam as credenciais do Supabase.\n" +
      "Crie um arquivo .env dentro de app-react/ com:\n" +
      "  VITE_SUPABASE_URL=...\n" +
      "  VITE_SUPABASE_ANON_KEY=...\n" +
      "(copie o .env.example). Na publicação, as mesmas variáveis vão no " +
      "painel da Cloudflare Pages, em Settings › Variables and Secrets — e " +
      "Production e Preview são ambientes SEPARADOS: definir num não vale " +
      "para o outro."
  );
}

// ---------- o 401 de um token que o aparelho acha válido ----------
// Todo pedido do app (tabelas, funções, fotos) passa por este fetch. Um
// 401 com token de usuário renova a sessão uma vez e repete o pedido —
// ver lib/sessaoRecusada.js, e o relógio atrasado que o motivou.
// `sb` só é lido quando um 401 chega, bem depois de este módulo carregar.
const fetchQueRenova = criarFetchQueRenova({
  renovar: async () => {
    const { data, error } = await sb.auth.refreshSession();
    return error ? null : (data?.session?.access_token ?? null);
  },
});

// O endereço de reserva não existe: as chamadas falham como falha de
// rede, que é o caminho que o app já trata.
export const sb = createClient(
  URL || "https://sem-credenciais.invalid",
  CHAVE || "sem-credenciais",
  { global: { fetch: fetchQueRenova } }
);
