import { useEffect } from "react";
import { useStore } from "../store/useStore";
import { buscarPorNick } from "../services/socialService";
import { nickDoCaminho } from "../lib/perfilPorEndereco";

// ---------- estanty.com.br/pietro abre o perfil do @pietro ----------
// O endereço é uma PORTA, e não uma tela: lido uma vez, ele abre o perfil
// e sai da barra de endereço. Daí em diante quem descreve a tela é o
// `useRota`, com o endereço de sempre (`/?modal=amigo-perfil`), e o
// Voltar fecha o perfil em vez de sair do app — a mesma promessa de todo
// perfil aberto por dentro.
//
// ---------- sem sessão, espera ----------
// Todo perfil exige conta para ser visto (as políticas de `perfis` e a
// `buscar_por_nick` pedem `auth.uid()`). Sem sessão o app mostra a porta
// de entrada, que avisa de quem é o perfil, e o caminho fica na barra: o
// login é por senha, na mesma página, e não troca o endereço. Quando a
// sessão chega, `ativo` liga e o perfil abre.
//
// ---------- o caminho sai ANTES de o perfil abrir ----------
// O `useRota` monta o endereço com o `location.pathname` do momento. Se o
// perfil abrisse com `/pietro` ainda na barra, a entrada empilhada seria
// `/pietro?modal=amigo-perfil`, e cada tela seguinte carregaria o
// `/pietro` junto. Trocando primeiro, sem empilhar, a entrada da porta
// vira a raiz, e o perfil é empilhado por cima dela.
export function usePerfilPorEndereco(ativo, meuId) {
  useEffect(() => {
    if (!ativo || !meuId) return undefined;
    const nick = nickDoCaminho(location.pathname);
    if (!nick) return undefined;
    // Sair da conta, ou o efeito do StrictMode, no meio da busca: a
    // resposta que chega depois não abre nada.
    let vivo = true;

    (async () => {
      let achado = null;
      let falhou = false;
      try {
        achado = await buscarPorNick(nick);
      } catch {
        falhou = true;
      }
      if (!vivo) return;

      history.replaceState(history.state, "", `/${location.search}${location.hash}`);
      const loja = useStore.getState();
      if (achado?.user_id === meuId) loja.abrirPerfil();
      else if (achado) loja.abrirPerfilAmigo(achado.user_id, achado.display_name || `@${nick}`);
      else
        loja.mostrarToast(
          falhou
            ? `Não consegui abrir o perfil de @${nick} agora. Tente de novo em instantes.`
            : `Ninguém encontrado com o @${nick}.`
        );
    })();

    return () => {
      vivo = false;
    };
  }, [ativo, meuId]);
}
