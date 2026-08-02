import { semCredenciais } from "../lib/supabase";

// ---------- Aviso de app sem configuração ----------
// Aparece quando o build saiu sem VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY.
// Nesse estado o cliente aponta para um domínio que não existe, então
// TODA requisição falha com "Failed to fetch" — inclusive o login, que é
// onde a pessoa esbarra primeiro. Sem este aviso, o motivo real fica só
// no console do navegador, onde ninguém procura.
//
// Fica fora do App de propósito (é montado no main.jsx): assim aparece
// também na tela de carregamento e na estante pública, que saem do App
// por caminhos próprios antes de chegar na tela de entrada.
export default function AvisoConfig() {
  if (!semCredenciais) return null;

  return (
    <div className="aviso-config" role="alert">
      <strong>App sem configuração.</strong>{" "}
      Faltam as credenciais do Supabase, então nenhuma requisição chega ao
      banco — o login vai falhar com “Failed to fetch”.
      <span className="aviso-config-como">
        Publicação: defina <code>VITE_SUPABASE_URL</code> e{" "}
        <code>VITE_SUPABASE_ANON_KEY</code> no painel do Netlify e{" "}
        <strong>rode um deploy novo</strong> — o Vite embute os valores no
        build, então salvar sozinho não resolve. Na sua máquina: copie o{" "}
        <code>.env.example</code> para <code>.env</code>.
      </span>
    </div>
  );
}
