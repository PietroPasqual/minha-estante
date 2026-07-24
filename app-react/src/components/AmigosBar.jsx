import { useStore } from "../store/useStore";
import { outroLado } from "../services/socialService";
import { IconChatBalao } from "./Icons";

// ---------- Barra de amigos ----------
// Atalho horizontal para pular entre as estantes dos amigos.
export default function AmigosBar() {
  const { user, amizades, nomes, amigoAberto, abrirEstanteAmigo, abrirChat, naoLidas } = useStore();
  const aceitos = amizades.filter((a) => a.status === "aceita");
  if (!aceitos.length) return null;

  return (
    <div className="amigosbar">
      {aceitos.map((a) => {
        const uid = outroLado(a, user.id);
        const nome = (nomes[uid] && nomes[uid].nome) || "Leitor";
        return (
          <span className={`amigo-chip ${amigoAberto?.id === uid ? "ativo" : ""}`} key={uid}>
            <button onClick={() => abrirEstanteAmigo(uid, nome)} title={`Ver a estante de ${nome}`}>
              <span className="ini display">{(nome.trim()[0] || "?").toUpperCase()}</span>
              {nome.split(" ")[0]}
            </button>
            <button
              className={`chatbtn ${naoLidas.includes(uid) ? "dot" : ""}`}
              onClick={() => abrirChat("amigo", uid, nome)}
              title={`Chat com ${nome}`}
            >
              <IconChatBalao />
            </button>
          </span>
        );
      })}
    </div>
  );
}
