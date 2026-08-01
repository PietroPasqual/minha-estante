import { useEffect, useState } from "react";
import { buscarSugestoes } from "../services/capitulosService";

const MINIMO = 3;      // menos que isso devolve o catálogo inteiro
const ATRASO = 600;    // ms parado antes de ir à rede

// ---------- Sugestões enquanto se digita o nome ----------
// Sai do formulário porque tem três armadilhas que só aparecem quando
// alguém digita rápido, e nenhuma delas dá para ver lendo o JSX:
//   - uma busca por tecla afogaria a API (daí o atraso);
//   - a resposta de uma busca antiga pode chegar DEPOIS da nova e
//     sobrescrever o resultado certo (daí o "vivo");
//   - trocar de tela no meio deixa a resposta caindo no vazio.
export function useSugestoes(nome, ativo = true, tipo = "manga") {
  const [sugestoes, setSugestoes] = useState([]);
  const [buscando, setBuscando] = useState(false);

  useEffect(() => {
    if (!ativo || (nome || "").trim().length < MINIMO) {
      setSugestoes([]);
      setBuscando(false);
      return;
    }
    let vivo = true;
    setBuscando(true);
    const t = setTimeout(() => {
      buscarSugestoes(nome, tipo)
        .then((r) => vivo && setSugestoes(r || []))
        .catch(() => vivo && setSugestoes([]))
        .finally(() => vivo && setBuscando(false));
    }, ATRASO);

    return () => { vivo = false; clearTimeout(t); };
    // tipo entra nas dependências porque trocar de "mangá" para "anime"
    // com o nome já digitado muda o catálogo consultado — a lista antiga
    // ficaria na tela apontando para a fonte errada
  }, [nome, ativo, tipo]);

  return { sugestoes, buscando, limpar: () => setSugestoes([]) };
}
