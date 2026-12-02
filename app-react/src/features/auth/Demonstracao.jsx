import { useEffect, useRef, useState } from "react";
import Marca from "../../components/Marca";
import { TIPOS } from "../../lib/helpers";
import { prepararImportacao } from "../../lib/importar";
import DemonstracaoImportacao from "./DemonstracaoImportacao";
import CardDemonstracao from "./CardDemonstracao";
import { IconBusca } from "../../components/Icons";
import EstadoEstanteVazia from "../../components/EstadoEstanteVazia";
import FiltrosAtivos from "../../components/FiltrosAtivos";
import Camada from "../../components/Camada";
import DialogoDemonstracao from "./DialogoDemonstracao";
import PainelFiltros from "../estante/PainelFiltros";
import BarraEstante, { BotaoFiltrosEstante, BotaoArquivoEstante } from "../estante/BarraEstante";
import { filtrarObras, contarFiltros } from "../../lib/filtros";
import {
  capTravado,
  statusTravado,
  limitarAoTotal,
  chegouAoFim,
  completarProgresso,
  carimbarFim,
  reler,
} from "../../lib/releitura";
import { estaArquivada, alternarArquivo } from "../../lib/arquivo";
import { descreverEstanteVazia } from "../../lib/estado-estante-vazia";
import AbasDemonstracao from "./AbasDemonstracao";
import { exemplosDaDemonstracao } from "./dadosDemonstracao";
import RodapePublico from "./RodapePublico";
import { guardarObrasDaDemonstracao } from "../../lib/demonstracaoGuardada";
import "./publico.css";

