import { useStore } from "../../store/useStore";
import { IconeTipo, IconEstrela } from "../../components/Icons";
import { fmtChap, tipoDe, tempoRel } from "../../lib/helpers";
import { capTravado } from "../../lib/releitura";
import { focarAbaAposMudanca } from "../../lib/foco-estante";
import "./estante.css";

// Uma linha do modo compacto.
function LinhaCompacta({ obra }) {
  const mudarCap = useStore((s) => s.mudarCap);
  const reler = useStore((s) => s.reler);
  const toggleFavorito = useStore((s) => s.toggleFavorito);
  const tipo = tipoDe(obra);
  const travado = capTravado(obra);
  const total = obra.last_chapter != null ? ` / ${fmtChap(obra.last_chapter)}` : "";
  return (
    <div className="lc-row" data-id={obra.id}>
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
        <span className="lc-nome-txt">{obra.name}</span>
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
        <span className="lc-num">
          {fmtChap(obra.chapter)}
          {total}
        </span>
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
