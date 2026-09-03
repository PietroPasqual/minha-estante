import { useEffect, useRef, useState } from "react";
import Modal from "../../components/Modal";

const CROP = 260; // tamanho da área de corte, em px, na tela
const SAIDA = 480; // tamanho da imagem final exportada

// Uma foto de 12000x12000 ocupa uns 576 MB só para ser decodificada, e a
// saída daqui tem 480 px de lado de qualquer jeito. O limite é sobre a
// memória do aparelho, não sobre a qualidade.
const LADO_MAX = 8000;

// ---------- Ajuste de enquadramento antes de enviar a foto ----------
// Arrasta pra reposicionar e usa o zoom pra aproximar — sem isso o
// navegador cortava a imagem sozinho, do jeito que calhasse.
export default function AvatarCropModal({ src, onCancel, onSave }) {
  const imgRef = useRef(null);
  const arrastando = useRef(null);
  const [natural, setNatural] = useState(null);
  const [baseScale, setBaseScale] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(null);

  // ---------- cancelar tinha de cancelar mesmo ----------
  // `toBlob` é assíncrono. Quem clicasse em "Cancelar" durante a
  // exportação fechava o modal, e meio segundo depois o `onSave` era
  // chamado assim mesmo: a foto subia depois do cancelamento.
  const vivo = useRef(true);
  useEffect(
    () => () => {
      vivo.current = false;
    },
    []
  );

  const scale = baseScale * zoom;

  const limitarOffset = (x, y, s = scale) => {
    if (!natural) return { x, y };
    const w = natural.w * s;
    const h = natural.h * s;
    const minX = Math.min(0, CROP - w);
    const minY = Math.min(0, CROP - h);
    return { x: Math.min(0, Math.max(minX, x)), y: Math.min(0, Math.max(minY, y)) };
  };

  const aoCarregarImagem = () => {
    const img = imgRef.current;
    const w = img.naturalWidth,
      h = img.naturalHeight;
    // Arquivo corrompido: alguns formatos disparam `load` com 0x0 em vez
    // de `error`, e o `drawImage` estourava lá na frente.
    if (!w || !h) {
      setErro("Não foi possível abrir esta imagem. Tente outro arquivo.");
      return;
    }
    if (w > LADO_MAX || h > LADO_MAX) {
      setErro(`Imagem grande demais (máximo ${LADO_MAX} px de lado).`);
      return;
    }
    setErro(null);
    const base = Math.max(CROP / w, CROP / h);
    setNatural({ w, h });
    setBaseScale(base);
    setOffset({ x: (CROP - w * base) / 2, y: (CROP - h * base) / 2 });
  };

  const mudarZoom = (novoZoom) => {
    setZoom(novoZoom);
    setOffset((o) => limitarOffset(o.x, o.y, baseScale * novoZoom));
  };

  const iniciarArraste = (e) => {
    arrastando.current = { x: e.clientX, y: e.clientY, offset };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const moverArraste = (e) => {
    if (!arrastando.current) return;
    const dx = e.clientX - arrastando.current.x;
    const dy = e.clientY - arrastando.current.y;
    setOffset(limitarOffset(arrastando.current.offset.x + dx, arrastando.current.offset.y + dy));
  };
  const pararArraste = () => {
    arrastando.current = null;
  };

  const salvar = () => {
    setEnviando(true);
    const canvas = document.createElement("canvas");
    canvas.width = SAIDA;
    canvas.height = SAIDA;
    const ctx = canvas.getContext("2d");
    const sx = -offset.x / scale;
    const sy = -offset.y / scale;
    const sSize = CROP / scale;
    try {
      ctx.drawImage(imgRef.current, sx, sy, sSize, sSize, 0, 0, SAIDA, SAIDA);
    } catch {
      setEnviando(false);
      setErro("Não foi possível abrir esta imagem. Tente outro arquivo.");
      return;
    }
    canvas.toBlob(
      (blob) => {
        // Ver o `vivo` lá em cima: sem isto, cancelar durante a
        // exportação fechava o modal e a foto subia assim mesmo.
        if (!vivo.current) return;
        setEnviando(false);
        if (blob) onSave(new File([blob], "avatar.jpg", { type: "image/jpeg" }));
        else setErro("Não foi possível preparar a imagem. Tente outro arquivo.");
      },
      "image/jpeg",
      0.9
    );
  };

  return (
    <Modal onClose={onCancel} rotulo="Ajustar foto de perfil">
      <h2 className="display">Ajustar foto</h2>
      <p className="sub">Arraste para posicionar e use o zoom para ajustar.</p>

      <div
        className="crop-area"
        onPointerDown={iniciarArraste}
        onPointerMove={moverArraste}
        onPointerUp={pararArraste}
        onPointerLeave={pararArraste}
      >
        <img
          ref={imgRef}
          src={src}
          alt=""
          draggable={false}
          onLoad={aoCarregarImagem}
          onError={() => setErro("Não foi possível abrir esta imagem. Tente outro arquivo.")}
          style={
            natural
              ? {
                  width: natural.w * scale,
                  height: natural.h * scale,
                  transform: `translate(${offset.x}px, ${offset.y}px)`,
                }
              : { opacity: 0 }
          }
        />
      </div>

      {erro && (
        <p className="crop-erro" role="alert">
          {erro}
        </p>
      )}

      <div className="crop-zoom">
        <span aria-hidden="true">−</span>
        <input
          type="range"
          min="1"
          max="3"
          step="0.01"
          value={zoom}
          onChange={(e) => mudarZoom(Number(e.target.value))}
          disabled={!natural}
          aria-label="Zoom da foto"
        />
        <span aria-hidden="true">+</span>
      </div>

      <div className="modal-actions">
        <button type="button" className="btn-ghost" onClick={onCancel}>
          Cancelar
        </button>
        <button
          type="button"
          className="btn-primary"
          onClick={salvar}
          disabled={!natural || enviando || !!erro}
        >
          {enviando ? "Salvando…" : "Usar esta foto"}
        </button>
      </div>
    </Modal>
  );
}
