import { useEffect, useId, useRef, useState } from "react";
import Modal from "../../components/Modal";
import { useCampos } from "../../store/useCampos";
import { fmtChap, tipoDe } from "../../lib/helpers";
import { carregarImagem, compartilharArquivo, paraArquivo } from "../../lib/cartaoRetrospectiva";
import { ALTURA, LARGURA, LIMITE_TRECHO, desenharCitacao } from "../../lib/cartaoCitacao";
import "./citacao.css";

// ---------- Citação em cartão ----------
// Item UX 04 de `docs/VALIDACAO-UX-UI.md`. A pessoa escolhe um trecho da
// obra e leva como imagem. O desenho está em `lib/cartaoCitacao.js`; o
// caminho de compartilhar (menu do aparelho ou download) é o mesmo da
// retrospectiva.
//
// ---------- o trecho começa vazio, de propósito ----------
// O Estanty não guarda citações. O texto livre que existe é a resenha
// (que já sai no feed) e a anotação (que é privada, a não ser que a
// pessoa a tenha aberto no formulário). Nenhuma das duas entra no
// cartão sozinha: há um botão para cada, e o aviso diz o que está em
// jogo — spoiler marcado, ou anotação que só ela via. Sair do app é
// decisão dela, tomada com o texto na frente.
//
// ---------- a prévia é o próprio cartão ----------
// Um `<canvas>` desenhado pela MESMA função que gera o arquivo, só que
// encolhido pelo CSS. Uma prévia em HTML seria um segundo desenho, e
// os dois iam divergir na primeira mudança.

export default function CitacaoModal() {
  const { citacaoObra, fecharCitacao, perfil, user, mostrarToast } = useCampos(
    "citacaoObra",
    "fecharCitacao",
    "perfil",
    "user",
    "mostrarToast"
  );
  const obra = citacaoObra;
  const t = tipoDe(obra);
  const [trecho, setTrecho] = useState("");
  const [origem, setOrigem] = useState(/** @type {null|"resenha"|"anotacao"} */ (null));
  const [referencia, setReferencia] = useState(
    Number(obra.chapter) > 0 ? `${t.unidadeLonga} ${fmtChap(obra.chapter)}` : ""
  );
  const [capa, setCapa] = useState(null);
  const [fontes, setFontes] = useState(false);
  const [gerando, setGerando] = useState(false);
  const previa = useRef(/** @type {HTMLCanvasElement|null} */ (null));
  const vivo = useRef(true);
  const idTrecho = useId();
  const idRef = useId();

  const nome =
    (user && user.user_metadata && user.user_metadata.display_name) ||
    (perfil && perfil.username) ||
    "";
  const corId = perfil && perfil.cor_destaque;

  useEffect(() => {
    vivo.current = true;
    let atual = true;
    carregarImagem(obra.cover_url).then((img) => atual && setCapa(img));
    // Sem esperar as fontes, a prévia sai em fonte de recuo e "pula"
    // quando a Anton chega.
    const f = typeof document !== "undefined" && document.fonts && document.fonts.ready;
    if (f) f.then(() => atual && setFontes(true));
    return () => {
      atual = false;
      vivo.current = false;
    };
  }, [obra.cover_url]);

  const dados = {
    trecho: trecho.trim() || "O trecho que você escolher aparece aqui.",
    obra: obra.name,
    referencia: referencia.trim(),
    nome,
    corId,
    capa,
  };

  useEffect(() => {
    const canvas = previa.current;
    const ctx = canvas && canvas.getContext && canvas.getContext("2d");
    if (ctx) desenharCitacao(ctx, dados);
    // `dados` é refeito a cada desenho; o que importa são as partes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trecho, referencia, nome, corId, capa, fontes, obra.name]);

  const usar = (texto, de) => {
    setTrecho(String(texto || "").slice(0, LIMITE_TRECHO));
    setOrigem(de);
  };

  const aviso =
    origem === "resenha" && obra.resenha_spoiler
      ? "Sua resenha está marcada como spoiler. Quem receber o cartão vai ler sem aviso."
      : origem === "anotacao" && !obra.notes_publica
        ? "Sua anotação é privada. O cartão mostra o texto a quem você mandar."
        : null;

  const compartilhar = async () => {
    if (!trecho.trim() || gerando) return;
    setGerando(true);
    try {
      if (typeof document !== "undefined" && document.fonts && document.fonts.ready)
        await document.fonts.ready;
      const canvas = document.createElement("canvas");
      canvas.width = LARGURA;
      canvas.height = ALTURA;
      const ctx = canvas.getContext && canvas.getContext("2d");
      if (!ctx) throw new Error("sem canvas");
      desenharCitacao(ctx, dados);
      const arquivo = await paraArquivo(canvas, "citacao.png");
      if (!arquivo) throw new Error("sem arquivo");
      await compartilharArquivo(arquivo, `Citação de ${obra.name}`);
    } catch (e) {
      // Cancelar o menu de compartilhar é a pessoa desistindo.
      if (!e || e.name !== "AbortError") mostrarToast("Não foi possível gerar a imagem.");
    } finally {
      if (vivo.current) setGerando(false);
    }
  };

  return (
    <Modal onClose={fecharCitacao} className="citacao-modal" rotulo={`Citação de ${obra.name}`}>
      <h2 className="display">Citação em cartão</h2>
      <p className="citacao-sub">{obra.name}</p>

      <div className="citacao-corpo">
        <canvas
          ref={previa}
          className={`citacao-previa${trecho.trim() ? "" : " vazia"}`}
          width={LARGURA}
          height={ALTURA}
          aria-hidden="true"
        />

        <div className="citacao-campos">
          <div className="field">
            <label htmlFor={idTrecho}>Trecho</label>
            <textarea
              id={idTrecho}
              value={trecho}
              onChange={(e) => {
                setTrecho(e.target.value.slice(0, LIMITE_TRECHO));
                if (!e.target.value) setOrigem(null);
              }}
              placeholder="A fala ou a frase que ficou com você."
              rows={5}
            />
            <span className="citacao-cont mono">
              {trecho.length}/{LIMITE_TRECHO}
            </span>
          </div>

          {(obra.resenha || obra.notes) && (
            <div className="citacao-atalhos">
              {obra.resenha && (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => usar(obra.resenha, "resenha")}
                >
                  Usar minha resenha
                </button>
              )}
              {obra.notes && (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => usar(obra.notes, "anotacao")}
                >
                  Usar minha anotação
                </button>
              )}
            </div>
          )}
          {aviso && (
            <p className="citacao-aviso" role="status">
              {aviso}
            </p>
          )}

          <div className="field">
            <label htmlFor={idRef}>De onde é (opcional)</label>
            <input
              id={idRef}
              value={referencia}
              maxLength={60}
              onChange={(e) => setReferencia(e.target.value)}
              placeholder="Capítulo 112, a cena final…"
            />
          </div>
        </div>
      </div>

      <div className="modal-actions">
        <button type="button" className="btn-ghost" onClick={fecharCitacao}>
          Fechar
        </button>
        <button
          type="button"
          className="btn-primary"
          onClick={compartilhar}
          disabled={!trecho.trim() || gerando}
        >
          {gerando ? "Gerando…" : "Compartilhar"}
        </button>
      </div>
    </Modal>
  );
}
