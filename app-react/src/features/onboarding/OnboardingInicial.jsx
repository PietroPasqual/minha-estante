import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useStore } from "../../store/useStore";
import Modal from "../../components/Modal";
import { adiar } from "../../lib/adiado";
import { definirAlvo } from "../../lib/meta";
import { gravarOnboarding, lerOnboarding, passosDoOnboarding } from "../../lib/onboarding";
import { observarInstalacaoPwa, pedirInstalacaoPwa } from "../../lib/instalacaoPwa";
import { popularesDeSempre } from "../../services/feedService";
import { indiceDaEstante } from "../../lib/vinculoCatalogo";
import Capa from "../../components/Capa";
import "./onboarding.css";

const ImportarModal = lazy(() => adiar(() => import("../perfil/ImportarModal")));

const ROTULOS = {
  acervo: "Trazer sua primeira obra",
  meta: "Escolher uma meta semanal",
  progresso: "Marcar o primeiro progresso",
  instalacao: "Instalar como aplicativo",
};

export default function OnboardingInicial({ forcar = false }) {
  const user = useStore((s) => s.user);
  const obras = useStore((s) => s.obras);
  const formAberto = useStore((s) => s.formAberto);
  const abrirForm = useStore((s) => s.abrirForm);
  const atualizarMeta = useStore((s) => s.atualizarMeta);
  const mudarCap = useStore((s) => s.mudarCap);
  const adicionarDoCatalogo = useStore((s) => s.adicionarDoCatalogo);
  const mostrarToast = useStore((s) => s.mostrarToast);

  const [preferencias, setPreferencias] = useState(() => ({
    ...lerOnboarding(user?.id),
    ...(forcar ? { encerrado: false } : {}),
  }));
  const [importando, setImportando] = useState(false);
  const [aguardandoForm, setAguardandoForm] = useState(false);
  const [alvo, setAlvo] = useState("10");
  const [pwa, setPwa] = useState({ instalado: false, disponivel: false });
  const [mostrarAjuda, setMostrarAjuda] = useState(false);
  // ---------- começar sem digitar ----------
  // Quem não tem conta no AniList nem no MyAnimeList tinha uma saída só:
  // "Adicionar manualmente", um formulário inteiro para a primeira obra.
  // As mais populares do próprio Estanty viram uma grade de toque: três
  // toques e a estante já tem vida, sem teclado. A grade nasce aberta só
  // para quem chega com a estante vazia, e continua aberta depois do
  // primeiro toque — o passo conclui, mas a pessoa ainda está escolhendo.
  const [populares, setPopulares] = useState([]);
  const [escolhendo] = useState(() => obras.length === 0);
  useEffect(() => {
    if (!escolhendo) return;
    let vivo = true;
    popularesDeSempre()
      .then((lista) => vivo && setPopulares(lista.slice(0, 8)))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [escolhendo]);
  const naEstante = useMemo(() => indiceDaEstante(obras), [obras]);

  useEffect(() => observarInstalacaoPwa(setPwa), []);
  useEffect(() => {
    if (!preferencias.iniciado) gravarOnboarding(user.id, { iniciado: true });
    // A chave da conta não muda durante esta montagem: o App usa o id
    // como `key` e remonta o fluxo quando a sessão troca.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const passos = useMemo(
    () =>
      passosDoOnboarding({
        obras,
        metaEscolhida: preferencias.metaEscolhida,
        instalado: pwa.instalado,
      }),
    [obras, preferencias.metaEscolhida, pwa.instalado]
  );
  const feitos = Object.values(passos).filter(Boolean).length;
  const passoAtual = Object.keys(passos).find((id) => !passos[id]);
  const obraParaMarcar =
    obras.find((obra) => !["finalizado", "abandonado"].includes(obra.status)) || obras[0];

  const guardar = (mudanca) => {
    const proximo = gravarOnboarding(user.id, mudanca);
    setPreferencias(proximo);
  };

  const salvarMeta = () => {
    const numero = Number.parseInt(alvo, 10);
    if (!Number.isFinite(numero) || numero < 1 || numero > 999) {
      mostrarToast("Escolha uma meta entre 1 e 999.");
      return;
    }
    definirAlvo(numero);
    atualizarMeta();
    guardar({ metaEscolhida: true });
    mostrarToast(`Meta definida: ${numero} por semana.`);
  };

  const instalar = async () => {
    const resultado = await pedirInstalacaoPwa();
    if (!resultado.instalado && !resultado.disponivel) setMostrarAjuda(true);
  };

  const encerrar = () => guardar({ encerrado: true });

  if (preferencias.encerrado) return null;
  if (importando)
    return (
      <Suspense fallback={null}>
        <ImportarModal onClose={() => setImportando(false)} />
      </Suspense>
    );
  if (aguardandoForm && formAberto) return null;

  return (
    <Modal onClose={encerrar} className="onboarding-modal" rotulo="Primeiros passos">
      <div className="onboarding-cabecalho">
        <span className="onboarding-selo mono">COMECE POR AQUI</span>
        <div className="onboarding-titulo">
          <div>
            <span className="onboarding-etapa mono">PRIMEIROS PASSOS</span>
            <h2 className="display">Monte sua estante</h2>
          </div>
          <strong className="onboarding-contador" aria-label={`${feitos} de 4 passos concluídos`}>
            {feitos}
            <span>/4</span>
          </strong>
        </div>
        <p className="sub">Traga sua lista ou comece do zero. O resto você conclui enquanto usa.</p>
        <div className="onboarding-marcas" aria-hidden="true">
          {Object.keys(passos).map((id) => (
            <span className={passos[id] ? "preenchida" : ""} key={id} />
          ))}
        </div>
      </div>

      <ol className="onboarding-passos">
        {Object.entries(passos).map(([id, concluido], indice) => (
          <li
            className={`${concluido ? "concluido" : ""} ${passoAtual === id ? "atual" : ""}`}
            key={id}
          >
            <span className="onboarding-numero" aria-hidden="true">
              {concluido ? "✓" : indice + 1}
            </span>
            <div className="onboarding-conteudo">
              <strong>{ROTULOS[id]}</strong>

              {id === "acervo" && escolhendo && populares.length > 0 && (
                <div className="onboarding-populares">
                  <p>Toque no que você quer acompanhar:</p>
                  <ul className="onboarding-grade">
                    {populares.map((m) => {
                      const ja = Boolean(naEstante.obraDe(m));
                      return (
                        <li key={m.midia_id}>
                          <button
                            type="button"
                            className={`onboarding-popular ${ja ? "na-estante" : ""}`}
                            onClick={() => !ja && adicionarDoCatalogo(m)}
                            aria-pressed={ja}
                            aria-label={ja ? `${m.titulo}, já na estante` : `Adicionar ${m.titulo}`}
                          >
                            <Capa
                              url={m.capa_url}
                              nome={m.titulo}
                              alt=""
                              baseClass="onboarding-popular-capa"
                              placeholderClassName="onboarding-popular-capa onboarding-popular-ph display"
                            />
                            {ja && (
                              <span className="onboarding-popular-ok" aria-hidden="true">
                                ✓
                              </span>
                            )}
                            <span className="onboarding-popular-nome">{m.titulo}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {id === "acervo" && !concluido && (
                <>
                  <p>Importe situação, progresso e notas sem montar tudo de novo.</p>
                  <div className="onboarding-acoes">
                    <button
                      type="button"
                      className="onboarding-acao-principal"
                      onClick={() => setImportando(true)}
                    >
                      Importar minha lista
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => {
                        setAguardandoForm(true);
                        abrirForm(null);
                      }}
                    >
                      Adicionar manualmente
                    </button>
                  </div>
                </>
              )}

              {id === "meta" && !concluido && (
                <>
                  <p>Escolha um ritmo possível. Você pode mudá-lo depois.</p>
                  <div className="onboarding-meta">
                    <input
                      type="number"
                      min="1"
                      max="999"
                      inputMode="numeric"
                      value={alvo}
                      onChange={(e) => setAlvo(e.target.value)}
                      aria-label="Meta por semana"
                    />
                    <button type="button" className="btn-fetch" onClick={salvarMeta}>
                      Definir meta
                    </button>
                  </div>
                </>
              )}

              {id === "progresso" && !concluido && (
                <>
                  <p>
                    {obraParaMarcar
                      ? `Registre agora seu avanço em “${obraParaMarcar.name}”.`
                      : "Adicione ou importe uma obra primeiro."}
                  </p>
                  {obraParaMarcar && (
                    <button
                      type="button"
                      className="btn-fetch"
                      onClick={() => mudarCap(obraParaMarcar.id, 1)}
                    >
                      Marcar +1
                    </button>
                  )}
                </>
              )}

              {id === "instalacao" && !concluido && (
                <>
                  <p>Abra o Estanty em tela cheia, como os outros aplicativos.</p>
                  <button type="button" className="btn-fetch" onClick={instalar}>
                    {pwa.disponivel ? "Instalar aplicativo" : "Como instalar"}
                  </button>
                  {mostrarAjuda && (
                    <p className="onboarding-ajuda" role="status">
                      Abra o menu do navegador e escolha “Instalar aplicativo” ou “Adicionar à tela
                      inicial”. No iPhone, use Compartilhar → Adicionar à Tela de Início.
                    </p>
                  )}
                </>
              )}

              {concluido && <span className="onboarding-feito">Concluído</span>}
            </div>
          </li>
        ))}
      </ol>

      <div className="modal-actions onboarding-rodape">
        <button type="button" className="onboarding-adiar" onClick={encerrar}>
          Pular por enquanto
        </button>
        <button
          type="button"
          className="onboarding-finalizar"
          onClick={encerrar}
          disabled={feitos < 3}
        >
          {feitos === 4 ? "Tudo pronto" : "Continuar na estante"}
        </button>
      </div>
    </Modal>
  );
}
