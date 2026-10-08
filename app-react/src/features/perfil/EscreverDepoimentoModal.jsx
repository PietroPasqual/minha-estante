import { useState } from "react";
import Modal from "../../components/Modal";
import { useStore } from "../../store/useStore";
import { guardaDeConta } from "../../lib/conta";
import { LIMITE_DEPOIMENTO, problemaNoTexto } from "../../lib/depoimentos";
import { censurar, encontrarPalavrao } from "../../lib/moderacao";
import * as depoimentoService from "../../services/depoimentoService";
import "./perfil.css";

// ---------- Escrever (ou reescrever) um depoimento ----------
// Abre pelo botão do `DepoimentosCard` no perfil de um amigo. O alvo
// chega pronto na loja (`depoimentoAberto`): o perfil em que se
// escreve, o nome de quem é dono dele e, na edição, a linha que existe.
//
// ---------- o que esta tela NÃO decide ----------
// Se a pessoa é amiga, se há bloqueio, se já escreveu, se passou do
// teto do dia — tudo isso é gatilho no banco (supabase/depoimentos.sql),
// e é lá que precisa ser, porque a chamada se monta à mão com a chave
// anon. O que chega de volta são frases prontas (lib/depoimentos.js).
//
// ---------- e o que ela diz antes de enviar ----------
// Que o dono APROVA antes de aparecer. Sem essa frase, a pessoa envia,
// abre o perfil do amigo, não vê o texto e acha que não gravou.
export default function EscreverDepoimentoModal() {
  const alvo = useStore((s) => s.depoimentoAberto);
  const user = useStore((s) => s.user);
  const fecharDepoimento = useStore((s) => s.fecharDepoimento);
  const marcarDepoimentosMudaram = useStore((s) => s.marcarDepoimentosMudaram);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const [texto, setTexto] = useState(() => (alvo && alvo.existente && alvo.existente.texto) || "");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  if (!alvo) return null;
  const nome = alvo.nome || "esta pessoa";
  const editando = !!alvo.existente;

  const fechar = () => {
    if (enviando) return;
    fecharDepoimento();
  };

  const enviar = async () => {
    const minha = guardaDeConta(useStore.getState);
    setErro("");
    const problema = problemaNoTexto(texto);
    if (problema) {
      setErro(problema);
      return;
    }
    // O mesmo filtro dos comentários e dos posts: recusa ANTES de
    // gravar, e a pessoa corrige ali mesmo.
    const palavrao = encontrarPalavrao(texto);
    if (palavrao) {
      setErro(`Revise o texto: "${censurar(palavrao)}" não é permitido.`);
      return;
    }
    setEnviando(true);
    try {
      if (editando) await depoimentoService.editar(alvo.existente.id, texto);
      else await depoimentoService.escrever(user.id, alvo.donoId, texto);
      if (!minha()) return;
      marcarDepoimentosMudaram();
      mostrarToast(
        editando
          ? `Depoimento atualizado. ${nome} precisa aprovar de novo.`
          : `Depoimento enviado. Ele aparece depois que ${nome} aprovar.`
      );
      fecharDepoimento();
    } catch (e) {
      if (!minha()) return;
      // O erro fica NO MODAL, e não num toast que some: "você já
      // escreveu" e "só amigos" são coisa que a pessoa lê e decide, e o
      // texto que ela digitou não pode ir embora junto com o aviso.
      setErro(e.message);
      setEnviando(false);
    }
  };

  const restam = LIMITE_DEPOIMENTO - texto.length;

  return (
    <Modal onClose={fechar} className="pequeno" rotulo="Escrever depoimento">
      <h2 className="display">
        {editando ? "Reescrever o depoimento" : `Depoimento para ${nome}`}
      </h2>
      <p className="depoimento-modal-ajuda">
        Aparece no perfil de {nome} depois que {editando ? "for aprovado de novo" : "for aprovado"}.
        Quem lê o perfil lê o depoimento.
      </p>

      <div className="field">
        <label htmlFor="depoimento-texto">O que você quer dizer sobre {nome}?</label>
        <textarea
          id="depoimento-texto"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          maxLength={LIMITE_DEPOIMENTO}
          rows={5}
          autoFocus
        />
        {/* O contador só fala perto do fim: uma contagem regressiva a
            partir de 500 é ruído em cima de quem escreveu duas linhas. */}
        <p className="label-hint depoimento-restam" aria-live="polite">
          {restam <= 60 ? `${restam} caracteres restantes` : ""}
        </p>
      </div>

      {erro && (
        <p className="depoimento-erro" role="alert">
          {erro}
        </p>
      )}

      <div className="modal-actions">
        <button type="button" className="btn-ghost" onClick={fechar} disabled={enviando}>
          Cancelar
        </button>
        <button
          type="button"
          className="btn-primary"
          onClick={enviar}
          disabled={enviando || !texto.trim()}
        >
          {enviando ? "Enviando…" : editando ? "Enviar de novo" : "Enviar"}
        </button>
      </div>
    </Modal>
  );
}
