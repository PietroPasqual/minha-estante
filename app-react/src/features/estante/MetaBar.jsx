import { useMemo, useState } from "react";
import { useStore } from "../../store/useStore";
import { definirAlvo, diasParaVirar } from "../../lib/meta";
import { modoDaMeta, definirModoDaMeta, xpDaSemana } from "../../lib/metaXp";
import { IconAlvo, IconLapis, IconTrofeu } from "../../components/Icons";
import "./estante.css";

// ---------- Barra da meta semanal ----------
// A meta era definida por um prompt() do navegador: caixa cinza do
// sistema no meio de uma tela desenhada, e em alguns navegadores dentro
// de apps o prompt é bloqueado — aí o botão simplesmente não fazia nada.
// Agora o número é editado no lugar, como o capítulo no card.
//
// ---------- e por que o rótulo não diz mais "capítulos" ----------
// A barra dizia "30 capítulos por semana" e "faltam 12 capítulos" sobre
// um número que NÃO é de capítulos: o `registrarLeitura(qtd)` soma
// quantidade crua, sem tipo de mídia, então um capítulo de mangá, um
// episódio de anime e um filme de duas horas valiam 1 cada.
//
// O `functions/previa.js` recusa a mesma soma, e escreve o motivo: "um
// número que mente não fica melhor por estar num cartão bonito". O
// princípio estava escrito e aplicado num lugar só, e esta é a tela que
// mais gera hábito.
//
// Aqui o conserto é o rótulo, e não a conta, porque o tipo NÃO está na
// mão: o `registrarLeitura` recebe só a quantidade, o `meta:progresso`
// é um escalar no `localStorage` e a tabela `metas` é
// `{user_id, alvo, semana, lidos}` — um inteiro. Contar por unidade
// pediria migração e abriria uma pergunta de produto nova (se o
// progresso é por unidade, o ALVO também é?). Ver o PENDENTE.md 20.
//
// Então o número segue igual — ninguém tem o placar mexido — e para de
// afirmar o que não conta. O `12 / 30` já não trazia unidade nenhuma;
// quem dizia "capítulos" eram as cinco frases em volta.
//
// ---------- por que a barra ganhou um rodapé ----------
// Ela mostrava só "12 / 30", e 12 de 30 quer dizer coisas opostas na
// terça e no domingo: numa é folga, na outra é aviso. As duas frases de
// baixo são o que a pessoa realmente usa para decidir se abre mais um
// capítulo hoje — quanto falta, e quanto tempo ainda tem.
export default function MetaBar() {
  const metaGuardada = useStore((s) => s.meta);
  const atualizarMeta = useStore((s) => s.atualizarMeta);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const leituras = useStore((s) => s.leituras);
  const obras = useStore((s) => s.obras);
  const [editando, setEditando] = useState(false);
  // ---------- unidades cruas ou XP ----------
  // O rótulo neutro abaixo resolveu a mentira de chamar tudo de
  // "capítulo"; não resolvia o filme de 120 minutos batendo a meta
  // sozinho. O modo XP conta pela régua do nível — ver lib/metaXp.js.
  // Escolha do aparelho, como o alvo.
  const [modo, setModo] = useState(modoDaMeta);
  const xp = useMemo(
    () => (modo === "xp" ? xpDaSemana(leituras, obras) : 0),
    [modo, leituras, obras]
  );
  const meta = modo === "xp" ? { ...metaGuardada, lidos: xp } : metaGuardada;
  const sufixo = modo === "xp" ? " XP" : "";
  const trocarModo = (novo) => {
    definirModoDaMeta(novo);
    setModo(novo);
  };

  const pct = meta.alvo > 0 ? Math.min(100, Math.round((meta.lidos / meta.alvo) * 100)) : 0;
  const completa = meta.lidos >= meta.alvo;
  // Sem piso em zero: este número só é DESENHADO no ramo em que a meta
  // ainda não foi batida, e lá `alvo > lidos` por definição.
  const faltam = meta.alvo - meta.lidos;
  const dias = diasParaVirar();

  const salvar = (valor) => {
    setEditando(false);
    const n = parseInt(valor, 10);
    if (isNaN(n) || n < 1) {
      mostrarToast("Digite um número de 1 para cima.");
      return;
    }
    if (n === meta.alvo) return;
    definirAlvo(n);
    atualizarMeta();
    mostrarToast(`Meta definida: ${n} por semana.`);
  };

  return (
    <div className={`meta-bar ${completa ? "batida" : ""}`}>
      <div className="meta-info">
        <span className="meta-titulo">
          <IconAlvo /> Meta<span className="meta-titulo-extra"> semanal</span>
        </span>
        {editando ? (
          <span className="meta-progresso mono">
            {meta.lidos} /{" "}
            <input
              className="meta-input mono"
              type="number"
              inputMode="numeric"
              min="1"
              autoFocus
              defaultValue={meta.alvo}
              onBlur={(e) => salvar(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.target.blur();
                if (e.key === "Escape") setEditando(false);
              }}
              aria-label="Quanto por semana"
            />
            {/* A régua da meta. `onMouseDown` com preventDefault: o campo
                ao lado salva no blur, e trocar a régua não pode fechar a
                edição antes de o toque chegar. */}
            <button
              type="button"
              className="meta-modo"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => trocarModo(modo === "xp" ? "unidades" : "xp")}
              aria-pressed={modo === "xp"}
              title="Contar a meta em XP: 1 cap. = 1, 1 ep. = 2, 20 pág. = 1, 12 min = 1"
            >
              em XP
            </button>
          </span>
        ) : (
          // O número inteiro é o botão, não só o lápis: o lápis sozinho
          // dava um alvo de 14px, e ele é a única porta para mudar a meta.
          <button
            className="meta-editar"
            onClick={() => setEditando(true)}
            title="Definir meta"
            aria-label={`Meta: ${meta.lidos} de ${meta.alvo}${sufixo} por semana. Toque para mudar.`}
          >
            <span className="meta-progresso mono">
              {meta.lidos} / {meta.alvo}
              {sufixo}
              {/* Só no celular (ver .meta-prazo-mini): lá o rodapé some da
                  vista e o prazo sobe para a mesma linha. */}
              <span className="meta-prazo-mini" aria-hidden="true">
                {" · "}
                {dias <= 1 ? "hoje" : `${dias}d`}
              </span>
            </span>
            <IconLapis />
          </button>
        )}
      </div>

      <div
        className="meta-track"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Progresso da meta semanal"
      >
        <div className={`meta-fill ${completa ? "completa" : ""}`} style={{ width: `${pct}%` }} />
      </div>

      <div className="meta-rodape">
        {completa ? (
          <span className="meta-feito">
            <IconTrofeu /> Meta batida!
          </span>
        ) : (
          <span>{faltam === 1 ? "falta 1" : `faltam ${faltam}`}</span>
        )}
        {/* Zero dias não existe aqui: o `diasParaVirar` arredonda para
            cima, então o piso é "último dia". */}
        <span className="meta-prazo mono">{dias <= 1 ? "último dia" : `${dias} dias`}</span>
      </div>
    </div>
  );
}
