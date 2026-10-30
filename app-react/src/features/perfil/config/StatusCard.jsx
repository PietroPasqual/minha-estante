import { useState } from "react";
import { useCampos } from "../../../store/useCampos";
import * as perfilService from "../../../services/perfilService";
import { useObrasAtivas } from "../../../hooks/useObrasAtivas";
import { obraEmLeitura } from "../../../lib/lendoAgora";
import {
  LIMITE_TEXTO,
  PRAZOS,
  emojiValido,
  statusEmUso,
  sugestaoDaObra,
  textoValido,
} from "../../../lib/status";

// Uma fileira curta, e não um teclado de emoji: a lista existe para
// resolver o caso comum num toque. Quem quer outro escreve no campo ao
// lado, que aceita qualquer um.
const SUGERIDOS = ["📖", "🎬", "🎧", "😴", "🔥", "☕", "✈️", "🎮"];

// "não expira", "some às 23:59" ou "some em 02/11, 18:00" — o dia só
// aparece quando não é hoje, que é o caso comum.
function quandoVence(expiraEm, agora = new Date()) {
  if (!expiraEm) return "não expira";
  const d = new Date(expiraEm);
  const hora = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  if (d.toDateString() === agora.toDateString()) return `some às ${hora}`;
  const dia = d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  return `some em ${dia}, ${hora}`;
}

