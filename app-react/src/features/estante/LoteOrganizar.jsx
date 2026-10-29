import { useMemo, useState } from "react";
import { useStore } from "../../store/useStore";
import { nomesDasPastas } from "../../lib/pastas";
import "./lote.css";

// ---------- organizar as marcadas: pasta e #tag ----------
// Quem importa 150 obras do MyAnimeList recebe as temporadas do mesmo
// anime separadas, e juntar quatro numa pasta era abrir e salvar o
// formulário quatro vezes. Aqui é um gesto só para todas as marcadas.
//
// Separado da barra e carregado só quando alguém toca em "Pasta" ou
// "#Tag": a barra é do pacote de entrada, isto não precisa ser.
export default function LoteOrganizar({ modo, aoFechar }) {
  const obras = useStore((s) => s.obras);
  const colecoes = useStore((s) => s.colecoes);
  const aplicarEmLote = useStore((s) => s.aplicarEmLote);
  const etiquetarEmLote = useStore((s) => s.etiquetarEmLote);
  const pastas = useMemo(() => nomesDasPastas(obras, colecoes), [obras, colecoes]);
  const [valor, setValor] = useState("");

  const aplicar = (e) => {
    e.preventDefault();
    const v = valor.trim();
    if (modo === "pasta") aplicarEmLote({ serie: v || null }, "campo Pasta");
    else if (v) etiquetarEmLote(v);
    aoFechar();
  };

  return (
    <form className="lote-organizar" onSubmit={aplicar}>
      {modo === "pasta" ? (
        <>
          <input
            list="lote-pastas"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            placeholder="Nome da pasta"
            title="Deixe vazio para tirar da pasta"
            aria-label="Pasta para as obras marcadas"
            autoFocus
          />
          <datalist id="lote-pastas">
            {pastas.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </>
      ) : (
        <input
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          placeholder="#tag"
          aria-label="Tag para as obras marcadas"
          autoFocus
        />
      )}
      <button type="submit" className="con-btn">
        Aplicar
      </button>
      <button type="button" className="con-btn" onClick={aoFechar}>
        Voltar
      </button>
    </form>
  );
}
