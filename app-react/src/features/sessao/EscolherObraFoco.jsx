import { useMemo } from "react";
import Modal from "../../components/Modal";
import Capa from "../../components/Capa";
import { useStore } from "../../store/useStore";
import { estaArquivada } from "../../lib/arquivo";
import { fmtChap, tipoDe } from "../../lib/helpers";
import "./sessao.css";

// ---------- "o que você vai ler?" ----------
// O Modo Foco universal (o botão ao lado do Guia, e o do rail no PC) não
// sabe a obra — o do card sabia. Então, sem sessão aberta, ele pergunta.
//
// ---------- por que "Lendo" primeiro, e não a estante inteira ----------
// Quem abre o Modo Foco vai LER agora, e o que está em "Lendo" é a
// resposta em 9 de 10 casos. A lista inteira transformaria uma escolha de
// um toque numa rolagem de 140 cards.
//
// Mas ela não é a única: quem tem tudo em "Começar" (estante nova, ou
// quem não usa o status) veria uma lista vazia e nenhuma saída. Por isso
// as outras entram DEPOIS das em andamento, na mesma lista, em vez de
// ficarem atrás de um segundo botão.
//
// A ordem dentro de cada grupo é a da estante em "Recentes": a obra que
// você mexeu por último primeiro, que é a que você provavelmente vai
// continuar.
const TETO = 12;

export function obrasParaFoco(obras) {
  const vivas = (obras || []).filter((o) => !estaArquivada(o) && o.status !== "finalizado");
  const recente = (a, b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0);
  const lendo = vivas.filter((o) => o.status === "lendo").sort(recente);
  const resto = vivas.filter((o) => o.status !== "lendo").sort(recente);
  return [...lendo, ...resto].slice(0, TETO);
}

export default function EscolherObraFoco() {
  const obras = useStore((s) => s.obras);
  const fechar = useStore((s) => s.fecharEscolhaFoco);
  const iniciar = useStore((s) => s.iniciarSessaoLeitura);
  const definirObra = useStore((s) => s.definirObraDaSessao);
  const temSessao = useStore((s) => !!s.sessaoLeitura);
  const abrirForm = useStore((s) => s.abrirForm);
  const lista = useMemo(() => obrasParaFoco(obras), [obras]);

  // ---------- duas portas para a mesma lista ----------
  // Com sessão correndo (o caso normal: o foco já abriu só com o
  // cronômetro e agora você quer dizer o que está lendo), a obra é
  // PENDURADA na sessão — o tempo que já correu continua correndo.
  // Sem sessão, a escolha inicia uma, que é o caminho de quem chega
  // aqui pelo card.
  const escolher = (obra) => {
    if (temSessao) definirObra(obra);
    else iniciar(obra);
    fechar();
  };

  return (
    <Modal onClose={fechar} className="sessao-escolha" rotulo="Modo Foco">
      <h2 className="display">
        {temSessao ? "Qual obra você está lendo?" : "O que você vai ler?"}
      </h2>
      {lista.length ? (
        <ul className="sessao-escolha-lista">
          {lista.map((obra) => {
            const t = tipoDe(obra);
            return (
              <li key={obra.id}>
                <button
                  type="button"
                  className="sessao-escolha-item"
                  onClick={() => escolher(obra)}
                >
                  <Capa
                    url={obra.cover_url}
                    nome={obra.name}
                    baseClass="sessao-mini-capa"
                    placeholderClassName="sessao-mini-capa sessao-mini-placeholder display"
                  />
                  <span className="sessao-escolha-txt">
                    <strong>{obra.name}</strong>
                    <small className="mono">
                      {t.unidade} {fmtChap(obra.chapter)}
                      {obra.last_chapter != null ? ` / ${fmtChap(obra.last_chapter)}` : ""}
                    </small>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        // A estante nunca usada chega aqui. Mandar de volta sem saída
        // seria o mesmo beco que o estado vazio da estante já resolve —
        // então o vazio daqui também oferece a porta.
        <p className="sessao-escolha-vazio">
          Sua estante ainda não tem uma obra em andamento para focar.{" "}
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              fechar();
              abrirForm(null);
            }}
          >
            Cadastrar a primeira
          </button>
        </p>
      )}
      <div className="modal-actions">
        <button type="button" className="btn-ghost" onClick={fechar}>
          Cancelar
        </button>
      </div>
    </Modal>
  );
}