// ---------- O status, em Configurações › Aparência ----------
// A única personalização que EXPIRA, e é isso que a separa da bio: a bio
// é quem a pessoa é, o status é o que ela está fazendo esta semana.
//
// Por isso o prazo é escolhido sempre, e "para sempre" é uma escolha
// explícita (prazo nulo), nunca o que sobra quando ninguém escolheu.
export default function StatusCard() {
  const { user, perfil, setPerfil, mostrarToast, leituras } = useCampos(
    "user",
    "perfil",
    "setPerfil",
    "mostrarToast",
    "leituras"
  );
  const obras = useObrasAtivas();
  const [salvando, setSalvando] = useState(false);

  const atual = statusEmUso({
    statusEmoji: perfil?.status_emoji,
    statusTexto: perfil?.status_texto,
    statusExpiraEm: perfil?.status_expira_em,
  });

  const [emoji, setEmoji] = useState(atual?.emoji || "");
  const [texto, setTexto] = useState(atual?.texto || "");
  // Quem volta só para corrigir uma palavra de um status "para sempre"
  // não pode sair com ele vencendo às 23:59 sem perceber. Os outros
  // prazos não têm como ser reconstruídos da data (um "3 dias" de
  // anteontem é hoje um dia), e por isso caem no primeiro.
  const [prazo, setPrazo] = useState(
    atual && perfil?.status_expira_em === null ? "sempre" : PRAZOS[0].id
  );

  const sugestao = sugestaoDaObra(obraEmLeitura(obras, leituras, perfil?.lendo_agora));
  const emojiOk = !emoji || emojiValido(emoji);
  const textoOk = !texto || textoValido(texto);
  const temAlgo = !!(emoji || texto);

  const gravar = async (campos) => {
    if (salvando || !user) return;
    const anterior = perfil;
    setSalvando(true);
    setPerfil({ ...perfil, ...campos });
    try {
      setPerfil(await perfilService.salvarAparencia(user.id, campos));
    } catch (e) {
      setPerfil(anterior);
      const semColuna =
        String(e && e.code) === "42703" || /status_|column/i.test(String(e && e.message));
      mostrarToast(
        semColuna
          ? "O status precisa da migração do banco (supabase/perfil-fase-2.sql)."
          : "Não foi possível salvar o status."
      );
    } finally {
      setSalvando(false);
    }
  };

  const publicar = () => {
    if (!temAlgo || !emojiOk || !textoOk) return;
    gravar({
      status_emoji: emoji || null,
      status_texto: texto || null,
      // O prazo é calculado AGORA, no relógio de quem escreve. Ver
      // `lib/status.js` — é o único lugar em que o fuso entra.
      status_expira_em: PRAZOS.find((p) => p.id === prazo).calcular(),
    });
  };

  const limpar = () => {
    setEmoji("");
    setTexto("");
    // As três juntas: o CHECK do banco recusa prazo sem conteúdo tanto
    // quanto conteúdo sem prazo.
    gravar({ status_emoji: null, status_texto: null, status_expira_em: null });
  };

  return (
    <div className="field">
      <span className="rotulo-grupo" id="g-status">
        Status
      </span>
      <p className="label-hint">
        Uma frase curta ao lado do seu nome. Escolha um prazo e ela some sozinha quando ele acaba —
        ou “para sempre”, e ela fica até você trocar.
      </p>

      {sugestao && (
        // ---------- o caso comum num toque ----------
        // A obra vem de "Lendo agora", que já sabe escolher sozinha. Sem
        // obra o botão não aparece: um "📖 lendo" pela metade é pior que
        // botão nenhum.
        <button
          type="button"
          className="chip"
          disabled={salvando}
          onClick={() => {
            setEmoji(sugestao.emoji);
            setTexto(sugestao.texto);
          }}
        >
          {sugestao.emoji} {sugestao.texto}
        </button>
      )}

      <div className="status-linha">
        <div className="chips status-emojis" role="group" aria-label="Emoji sugerido">
          {SUGERIDOS.map((e) => (
            <button
              key={e}
              type="button"
              className={`chip chip-emoji ${emoji === e ? "on" : ""}`}
              aria-pressed={emoji === e}
              aria-label={`Emoji ${e}`}
              disabled={salvando}
              onClick={() => setEmoji(emoji === e ? "" : e)}
            >
              {e}
            </button>
          ))}
        </div>
        <label className="status-emoji-livre">
          <span className="sr-only">Outro emoji</span>
          <input
            type="text"
            value={emoji}
            maxLength={16}
            placeholder="🙂"
            aria-invalid={!emojiOk}
            disabled={salvando}
            onChange={(ev) => setEmoji(ev.target.value)}
          />
        </label>
      </div>
      {!emojiOk && <p className="status-erro">Só um emoji, sem letra nem número.</p>}

      <label className="status-texto">
        <span className="sr-only">Texto do status</span>
        <input
          type="text"
          value={texto}
          maxLength={LIMITE_TEXTO}
          placeholder="lendo Berserk"
          aria-invalid={!textoOk}
          disabled={salvando}
          onChange={(ev) => setTexto(ev.target.value)}
        />
      </label>
      {/* O contador é `aria-live` porque o `maxLength` corta em silêncio:
          quem não vê a tela não recebe aviso nenhum ao bater no teto. */}
      <p className="status-contador mono" aria-live="polite">
        {texto.length}/{LIMITE_TEXTO}
      </p>

      <span className="rotulo-grupo" id="g-status-prazo">
        Some depois de
      </span>
      <div className="chips grade-3 ultimo-largo" role="group" aria-labelledby="g-status-prazo">
        {PRAZOS.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`chip ${prazo === p.id ? "on" : ""}`}
            aria-pressed={prazo === p.id}
            disabled={salvando}
            onClick={() => setPrazo(p.id)}
          >
            {p.nome}
          </button>
        ))}
      </div>

      {atual && (
        <p className="label-hint status-no-ar">
          No ar: {[atual.emoji, atual.texto].filter(Boolean).join(" ")} (
          {quandoVence(perfil?.status_expira_em)})
        </p>
      )}

      <div className="status-acoes">
        <button
          type="button"
          className="btn-primary"
          disabled={salvando || !temAlgo || !emojiOk || !textoOk}
          onClick={publicar}
        >
          Publicar status
        </button>
        {atual && (
          <button type="button" className="chip" disabled={salvando} onClick={limpar}>
            Limpar status
          </button>
        )}
      </div>
    </div>
  );
}
