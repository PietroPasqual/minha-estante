import { useRef, useState } from "react";
import { useStore } from "../../store/useStore";
import Modal from "../../components/Modal";
import { lerFonte, importarObras } from "../../services/importService";
import { prepararImportacao, resumoDaImportacao } from "../../lib/importar";
import { STATUS, tipoDe } from "../../lib/helpers";

// ---------- Importar a lista de outro site ----------
// Quatro fases, e a ordem é a promessa que a tela faz: escolher a fonte,
// VER o que vai entrar, gravar, e saber o que aconteceu. A prévia não é
// enfeite — é o passo que evita a pessoa descobrir depois que importou
// trezentas obras repetidas em cima da estante que ela já tinha.
//
// Nada é gravado antes do botão da prévia. A leitura da fonte não toca no
// Supabase, e o `prepararImportacao` é puro.

// `campo` é o que a tela precisa saber de cada fonte: uma pede o @ da
// conta, outra pede um arquivo. Antes isso era a pergunta `fonte ===
// "anilist"` espalhada em três lugares — que respondia "arquivo" para o
// Trakt, uma fonte de @ que ainda não existia quando ela foi escrita.
const FONTES = [
  { id: "anilist", nome: "AniList", campo: "nick" },
  { id: "mal", nome: "MyAnimeList", campo: "arquivo" },
  { id: "trakt", nome: "Trakt", campo: "nick" },
];

const campoDa = (id) => (FONTES.find((f) => f.id === id) || FONTES[0]).campo;

// A linha de uma obra na prévia. Sai como componente para o `map` não
// virar vinte linhas de JSX aninhado.
function LinhaPrevia({ item, marcada, aoMarcar }) {
  const { obra } = item;
  const t = tipoDe(obra);
  const status = (STATUS[obra.status] || {}).label || obra.status;
  const progresso = obra.last_chapter
    ? `${obra.chapter}/${obra.last_chapter} ${t.unidade}`
    : `${obra.chapter} ${t.unidade}`;

  return (
    <label className="import-item">
      <input type="checkbox" checked={marcada} onChange={aoMarcar} />
      <span className="import-nome">{obra.name}</span>
      <span className="import-meta">
        {t.emoji} {status} · {progresso}
      </span>
    </label>
  );
}

