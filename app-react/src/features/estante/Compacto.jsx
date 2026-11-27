import { useState } from "react";
import { useStore } from "../../store/useStore";
import { IconeTipo, IconEstrela } from "../../components/Icons";
import { fmtChap, tipoDe, tempoRel, lombadaDe } from "../../lib/helpers";
import { capTravado } from "../../lib/releitura";
import { focarAbaAposMudanca } from "../../lib/foco-estante";
import "./estante.css";
import "./compacto.css";

// Uma linha do modo compacto.
function LinhaCompacta({ obra }) {
  const mudarCap = useStore((s) => s.mudarCap);
  const reler = useStore((s) => s.reler);
  const toggleFavorito = useStore((s) => s.toggleFavorito);
  const definirCap = useStore((s) => s.definirCap);
  const abrirForm = useStore((s) => s.abrirForm);
  const [editando, setEditando] = useState(false);
  // A seleção vale aqui também: com ela ativa, tocar na linha marca a obra
  // (na captura, antes de qualquer botão de dentro agir), como no card.
  const modoSelecao = useStore((s) => s.selecionadas.length > 0);
  const selecionada = useStore((s) => s.selecionadas.includes(obra.id));
  const alternarSelecao = useStore((s) => s.alternarSelecao);
  const tipo = tipoDe(obra);
  const travado = capTravado(obra);
  const total = obra.last_chapter != null ? ` / ${fmtChap(obra.last_chapter)}` : "";
  return (
    <div
      className={`lc-row ${selecionada ? "selecionada" : ""}`}
      style={{ "--lombada": lombadaDe(obra) }}
      data-id={obra.id}
      aria-selected={modoSelecao ? selecionada : undefined}
      onClickCapture={(e) => {
        if (!modoSelecao) return;
        e.preventDefault();
        e.stopPropagation();
        alternarSelecao(obra.id);
      }}
    >
      <span className={`lc-status ${obra.status}`} />
      {/* ---------- aqui dá para favoritar, e não só ver ----------
          "Não tem como dar favorito nesse que fica menor." A ★ existia,
          mas só aparecia quando a obra JÁ era favorita — era um selo, e
          o único jeito de acender ou apagar era sair do compacto.

          Ela mora DENTRO do nome de propósito. No PC a linha é uma
          grade de seis colunas casadas com o cabeçalho (ver o
          `grid-template-columns` da folha), e um sétimo filho
          desalinharia a tabela inteira. O nome, que já era quem
          carregava a ★, vira uma dupla: botão e texto. */}
      <span className="lc-nome">
        <button
          className={`lc-fav ${obra.favorite ? "on" : ""}`}
          onClick={(e) => {
            const linha = e.currentTarget.closest(".lc-row");
            toggleFavorito(obra.id);
            focarAbaAposMudanca(obra.id, linha);
          }}
          aria-pressed={!!obra.favorite}
          aria-label={obra.favorite ? "Remover dos favoritos" : "Favoritar"}
          title={obra.favorite ? "Remover dos favoritos" : "Favoritar"}
        >
          <IconEstrela className="lc-fav-ico" aria-hidden="true" />
        </button>
        {/* ---------- a linha deixou de ser cega ----------
            O nome era texto e nada mais: para editar uma obra, ver o
            histórico ou achar o link, era preciso voltar ao modo Lista.
            Agora o nome abre a obra (o mesmo formulário do card) e o ↗
            leva ao link de leitura quando ele existe. Os dois moram
            DENTRO do `.lc-nome`, pelo mesmo motivo da ★ acima: a tabela
            do PC tem seis colunas casadas com o cabeçalho. */}
        <button
          type="button"
          className="lc-nome-txt"
          onClick={() => abrirForm(obra)}
          title={`Abrir ${obra.name}`}
        >
          {obra.name}
        </button>
        {obra.link && (
          <a
            className="lc-ler"
            href={obra.link}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Ler ${obra.name} no site`}
            title="Ler ↗"
          >
            ↗
          </a>
        )}
      </span>
      <span className="lc-tipo">
        <IconeTipo tipo={obra.tipo} />
      </span>
      {/* Obra finalizada trava o capítulo aqui também. O store já recusa
          a mudança, mas botão que não faz nada é pior que botão que não
          existe: some, e no lugar entra o ↺ que leva ao mesmo Reler do
          card. Ver lib/releitura.js. */}
      <span className="lc-cap">
        {!travado && (
          <button
            className="lc-btn"
            onClick={() => mudarCap(obra.id, -1)}
            aria-label={`Diminuir ${tipo.unidadeLonga.toLowerCase()} de ${obra.name}`}
          >
            −
          </button>
        )}
        {/* O número se digita, como no card: pular de 12 para 140 não é
            trabalho de cento e vinte e oito toques no "+". Enter grava,
            Esc desiste, e sair do campo grava se o número for válido. */}
        {editando ? (
          <span className="lc-num">
            <input
              className="lc-num-input"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              required
              autoFocus
              defaultValue={obra.chapter}
              onFocus={(e) => e.target.select()}
              onBlur={(e) => {
                setEditando(false);
                if (e.currentTarget.checkValidity()) definirCap(obra.id, e.currentTarget.value);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  e.currentTarget.value = obra.chapter;
                  e.currentTarget.blur();
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
              }}
              aria-label={`${tipo.unidadeLonga} atual de ${obra.name}`}
            />
            {total}
          </span>
        ) : travado ? (
          <span className="lc-num">
            {fmtChap(obra.chapter)}
            {total}
          </span>
        ) : (
          <button
            type="button"
            className="lc-num lc-num-btn"
            onClick={() => setEditando(true)}
            title={`Editar ${tipo.unidade} de ${obra.name}`}
          >
            {fmtChap(obra.chapter)}
            {total}
          </button>
        )}
        <button
          className="lc-btn"
          onClick={(e) => {
            const linha = e.currentTarget.closest(".lc-row");
            if (travado) reler(obra.id);
            else mudarCap(obra.id, 1);
            focarAbaAposMudanca(obra.id, linha);
          }}
          aria-label={
            travado
              ? `${tipo.reVerbo} ${obra.name}`
              : `Aumentar ${tipo.unidadeLonga.toLowerCase()} de ${obra.name}`
          }
          title={travado ? tipo.reVerbo : undefined}
        >
          {travado ? "↺" : "+"}
        </button>
      </span>
      {/* ---------- as duas colunas que só o PC vê ----------
          Nota e "atualizado em" existem no card e faltavam aqui. Numa
          linha de 1288px sobra vão para elas de sobra, e sem elas a
          tabela não teria por que ser ordenável por nota nem por data —
          que são duas das quatro ordens que o `filtrarObras` já sabe
          fazer.
          Ficam escondidas por CSS abaixo de 1200px (`display: none` na
          regra base): no celular a linha continua sendo status, nome,
          tipo e o contador, exatamente como era.
          Nenhuma das duas puxa dado novo — `rating` e `updated_at` já
          vêm na obra, e é o mesmo `tempoRel` que o card usa. */}
      <span className="lc-nota mono">
        {obra.rating !== null && obra.rating !== undefined ? `★ ${fmtChap(obra.rating)}` : "—"}
      </span>
      <span className="lc-quando mono">{tempoRel(obra.updated_at)}</span>
    </div>
  );
}

// ---------- o cabeçalho da tabela do PC ----------
// A ordenação já existia, num `<select>` no fim da barra de ferramentas.
// Numa tabela ela mora no cabeçalho da coluna, que é onde a pessoa
// procura — e os dois continuam valendo ao mesmo tempo, porque ambos
// escrevem no mesmo `ordem` da loja. Mexer aqui move o select, e vice
// versa.
//
// As quatro ordens são as que o `lib/filtros.js` já implementa. Uma
// delas, `nota`, nunca teve como ser escolhida: o select oferece só
// recent, behind e az. A coluna de Nota é a primeira porta para ela.
//
// Não é `<table>`, então também não é `aria-sort`: são botões de
// alternância, e o que o leitor de tela anuncia é `aria-pressed`.
// O elemento inteiro é escondido abaixo de 1200px pelo CSS.
function CabecalhoCompacto() {
  const ordem = useStore((s) => s.ordem);
  const setOrdem = useStore((s) => s.setOrdem);

  const coluna = (chave, rotulo) => (
    <button
      type="button"
      className={`lc-ord ${ordem === chave ? "ativo" : ""}`}
      aria-pressed={ordem === chave}
      onClick={() => setOrdem(chave)}
    >
      {rotulo}
    </button>
  );

  return (
    <div className="lc-head">
      <span />
      {coluna("az", "Nome")}
      <span className="lc-head-fixo">Tipo</span>
      {coluna("behind", "Progresso")}
      {coluna("nota", "Nota")}
      {coluna("recent", "Atualizado")}
    </div>
  );
}

export default function Compacto({ obras, aba }) {
  return (
    <div className="lista-compacta" id="lista-obras" role="tabpanel" aria-labelledby={`aba-${aba}`}>
      <CabecalhoCompacto />
      {obras.map((obra) => (
        <LinhaCompacta key={obra.id} obra={obra} />
      ))}
    </div>
  );
}
