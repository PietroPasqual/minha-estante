import { useEffect, useState } from "react";
import * as feed from "../../services/feedService";
import Capa from "../../components/Capa";
import { tipoDe } from "../../lib/helpers";
import "./social.css";

// ---------- Em alta esta semana ----------
// A lista NÃO se chama "mais lidos", e o nome é a decisão: o
// `atividades.sql` optou por não gerar evento por capítulo (quem lê 12
// numa noite mataria o feed), então não existe no banco quantidade de
// capítulo lido por obra. O que existe é quantas PESSOAS DISTINTAS
// mexeram na obra em sete dias — e o título tem de descrever o número
// que está embaixo dele.
//
// A tela lê a tabela pronta pela `em_alta_agora()`. Nada de `atividades`
// aqui: ver o cabeçalho do supabase/em-alta.sql.
export default function EmAlta({ aoAbrirMidia }) {
  // `null` é "ainda perguntando", `[]` é "não há nada". São dois textos
  // diferentes, e trocá-los faria a tela dizer "ninguém mexeu em nada"
  // enquanto a resposta estava no ar.
  const [lista, setLista] = useState(null);

  useEffect(() => {
    let vivo = true;
    feed.emAltaAgora().then((l) => vivo && setLista(l));
    return () => {
      vivo = false;
    };
  }, []);

  if (lista === null) return <div className="loading mono">carregando…</div>;

  if (lista.length === 0) {
    return (
      <div className="empty">
        <div className="kao">(・_・)</div>
        <div className="big display">Ainda sem nada em alta</div>
        {/* Diz o que falta acontecer, e não o que falta ser configurado:
            a pendência do catálogo é nossa, não de quem lê. */}
        <p>
          Quando três ou mais pessoas mexerem na mesma obra numa semana, ela aparece aqui.
        </p>
      </div>
    );
  }

  return (
    <ul className="em-alta">
      {lista.map((m) => (
        <li key={m.midia_id}>
          {/* Tocar abre a MÍDIA, e não a estante de ninguém. O número é
              sobre um conjunto de pessoas; daqui não se chega a nenhuma
              delas, e isso é o desenho, não uma falta. */}
          <button type="button" className="em-alta-item" onClick={() => aoAbrirMidia?.(m)}>
            <Capa url={m.capa_url} nome={m.titulo} />
            <span className="em-alta-texto">
              <strong>{m.titulo}</strong>
              <span className="label-hint">
                {m.n_pessoas} {m.n_pessoas === 1 ? "pessoa" : "pessoas"} esta semana
                {m.tipo ? ` · ${tipoDe(m).label}` : ""}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
