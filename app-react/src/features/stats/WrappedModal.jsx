import { useEffect, useMemo, useState } from "react";
import { useStore } from "../../store/useStore";
import { fmtChap, tipoDe } from "../../lib/helpers";
import Modal from "../../components/Modal";
import { useObrasAtivas } from "../../hooks/useObrasAtivas";
import { gerarStory } from "../../lib/story";
import { compartilhar, baixarBlob } from "../../lib/navegador";

// ---------- Estante Wrapped ----------
// Retrospectiva em cards deslizáveis, montada a partir das obras.
export default function WrappedModal() {
  const { fecharWrapped } = useStore();
  const obras = useObrasAtivas();
  const mostrarToast = useStore((st) => st.mostrarToast);
  const user = useStore((st) => st.user);
  const [gerando, setGerando] = useState(false);

  // marca a conquista "Retrospectiva" na primeira vez
  useEffect(() => { localStorage.setItem("achv:wrapped", "1"); }, []);

  const slides = useMemo(() => {
    const totalCaps = obras.reduce((s, o) => s + (Number(o.chapter) || 0), 0);
    const finalizadas = obras.filter((o) => o.status === "finalizado").length;
    const notas = obras.map((o) => Number(o.rating)).filter((n) => !isNaN(n) && n > 0);
    const media = notas.length ? (notas.reduce((a, b) => a + b, 0) / notas.length).toFixed(1) : "—";

    const maisLida = [...obras].sort((a, b) => (b.chapter || 0) - (a.chapter || 0))[0];
    const melhorNota = [...obras].filter((o) => o.rating).sort((a, b) => b.rating - a.rating)[0];

    const contTags = {};
    obras.forEach((o) => (o.tags || []).forEach((t) => { contTags[t] = (contTags[t] || 0) + 1; }));
    const topTag = Object.entries(contTags).sort((a, b) => b[1] - a[1])[0];

    const contTipos = {};
    obras.forEach((o) => { const k = o.tipo || "manga"; contTipos[k] = (contTipos[k] || 0) + 1; });
    const topTipo = Object.entries(contTipos).sort((a, b) => b[1] - a[1])[0];

    return [
      { emoji: "📚", num: obras.length, txt: "obras na sua estante" },
      { emoji: "🔥", num: fmtChap(totalCaps), txt: "capítulos/episódios acompanhados" },
      { emoji: "🏁", num: finalizadas, txt: "obras finalizadas" },
      maisLida && {
        emoji: "👑", num: "",
        titulo: "Sua obra mais avançada:", destaque: maisLida.name,
        sub: `${fmtChap(maisLida.chapter)} ${tipoDe(maisLida).unidade}`,
      },
      // via tipoDe, que cai em "mangá" no desconhecido: um backup com um
      // tipo que o app não conhece derrubava a retrospectiva inteira em
      // TIPOS[k].emoji — e a importação aceita o que vier no arquivo
      topTipo && {
        emoji: tipoDe({ tipo: topTipo[0] }).emoji, num: "",
        titulo: "Seu formato favorito:", destaque: tipoDe({ tipo: topTipo[0] }).label,
        sub: `${topTipo[1]} obras`,
      },
      topTag && {
        emoji: "🏷️", num: "",
        titulo: "Seu gênero mais presente:", destaque: `#${topTag[0]}`,
        sub: `${topTag[1]} obras`,
      },
      melhorNota && {
        emoji: "⭐", num: "",
        titulo: "Sua nota mais alta:", destaque: melhorNota.name,
        sub: `${melhorNota.rating}/10`,
      },
      { emoji: "✨", num: "", titulo: "Nota média geral:", destaque: media, sub: "Continue enchendo essa estante!" },
    ].filter(Boolean);
  }, [obras]);

  // Gera a imagem 9:16 e oferece pelo menu do sistema. Sem a Web Share
  // API — todo desktop e parte dos celulares — cai para download, que
  // resolve o mesmo problema com um passo a mais.
  const compartilharStory = async () => {
    setGerando(true);
    try {
      const blob = await gerarStory({ slides, nome: user?.user_metadata?.display_name });
      if (!blob) { mostrarToast("Não consegui gerar a imagem neste navegador."); return; }

      const arquivo = new File([blob], "minha-estante-wrapped.png", { type: "image/png" });
      const r = await compartilhar({
        titulo: "Minha Estante Wrapped",
        texto: "Minha retrospectiva de leitura 📚",
        arquivos: [arquivo],
      });

      // "cancelado" é a pessoa fechando a folha do sistema: não é erro,
      // e avisar qualquer coisa aqui seria ruído
      if (r === "reserva") {
        baixarBlob(blob, "minha-estante-wrapped.png");
        mostrarToast("Imagem baixada!");
      }
    } catch (e) {
      mostrarToast("Não consegui gerar a imagem.");
    } finally {
      setGerando(false);
    }
  };

  return (
    <Modal onClose={fecharWrapped} className="wrapped-modal" rotulo="Retrospectiva">
        <h2 className="display">✨ Minha Estante Wrapped</h2>

        <div className="wrapped-scroll">
          {slides.map((s, i) => (
            <div className="wrapped-card" key={i}>
              <div className="wrapped-emoji">{s.emoji}</div>
              {s.num !== "" && <div className="wrapped-num display">{s.num}</div>}
              <div className="wrapped-txt">
                {s.titulo && <>{s.titulo}<br /></>}
                {s.destaque ? <strong>{s.destaque}</strong> : s.txt}
                {s.sub && <><br /><small>{s.sub}</small></>}
              </div>
            </div>
          ))}
        </div>

        <div className="modal-actions">
          <button type="button" className="btn-ghost" onClick={compartilharStory} disabled={gerando}>
            {gerando ? "Gerando…" : "📤 Compartilhar"}
          </button>
          <button type="button" className="btn-primary" onClick={fecharWrapped}>Fechar</button>
        </div>
    </Modal>
  );
}
