import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ATOS,
  PALCO_L,
  PALCO_A,
  fatia,
  mistura,
  ruido,
  grade,
  normalizarObras,
  progressoVisual,
} from "./demoTimeline.mjs";

const PAPEL = "#fbf7ef",
  TINTA = "#181410",
  VERMELHO = "#db392d";
function CapaEnsaio({ obra, l, a }) {
  return (
    <div
      style={{
        width: l,
        height: a,
        boxSizing: "border-box",
        background: PAPEL,
        border: `3px solid ${TINTA}`,
        borderRadius: 8,
        overflow: "hidden",
        display: "grid",
        placeItems: "center",
      }}
    >
      {obra.capa ? (
        <img
          src={obra.capa}
          alt={obra.nome}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      ) : (
        <span>{obra.nome || "Ensaio"}</span>
      )}
    </div>
  );
}
function Chip({ rotulo, contagem, aceso }) {
  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 10,
        padding: "10px 20px",
        borderRadius: 999,
        border: `3px solid ${TINTA}`,
        background: aceso ? VERMELHO : PAPEL,
        color: aceso ? PAPEL : TINTA,
        fontFamily: "Archivo,system-ui,sans-serif",
        fontWeight: 700,
        fontSize: 24,
        letterSpacing: ".04em",
      }}
    >
      {rotulo}
      <span style={{ fontSize: 20, opacity: 0.8 }}>{contagem}</span>
    </div>
  );
}
export default function DemoAnuncio({
  obras = [],
  Capa,
  metaTotal = 30,
  metaInicial = 1,
  auto = false,
  ensaio = false,
  simularAvanco = true,
  tempo,
  onFim,
  mostrarControles = true,
}) {
  const origem = useMemo(() => normalizarObras(obras), [obras]);
  const [take, setTake] = useState(null);
  const lista = take?.obras || origem;
  const [t, setT] = useState(0),
    [rodando, setRodando] = useState(false),
    [escala, setEscala] = useState(1),
    [origemPreparada, setOrigemPreparada] = useState(null);
  const inicio = useRef(0),
    host = useRef(null),
    autoIniciado = useRef(false),
    fimRef = useRef(onFim);
  useEffect(() => {
    fimRef.current = onFim;
  }, [onFim]);
  const pronto = origemPreparada === origem;
  const controlado = Number.isFinite(tempo);
  const agora = controlado ? Math.max(0, Math.min(ATOS.duracao, tempo)) : t;
  const CapaUsada = Capa || (ensaio ? CapaEnsaio : null);
  const podeIniciar = pronto && origem.length > 0 && !!CapaUsada;

  useEffect(() => {
    const el = host.current;
    const medir = () => {
      if (el) setEscala(Math.min(el.clientWidth / PALCO_L, el.clientHeight / PALCO_A));
    };
    medir();
    window.addEventListener("resize", medir);
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(medir) : null;
    ro?.observe(el);
    return () => {
      window.removeEventListener("resize", medir);
      ro?.disconnect();
    };
  }, []);
  useEffect(() => {
    let ativo = true;
    const pendentes = [...new Set(origem.map((o) => o.capa).filter(Boolean))].map(
      (url) =>
        new Promise((resolve) => {
          const img = new Image();
          const timeout = setTimeout(resolve, 10000);
          const fim = () => {
            clearTimeout(timeout);
            resolve();
          };
          img.onload = fim;
          img.onerror = fim;
          img.src = url;
        })
    );
    Promise.all([document.fonts?.ready, ...pendentes]).then(() => {
      if (ativo) setOrigemPreparada(origem);
    });
    return () => {
      ativo = false;
    };
  }, [origem]);
  const iniciar = useCallback(() => {
    if (!podeIniciar || controlado) return;
    // Congela os valores para que uma sincronização em segundo plano não altere a tomada.
    setTake({ obras: normalizarObras(obras), metaTotal, metaInicial });
    inicio.current = performance.now();
    setT(0);
    setRodando(true);
  }, [podeIniciar, controlado, obras, metaTotal, metaInicial]);
  const reiniciar = useCallback(() => {
    inicio.current = 0;
    setRodando(false);
    setT(0);
    setTake(null);
  }, []);
  useEffect(() => {
    if (auto && podeIniciar && !autoIniciado.current) {
      autoIniciado.current = true;
      iniciar();
    }
  }, [auto, podeIniciar, iniciar]);
  useEffect(() => {
    const tecla = (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const alvo = e.target;
      if (alvo?.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(alvo?.tagName || ""))
        return;
      if (e.code === "Space") {
        e.preventDefault();
        iniciar();
      }
      if (e.key.toLowerCase() === "r") {
        e.preventDefault();
        reiniciar();
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [iniciar, reiniciar]);
  useEffect(() => {
    if (!rodando || controlado) return;
    let id;
    const passo = (ms) => {
      const next = Math.min(ATOS.duracao, Math.max(0, (ms - inicio.current) / 1000));
      setT(next);
      if (next >= ATOS.duracao) {
        setRodando(false);
        fimRef.current?.();
        return;
      }
      id = requestAnimationFrame(passo);
    };
    id = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(id);
  }, [rodando, controlado]);

  const emPausa = useMemo(() => lista.filter((o) => o.status === "em-pausa"), [lista]);
  const lendo = useMemo(() => lista.filter((o) => o.status === "lendo"), [lista]);
  const idxPausa = useMemo(() => new Map(emPausa.map((o, i) => [o.id, i])), [emPausa]);
  const idxLendo = useMemo(() => new Map(lendo.map((o, i) => [o.id, i])), [lendo]);
  const alvo =
    lendo.find((o) => o.capituloTotal == null || o.capituloAtual < o.capituloTotal) || lendo[0];
  const pausa = fatia(agora, [8.4, 9.2]),
    leitura = fatia(agora, [11.6, 12.3]);
  const pTodos = 1 - pausa,
    pPausa = pausa * (1 - leitura),
    pLendo = pausa * leitura;
  const foco = fatia(agora, ATOS.foco) * (1 - fatia(agora, ATOS.recuo)),
    zoom = 1 + 0.55 * foco;
  const alvoPos = alvo ? grade(idxLendo.get(alvo.id), lendo.length) : null;
  const tx = alvoPos ? (PALCO_L / 2 - (alvoPos.x + alvoPos.l / 2) * zoom) * foco : 0;
  const ty = alvoPos ? (650 - (alvoPos.y + alvoPos.a / 2) * zoom) * foco : 0;
  const metaAlvo = take?.metaTotal ?? metaTotal,
    metaBase = take?.metaInicial ?? metaInicial;
  const visual = progressoVisual(alvo, agora, metaBase, metaAlvo, simularAvanco);
  const preto = agora < ATOS.pretoAte || agora >= ATOS.fim;

  return (
    <div
      ref={host}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        background: TINTA,
        display: "grid",
        placeItems: "center",
        overflow: "hidden",
        cursor: rodando ? "none" : "default",
      }}
    >
      <div
        style={{
          position: "relative",
          width: PALCO_L * escala,
          height: PALCO_A * escala,
          flexShrink: 0,
        }}
      >
        <div
          data-estanty-demo
          style={{
            width: PALCO_L,
            height: PALCO_A,
            position: "absolute",
            top: 0,
            left: 0,
            transform: `scale(${escala})`,
            transformOrigin: "0 0",
            overflow: "hidden",
            background: PAPEL,
            backgroundImage: "radial-gradient(#ece6dd 1px,transparent 1px)",
            backgroundSize: "20px 20px",
          }}
        >
          <style>
            {
              "[data-estanty-demo] .tile { content-visibility:visible; contain-intrinsic-size:none; }"
            }
          </style>
          <div
            aria-hidden="true"
            inert=""
            style={{
              position: "absolute",
              inset: 0,
              pointerEvents: "none",
              transform: `translate(${tx}px,${ty}px) scale(${zoom})`,
              transformOrigin: "0 0",
            }}
          >
            {CapaUsada &&
              lista.map((obra, i) => {
                const a = grade(i, lista.length),
                  jb = idxPausa.get(obra.id),
                  jc = idxLendo.get(obra.id);
                const b = jb === undefined ? a : grade(jb, emPausa.length),
                  c = jc === undefined ? b : grade(jc, lendo.length);
                const d = Object.fromEntries(
                  ["x", "y", "l", "a"].map((k) => [
                    k,
                    a[k] * pTodos + b[k] * pPausa + c[k] * pLendo,
                  ])
                );
                const entrada = fatia(agora, ATOS.pilha),
                  assentar = fatia(agora, ATOS.grade);
                const pilha = {
                  x: PALCO_L / 2 - 110 + (ruido(i + 4) - 0.5) * 250,
                  y: 550 + (ruido(i + 7) - 0.5) * 190,
                };
                const x = mistura(mistura(ruido(i) * PALCO_L, pilha.x, entrada), d.x, assentar);
                const y = mistura(
                  mistura(-500 - ruido(i + 9) * 700, pilha.y, entrada),
                  d.y,
                  assentar
                );
                const giro = mistura((ruido(i + 3) - 0.5) * 35, 0, assentar);
                const vivo =
                  pTodos + (jb === undefined ? 0 : pPausa) + (jc === undefined ? 0 : pLendo);
                const principal = obra.id === alvo?.id;
                const obraVisual = principal
                  ? {
                      ...obra,
                      capituloAtual: visual.capitulo,
                      original: { ...obra.original, chapter: visual.capitulo },
                    }
                  : obra;
                return (
                  <div
                    key={obra.id}
                    data-obra-demo={obra.id}
                    style={{
                      position: "absolute",
                      transform: `translate3d(${x}px,${y}px,0) rotate(${giro}deg)`,
                      opacity: Math.min(entrada, vivo),
                      zIndex: principal ? lista.length + 1 : i + 1,
                    }}
                  >
                    <CapaUsada
                      obra={obraVisual}
                      l={mistura(220, d.l, assentar)}
                      a={mistura(220 * 1.72, d.a, assentar)}
                    />
                  </div>
                );
              })}
          </div>
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              top: 48,
              left: 48,
              display: "flex",
              gap: 12,
              opacity: agora >= ATOS.grade[0] ? 1 : 0,
            }}
          >
            <Chip
              rotulo="TODOS"
              contagem={Math.round(mistura(0, lista.length, fatia(agora, ATOS.grade)))}
              aceso={agora < ATOS.pausa[0]}
            />
            <Chip
              rotulo="EM PAUSA"
              contagem={emPausa.length}
              aceso={agora >= ATOS.pausa[0] && agora < ATOS.lendo[0]}
            />
            <Chip rotulo="LENDO" contagem={lendo.length} aceso={agora >= ATOS.lendo[0]} />
          </div>
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              left: 48,
              right: 48,
              bottom: 56,
              opacity: agora >= ATOS.meta[0] && agora < ATOS.fim ? 1 : 0,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontFamily: "Archivo,system-ui,sans-serif",
                fontWeight: 700,
                fontSize: 24,
                color: TINTA,
                marginBottom: 10,
              }}
            >
              <span>Meta semanal</span>
              <span>
                {visual.meta} / {metaAlvo > 0 ? metaAlvo : "—"}
              </span>
            </div>
            <div
              style={{
                height: 20,
                border: `3px solid ${TINTA}`,
                borderRadius: 999,
                background: PAPEL,
                overflow: "hidden",
              }}
            >
              <div style={{ height: "100%", width: `${visual.pct}%`, background: VERMELHO }} />
            </div>
          </div>
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: TINTA,
              opacity: preto ? 1 : 0,
              pointerEvents: "none",
            }}
          />
        </div>
      </div>
      {!rodando && !controlado && mostrarControles && (
        <div
          style={{
            position: "absolute",
            bottom: 8,
            left: 8,
            right: 8,
            zIndex: 2,
            textAlign: "center",
            padding: 12,
            background: TINTA,
            color: PAPEL,
            fontFamily: "Archivo,system-ui,sans-serif",
          }}
        >
          <p style={{ margin: "0 0 8px" }}>
            {!CapaUsada
              ? "Conecte o componente real de capa antes de gravar."
              : !origem.length
                ? "Aguardando as obras da sua estante."
                : !pronto
                  ? "Preparando fontes e capas…"
                  : ensaio
                    ? "Ensaio com capa de apoio."
                    : "Pronto para gravar • Espaço inicia do zero • R reinicia"}
          </p>
          <button type="button" disabled={!podeIniciar} onClick={iniciar}>
            Iniciar 27 s
          </button>{" "}
          <button type="button" onClick={reiniciar}>
            Reiniciar
          </button>
          <span style={{ marginLeft: 16, fontSize: 12 }}>
            Avanço {simularAvanco ? "apenas visual" : "desativado"}; sem salvar capítulos.
          </span>
        </div>
      )}
    </div>
  );
}
