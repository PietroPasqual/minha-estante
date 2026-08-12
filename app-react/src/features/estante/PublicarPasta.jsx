import { useEffect } from "react";
import { useStore } from "../../store/useStore";
import { acaoDaColecao, tokenDaColecao } from "../../lib/colecoes";
import { copiarTexto } from "../../lib/navegador";

// ---------- Publicar a pasta aberta ----------
// Ilha dentro da tela da pasta: só recebe o nome, e busca o resto no
// store. Mesma forma do EstantePublicaCard, e pelo mesmo motivo — quem
// mexe em link público não precisa de nada da lista de obras ao redor.
//
// ---------- por que o controle mora AQUI ----------
// Publicar é sobre esta coleção, e a tela da coleção é esta. Uma lista
// de "suas coleções" em Configurações obrigaria a pessoa a sair da
// pasta, achar o nome no meio de outros e voltar — e o nome é a única
// coisa que identifica a coleção, porque coleção não tem id.
export default function PublicarPasta({ nome }) {
  const obras = useStore((s) => s.obras);
  const colecoes = useStore((s) => s.colecoes);
  const ocupada = useStore((s) => s.colecaoOcupada);
  const carregarColecoes = useStore((s) => s.carregarColecoes);
  const alternarColecao = useStore((s) => s.alternarColecao);
  const mostrarToast = useStore((s) => s.mostrarToast);

  // Preguiçoso: quem nunca abre uma pasta nunca paga esta consulta. A
  // janela de 30s do store cuida de abrir e fechar a pasta várias vezes.
  useEffect(() => {
    carregarColecoes();
  }, [carregarColecoes]);

  // `null` é "ainda não sei" — e desenhar aqui seria escrever "Publicar"
  // em cima de uma coleção que já está publicada, até a resposta chegar.
  // Espaço vazio por meio segundo é melhor do que dizer o contrário do
  // que é verdade.
  if (colecoes === null) return null;

  const acao = acaoDaColecao(obras, colecoes, nome);
  // Coleção que não dá para publicar e não está publicada: nada a
  // oferecer. Acontece na tela do Arquivo, onde a "pasta" aberta é só de
  // arquivadas — e lista publicada não leva arquivada.
  if (!acao) return null;

  const token = tokenDaColecao(colecoes, nome);
  const link = token ? `${location.origin}${location.pathname}?lista=${token}` : "";

  const copiar = async () => {
    const ok = await copiarTexto(link);
    mostrarToast(ok ? "Link copiado!" : "Não consegui copiar — selecione e copie o link acima.");
  };

  return (
    <div className="pasta-publicar">
      <button
        type="button"
        className={`chip ${acao.acao === "despublicar" ? "on c-fav" : ""}`}
        onClick={() => alternarColecao(nome)}
        disabled={ocupada.has(nome)}
        title={acao.titulo}
      >
        {acao.rotulo}
      </button>
      <span className="pasta-publicar-hint">
        {acao.acao === "despublicar"
          ? "Quem tiver o link vê esta lista, sem precisar de conta."
          : "Cria um link só de leitura desta coleção."}
      </span>

      {link && (
        <div className="share-row">
          <input className="share-input mono" readOnly value={link} aria-label="Link da lista" />
          <button type="button" className="btn-ghost" onClick={copiar}>
            Copiar
          </button>
        </div>
      )}
    </div>
  );
}
