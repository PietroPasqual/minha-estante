import { useMemo, useState } from "react";
import {
  ABAS,
  fmtChap,
  tipoDe,
  statusLabel,
  tempoRel,
  totalLido,
  progressoDe,
} from "../../lib/helpers";
import { combinaComBusca } from "../../lib/filtros";
import { tagsVisiveis } from "../../lib/arquivo";
import { IconeTipo, IconEstrela } from "../../components/Icons";
import Capa from "../../components/Capa";
import Segmentado from "../../components/Segmentado";
import "./publica.css";

// As visualizações da estante pública. Compacto fica de fora: é a tabela
// de quem MEXE na própria estante (−/+ por linha), e aqui ninguém mexe.
const VISTAS = [
  { id: "lista", rotulo: "Lista" },
  { id: "grade", rotulo: "Grade" },
];

const passaNaAba = (o, aba) =>
  aba === "todos" ? true : aba === "favoritos" ? !!o.favorite : o.status === aba;

// Para quem não mexe na estante: nunca há "obra sua" a apontar.
const NINGUEM = { obraDe: () => null };

// ---------- a estante de outra pessoa, só leitura ----------
// A busca, as abas, a lista e a grade da estante aberta por link
// (`?share=`) e do perfil aberto pelo endereço (estanty.com.br/<nick>).
// As duas portas mostram a MESMA estante do mesmo jeito; o que muda entre
// elas é o que vem em volta (cabeçalho, vitrine, convite), e isso fica
// com quem a usa.
//
// `logado`, `ehDono` e `indice` só fazem sentido para quem tem conta: com
// eles, a lista aponta o que o visitante já tem e oferece "＋ Fila" no
// resto. Sem eles, é só a estante.
export default function PrateleiraPublica({
  obras,
  logado = false,
  ehDono = false,
  indice = NINGUEM,
  importar,
}) {
  const [busca, setBusca] = useState("");
  // ---------- por que a busca é aqui, e não no banco ----------
  // A estante pública já desce INTEIRA numa chamada só (a
  // `estante_publica` não pagina), então filtrar no navegador não custa
  // requisição nenhuma. A maior estante do projeto tem 736 obras: um
  // `filter` sobre isso é instantâneo, e buscar no servidor obrigaria a
  // uma ida por tecla digitada.
  //
  // Sem reordenar: a ordem que chega é a única que existe. Reordenar aqui
  // faria a lista pular de lugar quando alguém apagasse o que digitou.
  // ---------- abas, grade e o que vocês têm em comum ----------
  // A lista era uma só, de até 700 obras, com uma busca por texto. Quem
  // recebe o link quer ver o que a pessoa está lendo agora, ou só as
  // favoritas, ou as capas — e tudo isso já desceu na única chamada da
  // estante: filtrar aqui não custa nada ao banco.
  const [aba, setAba] = useState("todos");
  const [vista, setVista] = useState("lista");

  const mostradas = useMemo(
    () =>
      obras.filter(
        (o) => passaNaAba(o, aba) && (!busca.trim() || combinaComBusca(o, busca, tagsVisiveis))
      ),
    [obras, busca, aba]
  );
  const contagem = useMemo(() => {
    const c = {};
    for (const a of ABAS) c[a.id] = obras.filter((o) => passaNaAba(o, a.id)).length;
    return c;
  }, [obras]);
  // Abas vazias saem: "Dropados 0" na estante de outra pessoa é ruído.
  const abas = ABAS.filter((a) => a.id === "todos" || contagem[a.id] > 0);

  // Só para quem abriu logado: a estante dele já está na memória (o app a
  // carrega com a sessão), então "em comum" não é consulta nova. O dono
  // vendo o próprio link não conta — tudo seria "em comum".
  const emComum = useMemo(
    () => (logado && !ehDono ? obras.filter((o) => indice.obraDe(o)).length : 0),
    [logado, ehDono, obras, indice]
  );

  return (
    <>
      {/* ---------- 177.363 px de rolagem, e nenhuma busca ----------
          Medido na maior estante pública do projeto: para chegar ao fim
          dela era preciso rolar o equivalente a 46 telas de celular, sem
          nenhuma forma de procurar. O dono conhece a própria estante; quem
          abre o link, não. */}
      <div className="publica-busca">
        <input
          className="publica-search"
          type="search"
          placeholder="Buscar nome, #tag ou pasta…"
          aria-label="Buscar obra nesta estante"
          autoComplete="off"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
      </div>

      <div className="tabs publica-abas" role="tablist" aria-label="Filtrar esta estante">
        {abas.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            className={`tab ${aba === a.id ? "active" : ""}`}
            // O fundo da aba ativa vem do `data-tab` (index.css), como na
            // estante: sem ele o texto ficava branco sobre o papel.
            data-tab={a.id}
            aria-selected={aba === a.id}
            onClick={() => setAba(a.id)}
          >
            {a.label}
            <span className="count">{contagem[a.id]}</span>
          </button>
        ))}
      </div>
      <div className="publica-controles">
        <Segmentado
          opcoes={VISTAS}
          valor={vista}
          onChange={setVista}
          rotulo="Visualização da estante"
        />
        {emComum > 0 && (
          <span className="publica-comum mono">
            {emComum === 1 ? "1 obra em comum" : `${emComum} obras em comum`} com você
          </span>
        )}
      </div>

      {/* O número acompanha o filtro: dizer "736 obras" com quatro cartões
          na tela é a mesma mentira que a estante privada já tinha
          corrigido na `Toolbar`. */}
      <p className="publica-numeros mono" role="status">
        {busca.trim() || aba !== "todos"
          ? `${mostradas.length} de ${obras.length} obras`
          : `${obras.length} obras${totalLido(obras) ? ` · ${totalLido(obras)} lidos` : ""}`}
      </p>

      {(busca.trim() || aba !== "todos") && !mostradas.length && (
        <div className="empty">
          <div className="kao">(・_・?)</div>
          <div className="big display">Nada com esse nome</div>
          <p>Procure por outro trecho, por uma #tag ou pelo nome de uma pasta.</p>
        </div>
      )}

      {vista === "grade" ? (
        <div className="pub-grade">
          {mostradas.map((o) => (
            <TileDaPublica key={o.id} obra={o} minha={logado && !ehDono && indice.obraDe(o)} />
          ))}
        </div>
      ) : (
        <div className="cards">
          {mostradas.map((o) => (
            <article className={`card st-${o.status}`} key={o.id}>
              <div className="card-top">
                <span className={`status-static ${o.status}`}>{statusLabel(o, o.status)}</span>
                {o.favorite && (
                  <span className="fav-static" role="img" aria-label="Favorito">
                    <IconEstrela className="fav-ico" aria-hidden="true" />
                  </span>
                )}
              </div>
              <div className="card-main">
                <Capa url={o.cover_url} nome={o.name} />
                <div className="card-content">
                  <h3 className="card-title display">{o.name}</h3>
                  <div className="badges">
                    {o.tipo && o.tipo !== "manga" && (
                      <span className="badge tipo">
                        <IconeTipo tipo={o.tipo} /> {tipoDe(o).label}
                      </span>
                    )}
                    {o.rating != null && (
                      <span className="badge rating">★ {fmtChap(o.rating)}/10</span>
                    )}
                  </div>
                  <div className="card-meta">
                    <span className="card-updated mono">{tempoRel(o.updated_at)}</span>
                  </div>
                </div>
              </div>
              <div className="card-bottom">
                <span className="cap-label">{tipoDe(o).unidade.toUpperCase()}</span>
                <span className="cap-num-static display">{fmtChap(o.chapter)}</span>
                {o.last_chapter != null && (
                  <span className="cap-total mono">/ {fmtChap(o.last_chapter)}</span>
                )}
                {logado && !ehDono && importar && (
                  <>
                    <span className="spacer" />
                    <AcaoDoVisitante obra={o} minha={indice.obraDe(o)} importar={importar} />
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}

// ---------- a capa, na grade ----------
// O mesmo desenho do tile da estante (repetido em `publica.css`), sem os
// controles de quem é dono: aqui não há favoritar nem abrir para editar.
function TileDaPublica({ obra, minha }) {
  const pct = progressoDe(obra);
  return (
    <div className={`pub-tile st-${obra.status}`}>
      <div className="pub-tile-capa">
        <Capa
          url={obra.cover_url}
          nome={obra.name}
          alt=""
          baseClass="pub-tile-cover"
          placeholderClassName="pub-tile-ph display"
        />
        {obra.favorite && (
          <span className="pub-tile-fav" role="img" aria-label="Favorito">
            <IconEstrela aria-hidden="true" />
          </span>
        )}
        {pct !== null && (
          <div className="pub-tile-prog">
            <div style={{ width: `${pct}%` }} className={pct >= 100 ? "done" : ""} />
          </div>
        )}
      </div>
      <div className="pub-tile-nome display" title={obra.name}>
        {obra.name}
      </div>
      <div className="pub-tile-cap mono">
        {minha ? (
          <>✓ na sua estante</>
        ) : (
          <>
            {tipoDe(obra).unidade} {fmtChap(obra.chapter)}
            {obra.last_chapter ? ` / ${fmtChap(obra.last_chapter)}` : ""}
          </>
        )}
      </div>
    </div>
  );
}

// ---------- quem visita logado leva a obra para a própria Fila ----------
// A mesma ação da estante de um amigo (`importarDoAmigo`), sem dono
// atribuído: o link público não diz QUEM é a pessoa, só o nome que ela
// mostra. Obra que o visitante já tem não oferece nada para fazer.
export function AcaoDoVisitante({ obra, minha, importar }) {
  if (minha) {
    return (
      <span className="publica-na-sua mono" title="Já está na sua estante">
        ✓ você: {tipoDe(minha).unidade} {fmtChap(minha.chapter)}
      </span>
    );
  }
  return (
    <button type="button" className="con-btn" onClick={() => importar(obra, null)}>
      ＋ Fila
    </button>
  );
}
