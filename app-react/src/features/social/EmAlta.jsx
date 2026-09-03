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
//
// ---------- por que as linhas NÃO são clicáveis ----------
// Elas nasceram como botões, com um `aoAbrirMidia` que ninguém passava:
// pareciam clicáveis e não faziam nada. O motivo é que o destino não
// existe — este app não tem tela de MÍDIA, só de obra da SUA estante, e
// uma obra em alta pode não estar na sua.
//
// Botão morto é pior que texto: ele promete. Enquanto a tela de mídia
// não existir, a lista é uma lista. Quem for criá-la troca o `<div>` de
// baixo por um botão e passa o destino aqui — é a única mudança.
export default function EmAlta() {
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
          {/* Daqui não se chega a pessoa nenhuma, e isso é o desenho: o
              número é sobre um conjunto. */}
          <div className="em-alta-item">
            <Capa url={m.capa_url} nome={m.titulo} />
            <span className="em-alta-texto">
              <strong>{m.titulo}</strong>
              <span className="label-hint">
                {m.n_pessoas} {m.n_pessoas === 1 ? "pessoa" : "pessoas"} esta semana
                {m.tipo ? ` · ${tipoDe(m).label}` : ""}
              </span>
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}
