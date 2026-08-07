import { useState } from "react";
import { IconEnviar } from "../../components/Icons";
import ImportarModal from "./ImportarModal";

// ---------- Importar de outro site ----------
// Ilha independente dentro de Configurações, vizinha do backup e pelo
// mesmo motivo: as duas respondem "como trago o que já tenho para cá?".
//
// O modal só é montado quando abre. Ele carrega os leitores do AniList e
// do MyAnimeList, e quem nunca importa nada não paga por eles.
export default function ImportarCard() {
  const [aberto, setAberto] = useState(false);

  return (
    <div className="field">
      <span className="rotulo-grupo" id="g-importar">
        Importar de outro site <span className="label-hint">(AniList ou MyAnimeList)</span>
      </span>
      <div className="backup-row" role="group" aria-labelledby="g-importar">
        <button type="button" className="btn-fetch" onClick={() => setAberto(true)}>
          <IconEnviar /> Importar lista
        </button>
      </div>
      <div className="fetch-hint">
        Traz sua lista de lá com status, progresso e nota. Você vê a prévia antes de qualquer coisa
        ser salva.
      </div>

      {aberto && <ImportarModal onClose={() => setAberto(false)} />}
    </div>
  );
}
