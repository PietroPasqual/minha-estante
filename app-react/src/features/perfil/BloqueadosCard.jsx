import { useEffect, useState } from "react";
import { useStore } from "../../store/useStore";
import { nomesDe } from "../../services/socialService";

// ---------- Quem você bloqueou ----------
// ---------- por que esta tela é OBRIGATÓRIA, e não um extra ----------
// É o único caminho para desbloquear. Assim que o bloqueio existe, a
// RLS de `perfis` esconde a pessoa — o perfil dela deixa de abrir, a
// busca por @nick não a acha, e o menu "⋯" onde estava o botão some
// junto. Sem esta lista, bloquear seria uma porta de mão única.
//
// ---------- o nome vem de onde dá, e às vezes não vem ----------
// Pelo mesmo motivo: as políticas de `perfis` escondem o bloqueado, e o
// `nomesDe` volta sem ele. Quando isso acontece a linha mostra o começo
// do id em vez de um espaço vazio — feio de propósito, e melhor que uma
// lista de linhas em branco onde não dá para saber qual botão é de quem.
//
// Guardar o nome dentro da tabela `bloqueios` resolveria a estética e
// criaria um problema pior: uma cópia do nome de alguém, num lugar que
// essa pessoa não controla e não pode corrigir quando trocar de nome.
export default function BloqueadosCard() {
  const bloqueados = useStore((s) => s.bloqueados);
  const desbloquearPessoa = useStore((s) => s.desbloquearPessoa);
  const nomes = useStore((s) => s.nomes);
  const [buscados, setBuscados] = useState({});
  const [soltando, setSoltando] = useState(null);

  const ids = bloqueados instanceof Set ? [...bloqueados] : [];

  useEffect(() => {
    if (!ids.length) return;
    let vivo = true;
    // Falha em silêncio: sem nome a lista ainda funciona, e o botão de
    // desbloquear é o que ela existe para oferecer.
    nomesDe(ids)
      .then((n) => vivo && setBuscados(n || {}))
      .catch(() => {});
    return () => {
      vivo = false;
    };
    // A string, e não o array: `ids` é recriado a cada render e um array
    // novo com o mesmo conteúdo dispararia o efeito para sempre.
  }, [ids.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  // `null` é "ainda não carregou" e some da tela; lista vazia também
  // some. Um cartão dizendo "você não bloqueou ninguém" é ruído numa
  // aba que já é longa — quem nunca bloqueou não precisa saber que dá.
  if (!(bloqueados instanceof Set) || ids.length === 0) return null;

  const soltar = async (id) => {
    setSoltando(id);
    await desbloquearPessoa(id);
    setSoltando(null);
  };

  return (
    <div className="field">
      <span className="rotulo-grupo" id="g-bloqueados">
        Bloqueados
      </span>
      <div role="group" aria-labelledby="g-bloqueados">
        {ids.map((id) => {
          const info = nomes[id] || buscados[id];
          const nome = info?.nome;
          return (
            <div className="bloqueado-linha" key={id}>
              <span className="bloqueado-quem">
                {nome || "Pessoa bloqueada"}
                <span>{nome ? info.nick || "" : `id ${id.slice(0, 8)}…`}</span>
              </span>
              <button
                type="button"
                className="chip"
                onClick={() => soltar(id)}
                disabled={soltando === id}
              >
                {soltando === id ? "Desbloqueando…" : "Desbloquear"}
              </button>
            </div>
          );
        })}
      </div>
      <div className="fetch-hint" style={{ marginTop: 6 }}>
        Desbloquear devolve a visibilidade dos dois lados. A amizade e o seguir não voltam.
      </div>
    </div>
  );
}
