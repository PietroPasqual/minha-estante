import { useEffect } from "react";
import { useStore } from "../../store/useStore";
import { colecoesOrfas } from "../../lib/colecoes";

// ---------- Listas publicadas que não existem mais ----------
// Ilha em Configurações, e ela some sozinha quando não há o que mostrar.
//
// ---------- o buraco que este cartão tapa ----------
// O controle de publicar mora na tela da PASTA. Se a pasta deixar de
// existir — a pessoa renomeou a coleção, ou tirou obras até sobrar uma,
// ou arquivou —, a linha continua marcada como publicada e não há mais
// tela onde desligá-la.
//
// O link já não entrega nada: nenhuma obra tem mais aquele nome em
// `serie`, a consulta não acha ninguém e a página diz "não encontrada".
// Ou seja, não há vazamento. O que há é uma pessoa sem como arrumar o
// próprio estado, e é isso que se conserta aqui.
export default function ListasOrfasCard() {
  const obras = useStore((s) => s.obras);
  const colecoes = useStore((s) => s.colecoes);
  const ocupada = useStore((s) => s.colecaoOcupada);
  const carregarColecoes = useStore((s) => s.carregarColecoes);
  const removerColecao = useStore((s) => s.removerColecao);

  useEffect(() => {
    carregarColecoes();
  }, [carregarColecoes]);

  // `null` é "ainda não busquei": não dá para dizer que não há órfã
  // antes de saber, e um cartão que aparece e some é pior do que um que
  // demora a aparecer.
  const orfas = colecoes === null ? [] : colecoesOrfas(obras, colecoes);
  if (!orfas.length) return null;

  return (
    <div className="field">
      <span className="rotulo-grupo" id="g-orfas">
        Listas publicadas sem coleção <span className="label-hint">(o link já não abre)</span>
      </span>
      <p className="label-hint">
        Estas coleções foram publicadas e depois renomeadas ou desfeitas. O link não mostra mais
        nada; remover apaga o endereço de vez.
      </p>
      <div className="chips" role="group" aria-labelledby="g-orfas">
        {orfas.map((nome) => (
          <button
            type="button"
            className="chip"
            key={nome}
            onClick={() => removerColecao(nome)}
            disabled={ocupada.has(nome)}
            title={`Remover a lista publicada "${nome}"`}
          >
            {nome} ✕
          </button>
        ))}
      </div>
    </div>
  );
}
