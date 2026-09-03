import { useEffect } from "react";
import { useStore } from "../../store/useStore";
import { opcoesDaColecao, tokenDaColecao } from "../../lib/colecoes";
import { compartilhar } from "../../lib/navegador";
import "./estante.css";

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
  const definirColecao = useStore((s) => s.definirColecao);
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

  const estado = opcoesDaColecao(obras, colecoes, nome);
  // Coleção que não dá para publicar e não está publicada: nada a
  // oferecer. Acontece na tela do Arquivo, onde a "pasta" aberta é só de
  // arquivadas — e lista publicada não leva arquivada.
  if (!estado) return null;

  const dicaAtual = (estado.opcoes.find(([v]) => v === estado.atual) || [])[2] || "";

  const token = tokenDaColecao(colecoes, nome);
  const link = token ? `${location.origin}${location.pathname}?lista=${token}` : "";

  // ---------- a folha do sistema, quando existir ----------
  // No celular, copiar é o primeiro de quatro passos ("abra o app, cole,
  // envie"). A folha do sistema faz em um. No PC, e onde a API não
  // existe, o `compartilhar` cai sozinho no copiar de sempre.
  //
  // Os quatro retornos viram três respostas na tela: quem compartilhou
  // já viu o app de destino abrir e não precisa de aviso; quem cancelou
  // desistiu de propósito, e um toast ali seria discordar dela.
  const copiar = async () => {
    const r = await compartilhar({
      titulo: "Estanty",
      texto: `${nome} — minha lista no Estanty`,
      url: link,
    });
    if (r === "compartilhado" || r === "cancelado") return;
    mostrarToast(
      r === "copiado" ? "Link copiado!" : "Não consegui copiar — selecione e copie o link acima."
    );
  };

  return (
    <div className="pasta-publicar">
      {/* Três chips e não um interruptor: os estados são exclusivos e
          nenhum é "o contrário" dos outros. Os rótulos vêm de
          lib/colecoes.js — se cada tela escrevesse o seu, duas telas
          acabariam dizendo coisas diferentes sobre o mesmo estado. */}
      <span className="rotulo-grupo" id="g-lista">
        Quem vê esta lista
      </span>
      <div className="chips" role="group" aria-labelledby="g-lista">
        {estado.opcoes.map(([v, rotulo, dica]) => (
          <button
            key={v}
            type="button"
            className={`chip ${estado.atual === v ? "on c-fav" : ""}`}
            aria-pressed={estado.atual === v}
            onClick={() => definirColecao(nome, v)}
            disabled={ocupada.has(nome)}
            title={dica}
          >
            {rotulo}
          </button>
        ))}
      </div>
      {/* A explicação é do estado QUE ESTÁ VALENDO, não do que o botão
          faria: quem já publicou quer saber quem está vendo. */}
      <span className="pasta-publicar-hint">{dicaAtual}</span>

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