export default function ImportarModal({ onClose }) {
  const user = useStore((s) => s.user);
  const obras = useStore((s) => s.obras);
  const setObras = useStore((s) => s.setObras);
  const mostrarToast = useStore((s) => s.mostrarToast);

  const [fase, setFase] = useState("fonte"); // fonte | previa | gravando | fim
  const [fonte, setFonte] = useState("anilist");
  const [nick, setNick] = useState("");
  const [arquivo, setArquivo] = useState(null);
  const [erro, setErro] = useState("");
  const [lendo, setLendo] = useState(false);
  const [previa, setPrevia] = useState(null);
  // Índices marcados. Um Set de índice, e não uma cópia da lista com
  // `marcada` dentro: desmarcar não pode reconstruir trezentos objetos a
  // cada toque.
  const [marcadas, setMarcadas] = useState(() => new Set());
  const [andamento, setAndamento] = useState({ feitas: 0, total: 0 });
  const [fim, setFim] = useState(null);
  const arquivoRef = useRef(null);
  const nomeDaFonte = (FONTES.find((f) => f.id === fonte) || FONTES[0]).nome;

  const ler = async () => {
    setErro("");
    setLendo(true);
    try {
      const entradas = await lerFonte(fonte, campoDa(fonte) === "nick" ? nick : arquivo);
      const r = prepararImportacao(entradas, obras);
      if (!r.novas.length && !r.duplicadas.length) {
        setErro("Não achei obras nessa lista.");
        return;
      }
      setPrevia(r);
      // Tudo marcado de saída: quem quer a lista inteira — que é quase
      // todo mundo — não precisa tocar em nada. Quem quer escolher
      // desmarca, e é a mesma tela.
      setMarcadas(new Set(r.novas.map((_, i) => i)));
      setFase("previa");
    } catch (e) {
      // A mensagem vem pronta dos importadores, em português e dizendo o
      // que fazer. Trocá-la por uma genérica aqui apagaria justamente a
      // parte útil.
      setErro(e.message || "Não consegui ler essa lista.");
    } finally {
      setLendo(false);
    }
  };

  const escolhidas = () => (previa ? previa.novas.filter((_, i) => marcadas.has(i)) : []);

  const gravar = async () => {
    const itens = escolhidas();
    if (!itens.length) return;

    setFase("gravando");
    setAndamento({ feitas: 0, total: itens.length });
    const { criadas, falhas } = await importarObras(itens, user.id, setAndamento);

    // A estante recebe as novas na frente, como qualquer obra recém
    // criada. Sem isto a pessoa fecharia o modal numa estante que
    // continua igual, e só veria a diferença ao recarregar.
    //
    // `useStore.getState().obras` na hora de gravar, não a `obras` do
    // fecho: a importação demora (é em lotes, com rede a cada um), e
    // outro aparelho pode mudar a estante nesse meio-tempo — o
    // `useRealtimeObras` existe exatamente para isso. Mesclar em cima
    // do fecho VELHO apagaria essa mudança concorrente.
    if (criadas.length) setObras([...criadas, ...useStore.getState().obras]);
    setFim({ criadas: criadas.length, falhas, duplicadas: previa.duplicadas.length });
    setFase("fim");
  };

  const alternar = (i) => {
    setMarcadas((antes) => {
      const novo = new Set(antes);
      if (novo.has(i)) novo.delete(i);
      else novo.add(i);
      return novo;
    });
  };

  const fechar = () => {
    if (fim && fim.criadas) mostrarToast(resumoDaImportacao(fim));
    onClose();
  };

  return (
    <Modal
      onClose={fase === "gravando" ? () => {} : fechar}
      className="medio"
      rotulo="Importar lista"
    >
      <h2 className="display">Importar lista</h2>

      {fase === "fonte" && (
        <>
          <p className="sub">
            Traga sua lista de outro site. Você vê tudo o que vai entrar antes de qualquer coisa ser
            salva.
          </p>

          <div className="import-fontes" role="group" aria-label="De onde importar">
            {FONTES.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`chip ${fonte === f.id ? "on" : ""}`}
                onClick={() => {
                  setFonte(f.id);
                  setErro("");
                }}
              >
                {f.nome}
              </button>
            ))}
          </div>

          {campoDa(fonte) === "nick" ? (
            <div className="field">
              <label htmlFor="import-nick">Seu usuário no {nomeDaFonte}</label>
              <input
                id="import-nick"
                type="text"
                value={nick}
                onChange={(e) => setNick(e.target.value)}
                placeholder="fulano"
                autoComplete="off"
              />
              {/* ---------- o que NÃO vem, dito antes ---------- */}
              {/* O dono importou a lista dele e sentiu falta da anotação
                  pessoal. A leitura aqui é pública — atende pelo @, sem
                  login no AniList —, e lá a anotação de cada entrada é
                  campo privado do dono da lista. Trazê-la exigiria OAuth,
                  ou seja, login de terceiro num app que não tem nenhum.

                  Dizer isto ANTES de importar custa uma linha e evita a
                  pergunta que o dono já fez: quem lê aqui sabe o que
                  esperar em vez de procurar a anotação depois, obra por
                  obra. O que ele escreveu continua no AniList — nada é
                  apagado de lá. */}
              {fonte === "anilist" ? (
                <div className="fetch-hint">
                  A lista precisa estar pública no AniList (Settings → Lists). Mangá e anime vêm
                  juntos.
                  <br />
                  Progresso, nota, situação e gêneros vêm. A sua anotação pessoal de cada obra não —
                  ela é privada no AniList, e esta leitura é a pública.
                </div>
              ) : (
                /* ---------- o mesmo aviso, com o que muda no Trakt ---------- */
                /* Duas coisas que a pessoa só descobriria depois: a capa não
                   vem (o Trakt não serve imagem na API pública, e o app vai
                   buscá-la pelo título), e série no ar em que ela está em dia
                   entra como "vendo", não como finalizada — que é o certo, mas
                   surpreende quem conta as finalizadas. */
                <div className="fetch-hint">
                  O perfil precisa estar público no Trakt (Settings → Privacy). Série, dorama, anime
                  e filme vêm juntos.
                  <br />
                  Progresso, nota, gêneros e a watchlist (que vira a fila de Começar) vêm. A capa
                  não — o app a procura depois, pelo título.
                </div>
              )}
            </div>
          ) : (
            <div className="field">
              <span className="rotulo-grupo" id="g-import-arq">
                Arquivo exportado
              </span>
              <div className="backup-row" role="group" aria-labelledby="g-import-arq">
                <button
                  type="button"
                  className="btn-fetch"
                  onClick={() => arquivoRef.current?.click()}
                >
                  {arquivo ? arquivo.name : "Escolher arquivo"}
                </button>
                <input
                  ref={arquivoRef}
                  type="file"
                  accept=".xml,.gz,application/xml,text/xml,application/gzip"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const f = e.target.files[0];
                    e.target.value = "";
                    if (f) {
                      setArquivo(f);
                      setErro("");
                    }
                  }}
                />
              </div>
              <div className="fetch-hint">
                No MyAnimeList: Lista → Export. Pode enviar o .xml.gz do jeito que baixou.
              </div>
            </div>
          )}

          {erro && <p className="import-erro">{erro}</p>}

          <div className="modal-actions">
            <button type="button" className="btn-ghost" onClick={fechar}>
              Cancelar
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={ler}
              disabled={lendo || (campoDa(fonte) === "nick" ? !nick.trim() : !arquivo)}
            >
              {lendo ? "Lendo…" : "Ver prévia"}
            </button>
          </div>
        </>
      )}

      {fase === "previa" && (
        <>
          <p className="sub">
            <strong>{previa.novas.length}</strong> {previa.novas.length === 1 ? "obra" : "obras"}{" "}
            para importar
            {previa.duplicadas.length > 0 && (
              <>
                {" · "}
                {previa.duplicadas.length} {previa.duplicadas.length === 1 ? "já está" : "já estão"}{" "}
                na estante
              </>
            )}
          </p>

          {previa.novas.length > 0 && (
            <div className="import-topo">
              <button
                type="button"
                className="chip"
                onClick={() =>
                  setMarcadas(
                    marcadas.size === previa.novas.length
                      ? new Set()
                      : new Set(previa.novas.map((_, i) => i))
                  )
                }
              >
                {marcadas.size === previa.novas.length ? "Desmarcar todas" : "Marcar todas"}
              </button>
            </div>
          )}

          <div className="import-lista">
            {previa.novas.map((item, i) => (
              <LinhaPrevia
                key={`${item.obra.name}-${i}`}
                item={item}
                marcada={marcadas.has(i)}
                aoMarcar={() => alternar(i)}
              />
            ))}
            {previa.novas.length === 0 && (
              <p className="import-vazio">
                Tudo dessa lista já está na sua estante. Nada a importar.
              </p>
            )}
          </div>

          {/* As repetidas ficam à vista, mas fechadas: são a resposta de
              "cadê as outras 200?" e não podem empurrar as novas para
              fora da tela. */}
          {previa.duplicadas.length > 0 && (
            <details className="import-dup">
              <summary>
                {previa.duplicadas.length}{" "}
                {previa.duplicadas.length === 1
                  ? "já está na estante (não será importada)"
                  : "já estão na estante (não serão importadas)"}
              </summary>
              <ul>
                {previa.duplicadas.map((d, i) => (
                  <li key={`${d.obra.name}-${i}`}>{d.obra.name}</li>
                ))}
              </ul>
            </details>
          )}

          <div className="modal-actions">
            <button type="button" className="btn-ghost" onClick={() => setFase("fonte")}>
              Voltar
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={gravar}
              disabled={marcadas.size === 0}
            >
              Importar {marcadas.size > 0 ? marcadas.size : ""}
            </button>
          </div>
        </>
      )}

      {fase === "gravando" && (
        <>
          <p className="sub">Importando… não feche esta janela.</p>
          <p className="import-andamento">
            {andamento.feitas} de {andamento.total}
          </p>
        </>
      )}

      {fase === "fim" && (
        <>
          <p className="sub">{resumoDaImportacao(fim)}</p>
          {fim.falhas > 0 && (
            <p className="fetch-hint">
              As que falharam não entraram e podem ser adicionadas à mão — o resto está na estante.
            </p>
          )}
          <div className="modal-actions">
            <button type="button" className="btn-primary" onClick={fechar}>
              Fechar
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