// Apenas estado desta tela: experimentar não cria sessão, não escreve
// na loja da estante e não salva exemplos na conta que será criada.
//
// O que a PESSOA criou aqui (não os exemplos) fica guardado neste
// aparelho, e o primeiro login oferece trazê-lo — ver
// lib/demonstracaoGuardada.js. Os exemplos continuam fora da conta.
export default function Demonstracao({ aoVoltar, aoCriarConta, aoAjuda }) {
  const [obras, setObras] = useState(exemplosDaDemonstracao);
  // A faixa de convite fixa só aparece depois do primeiro toque: quem
  // mexeu em alguma obra (progresso, favorito, nova obra…) já viu o
  // produto funcionar, e é a hora de dizer que dá para guardar. O convite
  // grande do fim da página continua lá para quem rola até ele.
  const [obrasIniciais] = useState(obras);
  const mexeu = obras !== obrasIniciais;
  const [tipo, setTipo] = useState("");
  const [aba, setAba] = useState("todos");
  const [busca, setBusca] = useState("");
  const [nome, setNome] = useState("");
  const [tipoNovo, setTipoNovo] = useState("manga");
  const [total, setTotal] = useState("12");
  const [erro, setErro] = useState("");
  const [anuncio, setAnuncio] = useState("");
  const [reinicios, setReinicios] = useState(0);
  const proximoId = useRef(0);
  const titulo = useRef(null);
  const campoBusca = useRef(null);
  const botaoFiltros = useRef(null);
  const formulario = useRef(null);
  const origemMudanca = useRef(null);
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [buscaAberta, setBuscaAberta] = useState(false);
  const [tagsAtivas, setTagsAtivas] = useState([]);
  const [modoTag, setModoTag] = useState("e");
  const [notaMin, setNotaMin] = useState(0);
  const [ordem, setOrdem] = useState("recent");
  const [mostrarArquivadas, setMostrarArquivadas] = useState(false);
  const [confirmandoId, setConfirmandoId] = useState(null);
  const [dialogo, setDialogo] = useState(null);
  const [todasNoCelular, setTodasNoCelular] = useState(false);
  useEffect(() => {
    document.documentElement.scrollTop = 0;
    titulo.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    guardarObrasDaDemonstracao(obras);
  }, [obras]);

  useEffect(() => {
    if (!confirmandoId) return undefined;
    const prazo = setTimeout(() => setConfirmandoId(null), 3000);
    return () => clearTimeout(prazo);
  }, [confirmandoId]);

  useEffect(() => {
    const cartao = origemMudanca.current;
    origemMudanca.current = null;
    if (
      cartao &&
      (!cartao.isConnected || getComputedStyle(cartao).display === "none") &&
      (document.activeElement === document.body || cartao.contains(document.activeElement))
    )
      document.getElementById(`demo-aba-${aba}`)?.focus();
  }, [obras, aba]);

  const editar = (id, alteracoes) => {
    origemMudanca.current = document.activeElement?.closest(".demo-card");
    setObras((atuais) =>
      atuais.map((obra) => (obra.id === id ? { ...obra, ...alteracoes } : obra))
    );
  };
  const definirProgresso = (obra, valor) => {
    if (capTravado(obra)) return;
    if (String(valor).trim() === "" || !Number.isFinite(Number(valor))) return;
    const chapter = Math.max(0, limitarAoTotal(obra, Number(valor)));
    const status = chegouAoFim(obra, chapter) ? "finalizado" : chapter > 0 ? "lendo" : obra.status;
    editar(obra.id, carimbarFim(obra, { chapter, status }));
    setAnuncio(
      `${obra.name}: ${TIPOS[obra.tipo].unidadeLonga.toLowerCase()} ${chapter} de ${obra.last_chapter}.`
    );
  };
  const avancar = (obra, quantidade) => definirProgresso(obra, obra.chapter + quantidade);
  const mudarStatus = (obra, status) => {
    if (statusTravado(obra)) return;
    editar(obra.id, carimbarFim(obra, completarProgresso(obra, { status })));
  };
  const alternarTag = (tag) =>
    setTagsAtivas((atuais) =>
      atuais.includes(tag) ? atuais.filter((item) => item !== tag) : [...atuais, tag]
    );
  const limparSelecao = () => {
    setBusca("");
    setTipo("");
    setTagsAtivas([]);
    setNotaMin(0);
    setModoTag("e");
  };
  const adicionar = (e) => {
    e.preventDefault();
    const quantidade = Number(total);
    if (!nome.trim()) {
      setErro("Digite o nome da obra para continuar.");
      document.getElementById("demo-nome")?.focus();
      return;
    }
    if (!Number.isSafeInteger(quantidade) || quantidade < 1 || quantidade > 100000) {
      setErro("Informe um total inteiro entre 1 e 100.000.");
      document.getElementById("demo-total")?.focus();
      return;
    }
    const id = `demo-nova-${++proximoId.current}`;
    setObras((atuais) => [
      {
        id,
        name: nome.trim(),
        tipo: tipoNovo,
        chapter: 0,
        last_chapter: quantidade,
        status: "comecar",
        favorite: false,
      },
      ...atuais,
    ]);
    limparSelecao();
    setMostrarArquivadas(false);
    setAba("todos");
    setAnuncio(`${nome.trim()} adicionada à demonstração.`);
    setNome("");
    setErro("");
  };
  const visiveis = filtrarObras(obras, {
    tipo,
    aba,
    busca,
    tags: tagsAtivas,
    modoTag,
    notaMin,
    ordem,
    mostrarArquivadas,
  });
  const temFiltros = Boolean(busca.trim() || tipo || tagsAtivas.length || notaMin > 0);
  const noCelular = todasNoCelular ? visiveis.length : Math.min(2, visiveis.length);
  const verTodasNoCelular = () => {
    setTodasNoCelular(true);
    requestAnimationFrame(() =>
      document
        .querySelector("#demo-lista > .demo-card:nth-child(3) :is(select:not(:disabled), button)")
        ?.focus()
    );
  };
  const limparFiltros = () => {
    limparSelecao();
    document.getElementById(`demo-aba-${aba}`)?.focus();
  };
  const verTodas = () => {
    setAba("todos");
    document.getElementById("demo-aba-todos")?.focus();
  };
  const abrirFormulario = () => {
    formulario.current.open = true;
    document.getElementById("demo-nome")?.focus();
  };
  const vazio = descreverEstanteVazia({ obras, aba, filtrando: temFiltros, mostrarArquivadas });
  const acoesVazio = {
    limpar: { rotulo: "Limpar os filtros", onClick: limparFiltros },
    todos: { rotulo: "Ver todas as obras", onClick: verTodas },
    adicionar: { rotulo: "Adicionar obra de exemplo", onClick: abrirFormulario },
    estante: {
      rotulo: "Voltar à estante",
      onClick: () => {
        setMostrarArquivadas(false);
        verTodas();
      },
    },
    arquivo: {
      rotulo: "Ver obras arquivadas",
      onClick: () => {
        setMostrarArquivadas(true);
        verTodas();
      },
    },
  };
  const modeloFiltros = {
    obras,
    filtroTipo: tipo,
    setFiltroTipo: setTipo,
    ordem,
    setOrdem,
    tagsAtivas,
    alternarTag,
    modoTag,
    setModoTag,
    notaMin,
    setNotaMin,
    limparFiltros: limparSelecao,
    busca,
    setBusca,
  };
  const acoesDoCard = (obra) => ({
    mudarCap: (_id, quantidade) => avancar(obra, quantidade),
    definirCap: (_id, valor) => definirProgresso(obra, valor),
    toggleFavorito: () => {
      editar(obra.id, { favorite: !obra.favorite });
      setAnuncio(`${obra.name} ${obra.favorite ? "removida dos" : "adicionada aos"} favoritos.`);
    },
    mudarStatus: (_id, status) => mudarStatus(obra, status),
    reler: () => {
      editar(obra.id, reler(obra));
      setAnuncio(`${obra.name}: nova leitura iniciada.`);
    },
    alternarTag,
    pedirExclusao: () => {
      if (confirmandoId !== obra.id) {
        setConfirmandoId(obra.id);
        return;
      }
      setObras((atuais) => atuais.filter((item) => item.id !== obra.id));
      setConfirmandoId(null);
      setAnuncio(`${obra.name} removida da demonstração.`);
      document.getElementById(`demo-aba-${aba}`)?.focus();
    },
    abrirForm: () => setDialogo({ tipo: "editar", obra }),
    alternarArquivo: () => {
      editar(obra.id, { tags: alternarArquivo(obra) });
      setAnuncio(`${obra.name} ${estaArquivada(obra) ? "desarquivada" : "arquivada"}.`);
      document.getElementById(`demo-aba-${aba}`)?.focus();
    },
    abrirHistorico: () => setDialogo({ tipo: "historico", obra }),
    recomendar: () => setDialogo({ tipo: "recomendar", obra }),
    iniciarSessaoLeitura: () => setDialogo({ tipo: "foco", obra }),
    alternarSelecao: () => {},
    registrarCapaQuebrada: () => {},
    confirmarCapaFuncionando: () => {},
  });
  const importarExemplos = (entradas) => {
    // Reconfere as duplicatas: alguém pode adicionar uma obra à mão
    // depois de abrir a prévia. O progresso existente nunca é substituído.
    const preparada = prepararImportacao(entradas, obras);
    const novas = preparada.novas.map(({ obra }) => ({
      ...obra,
      id: `demo-nova-${++proximoId.current}`,
      favorite: false,
    }));
    setObras((atuais) => [...novas, ...atuais]);
    limparSelecao();
    setMostrarArquivadas(false);
    setAba("todos");
    setAnuncio("Importação de exemplo concluída. Confira as obras na demonstração.");
    return { criadas: novas.length, falhas: 0, duplicadas: preparada.duplicadas.length };
  };

  return (
    <div id="demonstracao-view">
      <header className="masthead">
        <div className="masthead-inner">
          <Marca />
          <button
            type="button"
            className="logout-btn mast-busca"
            aria-label="Buscar na estante"
            onClick={() => setBuscaAberta(true)}
          >
            <IconBusca aria-hidden="true" />
          </button>
        </div>
      </header>
      <main className={`container demo-wrap${mexeu ? " com-faixa" : ""}`}>
        <div className="demo-navegacao">
          <button type="button" className="auth-voltar" onClick={aoVoltar}>
            ← Voltar
          </button>
          <span className="demo-etiqueta">Demonstração · sem cadastro</span>
        </div>
        <div className="demo-intro">
          <h2 className="display" ref={titulo} tabIndex={-1}>
            Sua estante de exemplo.
          </h2>
          <p>Avance, organize e favorite suas histórias.</p>
          <p className="demo-aviso">
            Capas e dados ilustrativos. As alterações duram até sair da demo.
          </p>
        </div>
        <BarraEstante
          busca={busca}
          aoBuscar={setBusca}
          campo={campoBusca}
          resumo={
            <span
              className="demo-contagem"
              role="status"
              aria-label="Resultados da demonstração"
              aria-live="polite"
              aria-atomic="true"
            >
              <span className="demo-contagem-desktop">
                {visiveis.length} {visiveis.length === 1 ? "obra" : "obras"}
              </span>
              <span className="demo-contagem-celular">
                {noCelular}
                {visiveis.length > noCelular ? ` de ${visiveis.length}` : ""}{" "}
                {visiveis.length === 1 ? "obra" : "obras"}
              </span>
            </span>
          }
          aoAdicionar={abrirFormulario}
        >
          <span className="spacer" />
          <BotaoFiltrosEstante
            id="demo-filtros"
            referencia={botaoFiltros}
            aberto={filtrosAbertos}
            quantidade={contarFiltros({ tipo, tags: tagsAtivas, notaMin, busca })}
            aoAbrir={() => setFiltrosAbertos(true)}
          />
          <BotaoArquivoEstante
            ativo={mostrarArquivadas}
            aoAlternar={() => {
              setMostrarArquivadas(!mostrarArquivadas);
              limparSelecao();
            }}
          />
        </BarraEstante>
        <AbasDemonstracao
          obras={filtrarObras(obras, {
            tipo,
            busca,
            tags: tagsAtivas,
            modoTag,
            notaMin,
            mostrarArquivadas,
          })}
          valor={aba}
          aoMudar={setAba}
        />
        <div className="demo-acoes">
          <details className="demo-adicionar" ref={formulario}>
            <summary>Adicionar obra de exemplo</summary>
            <form onSubmit={adicionar}>
              <div className="field">
                <label htmlFor="demo-nome">Nome da obra</label>
                <input
                  id="demo-nome"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  required
                  maxLength={120}
                  placeholder="Qual é a sua próxima leitura?"
                />
              </div>
              <div className="field">
                <label htmlFor="demo-tipo-novo">Mídia da nova obra</label>
                <select
                  id="demo-tipo-novo"
                  value={tipoNovo}
                  onChange={(e) => setTipoNovo(e.target.value)}
                >
                  {Object.entries(TIPOS).map(([id, midia]) => (
                    <option key={id} value={id}>
                      {midia.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="demo-total">{TIPOS[tipoNovo].rotuloTotal}</label>
                <input
                  id="demo-total"
                  type="number"
                  min={1}
                  max={100000}
                  step={1}
                  required
                  value={total}
                  onChange={(e) => setTotal(e.target.value)}
                />
              </div>
              <button type="submit" className="btn-primary">
                Adicionar à demonstração
              </button>
              <p className="demo-erro" role="alert">
                {erro}
              </p>
            </form>
          </details>
          <DemonstracaoImportacao key={reinicios} obras={obras} aoImportar={importarExemplos} />
        </div>
        <div className="demo-utilitarios">
          <button
            type="button"
            className="link-btn demo-reiniciar"
            onClick={() => {
              setObras(exemplosDaDemonstracao());
              limparSelecao();
              setOrdem("recent");
              setAba("todos");
              setMostrarArquivadas(false);
              setConfirmandoId(null);
              setReinicios((atual) => atual + 1);
              setAnuncio("Exemplos reiniciados.");
            }}
          >
            Reiniciar exemplos
          </button>
          {temFiltros && (
            <button type="button" className="link-btn" onClick={limparFiltros}>
              Limpar filtros
            </button>
          )}
        </div>
        <p className="sr-only" role="status" aria-live="polite">
          {anuncio}
        </p>
        <FiltrosAtivos modelo={modeloFiltros} id="demo-tagbar" idBotaoFiltros="demo-filtros" />
        <div
          className={`cards demo-cards${todasNoCelular ? " todas" : ""}`}
          id="demo-lista"
          role="tabpanel"
          aria-labelledby={`demo-aba-${aba}`}
        >
          {visiveis.map((obra) => (
            <CardDemonstracao
              key={obra.id}
              obra={obra}
              acoes={acoesDoCard(obra)}
              confirmando={confirmandoId === obra.id}
            />
          ))}
          {visiveis.length === 0 && (
            <EstadoEstanteVazia
              etiqueta="Sua estante de exemplo"
              variante={vazio.variante}
              titulo={vazio.titulo}
              linha={vazio.linha}
              acao={acoesVazio[vazio.acao]}
              nota={
                temFiltros
                  ? "Ao limpar os filtros, o progresso e os favoritos desta demo são mantidos."
                  : undefined
              }
            />
          )}
        </div>
        {visiveis.length > noCelular && (
          <button type="button" className="btn-ghost demo-ver-todas" onClick={verTodasNoCelular}>
            Ver as {visiveis.length} obras
          </button>
        )}
        <section className="demo-convite">
          <h3 className="display">Agora, a sua estante.</h3>
          <p>Crie sua conta para guardar suas obras e continuar em outros aparelhos.</p>
          <button type="button" className="btn-primary" onClick={aoCriarConta}>
            Criar minha estante
          </button>
          <p className="demo-aviso">
            Sua conta começa vazia. Você pode adicionar suas obras ou importar uma lista do AniList
            ou MyAnimeList.
          </p>
        </section>
        <RodapePublico aoAjuda={aoAjuda} />
      </main>
      {mexeu && (
        <div className="demo-faixa">
          <span>Gostou? Crie sua conta em 10s</span>
          <button type="button" className="btn-primary" onClick={aoCriarConta}>
            Criar minha estante →
          </button>
        </div>
      )}
      {filtrosAbertos && (
        <PainelFiltros
          modelo={modeloFiltros}
          quantidade={visiveis.length}
          ancora={botaoFiltros}
          onFechar={() => setFiltrosAbertos(false)}
        />
      )}
      {buscaAberta && (
        <Camada
          rotulo="Buscar na estante"
          className="camada-busca"
          onFechar={() => setBuscaAberta(false)}
        >
          <div className="busca-camada-campo">
            <IconBusca aria-hidden="true" />
            <input
              className="busca-camada-input"
              type="search"
              autoFocus
              aria-label="Buscar por nome, tag ou pasta"
              placeholder="Nome, #tag ou pasta…"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && setBuscaAberta(false)}
            />
          </div>
          <p className="mono">
            {visiveis.length} {visiveis.length === 1 ? "obra encontrada" : "obras encontradas"}
          </p>
          <button type="button" className="busca-camada-ver" onClick={() => setBuscaAberta(false)}>
            Ver na estante
          </button>
        </Camada>
      )}
      {dialogo && (
        <DialogoDemonstracao
          key={`${dialogo.tipo}-${dialogo.obra.id}`}
          dialogo={dialogo}
          aoFechar={() => setDialogo(null)}
          aoSalvar={(alteracoes) => {
            editar(dialogo.obra.id, alteracoes);
            setDialogo(null);
            setAnuncio(`${dialogo.obra.name} atualizada.`);
          }}
          aoCriarConta={aoCriarConta}
        />
      )}
    </div>
  );
}
