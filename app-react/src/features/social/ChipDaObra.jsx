import Capa from "../../components/Capa";

// ---------- a obra de um post, como chip ----------
// O nome da obra era um texto solto dentro da frase ("começou Berserk"), e
// o post ficava só texto. A miniatura (28x40) dá cara ao post sem trazer
// de volta a capa grande que dominava o cartão, e o chip leva à ficha da
// obra: de um post de amigo para "quero ver isso" em um toque.
//
// ---------- só abre quando há para onde ir ----------
// A ficha vem do catálogo (`midia_id`). Obra sem esse vínculo, ou um chip
// dentro de um modal (que não passa `aoAbrir`), é um rótulo: mesma
// aparência, sem ser botão. Um chip com cara de botão que não faz nada
// seria pior que texto.
export default function ChipDaObra({ obra, aoAbrir }) {
  const conteudo = (
    <>
      <Capa
        url={obra.cover_url}
        nome={obra.name}
        alt=""
        baseClass="feed-obra-capa"
        placeholderClassName="feed-obra-capa feed-obra-ph display"
      />
      <span className="feed-obra-nome">{obra.name}</span>
    </>
  );
  if (aoAbrir && obra.midia_id) {
    return (
      <button
        type="button"
        className="feed-obra feed-obra-chip"
        onClick={() =>
          aoAbrir({
            midia_id: obra.midia_id,
            titulo: obra.name,
            capa_url: obra.cover_url || null,
            tipo: obra.tipo,
          })
        }
        aria-label={`Ver a ficha de ${obra.name}`}
      >
        {conteudo}
      </button>
    );
  }
  return <span className="feed-obra feed-obra-chip">{conteudo}</span>;
}
