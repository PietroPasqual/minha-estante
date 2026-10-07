import { useEffect, useRef, useState } from "react";
import Marca from "../../components/Marca";
import { ABAS, TIPOS, normalizar } from "../../lib/helpers";
import { prepararImportacao } from "../../lib/importar";
import DemonstracaoImportacao from "./DemonstracaoImportacao";
import CardDemonstracao from "./CardDemonstracao";
import { IconBusca, IconEstrela } from "../../components/Icons";
import AbasDemonstracao from "./AbasDemonstracao";
import { exemplosDaDemonstracao } from "./dadosDemonstracao";
import RodapePublico from "./RodapePublico";
import "./publico.css";

// Apenas estado desta tela: experimentar não cria sessão, não escreve
// na loja da estante e não salva exemplos na conta que será criada.
export default function Demonstracao({ aoVoltar, aoCriarConta, aoAjuda }) {
  const [obras, setObras] = useState(exemplosDaDemonstracao);
  const [tipo, setTipo] = useState("todos");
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
  const campoTipo = useRef(null);
  useEffect(() => {
    document.documentElement.scrollTop = 0;
    titulo.current?.focus({ preventScroll: true });
  }, []);

  const editar = (id, alteracoes) =>
    setObras((atuais) =>
      atuais.map((obra) => (obra.id === id ? { ...obra, ...alteracoes } : obra))
    );
  const avancar = (obra, quantidade) => {
    const chapter = Math.max(0, Math.min(obra.last_chapter, obra.chapter + quantidade));
    editar(obra.id, {
      chapter,
      status: chapter === obra.last_chapter ? "finalizado" : "lendo",
    });
    setAnuncio(
      `${obra.name}: ${TIPOS[obra.tipo].unidadeLonga.toLowerCase()} ${chapter} de ${obra.last_chapter}.`
    );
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
    setTipo("todos");
    setAba("todos");
    setBusca("");
    setAnuncio(`${nome.trim()} adicionada à demonstração.`);
    setNome("");
    setErro("");
  };
  const visiveis = obras.filter(
    (obra) =>
      (tipo === "todos" || obra.tipo === tipo) &&
      (aba === "todos" || (aba === "favoritos" ? obra.favorite : obra.status === aba)) &&
      normalizar(obra.name).includes(normalizar(busca))
  );
  const temFiltros = Boolean(busca || tipo !== "todos" || aba !== "todos");
  const abaAtual = ABAS.find((item) => item.id === aba).label.replace("★ ", "");
  const semFavoritos = aba === "favoritos" && !obras.some((obra) => obra.favorite);
  const limparFiltros = () => {
    setBusca("");
    setTipo("todos");
    setAba("todos");
    // Volta à lista sem abrir o teclado virtual ao recuperar os resultados.
    document.getElementById("demo-aba-todos")?.focus();
  };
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
    setTipo("todos");
    setAba("todos");
    setBusca("");
    setAnuncio("Importação de exemplo concluída. Confira as obras na demonstração.");
    return { criadas: novas.length, falhas: 0, duplicadas: preparada.duplicadas.length };
  };

  return (
    <div id="demonstracao-view">
      <header className="masthead">
        <div className="masthead-inner">
          <Marca />
        </div>
      </header>
      <main className="container demo-wrap">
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
        <div className="demo-barra">
          <div className="field demo-busca">
            <label htmlFor="demo-busca">Buscar na estante</label>
            <div className="demo-busca-campo">
              <IconBusca aria-hidden="true" />
              <input
                id="demo-busca"
                ref={campoBusca}
                type="search"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Qual história você procura?"
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="demo-filtro">Tipo de mídia</label>
            <select
              id="demo-filtro"
              ref={campoTipo}
              value={tipo}
              onChange={(e) => setTipo(e.target.value)}
            >
              <option value="todos">Todos os tipos</option>
              {Object.entries(TIPOS).map(([id, midia]) => (
                <option key={id} value={id}>
                  {midia.label}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              setObras(exemplosDaDemonstracao());
              setTipo("todos");
              setAba("todos");
              setBusca("");
              setReinicios((atual) => atual + 1);
              setAnuncio("Exemplos reiniciados.");
            }}
          >
            Reiniciar exemplos
          </button>
        </div>
        <AbasDemonstracao obras={obras} valor={aba} aoMudar={setAba} />
        <div className="demo-acoes">
          <details className="demo-adicionar">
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
        <p className="sr-only" role="status" aria-live="polite">
          {anuncio}
        </p>
        <div className="demo-resultados">
          <p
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
              {Math.min(2, visiveis.length)}
              {visiveis.length > 2 ? ` de ${visiveis.length}` : ""}{" "}
              {visiveis.length === 1 ? "obra" : "obras"}
            </span>
          </p>
          {temFiltros && (
            <button type="button" className="link-btn" onClick={limparFiltros}>
              Limpar filtros
            </button>
          )}
        </div>
        {temFiltros && (
          <div className="demo-filtros" role="group" aria-label="Filtros aplicados">
            {busca && (
              <button
                type="button"
                aria-label={`Remover busca por ${busca}`}
                onClick={() => {
                  setBusca("");
                  campoBusca.current?.focus();
                }}
              >
                <span>Busca: “{busca}”</span>
                <span aria-hidden="true">×</span>
              </button>
            )}
            {tipo !== "todos" && (
              <button
                type="button"
                aria-label={`Remover filtro de mídia: ${TIPOS[tipo].label}`}
                onClick={() => {
                  setTipo("todos");
                  campoTipo.current?.focus();
                }}
              >
                <span>{TIPOS[tipo].label}</span>
                <span aria-hidden="true">×</span>
              </button>
            )}
            {aba !== "todos" && (
              <button
                type="button"
                aria-label={`Remover filtro: ${abaAtual}`}
                onClick={() => {
                  setAba("todos");
                  document.getElementById("demo-aba-todos")?.focus();
                }}
              >
                <span>{abaAtual}</span>
                <span aria-hidden="true">×</span>
              </button>
            )}
          </div>
        )}
        <div
          className="cards demo-cards"
          id="demo-lista"
          role="tabpanel"
          aria-labelledby={`demo-aba-${aba}`}
        >
          {visiveis.map((obra) => (
            <CardDemonstracao
              key={obra.id}
              obra={obra}
              aoAvancar={(quantidade) => avancar(obra, quantidade)}
              aoFavoritar={() => {
                editar(obra.id, { favorite: !obra.favorite });
                setAnuncio(
                  `${obra.name} ${obra.favorite ? "removida dos" : "adicionada aos"} favoritos.`
                );
              }}
              aoStatus={(status) =>
                editar(obra.id, {
                  status,
                  ...(status === "finalizado" ? { chapter: obra.last_chapter } : {}),
                })
              }
            />
          ))}
          {visiveis.length === 0 && (
            <section className="demo-vazio" aria-labelledby="demo-vazio-titulo">
              <div className="demo-vazio-ilustracao" aria-hidden="true">
                <span>{semFavoritos ? <IconEstrela /> : <IconBusca />}</span>
                <i />
                <i />
                <i />
              </div>
              <div>
                <p className="demo-vazio-etiqueta">Sua estante de exemplo</p>
                <h3 id="demo-vazio-titulo" className="display">
                  {semFavoritos ? "Um lugar para suas favoritas." : "Nenhuma história por aqui."}
                </h3>
                <p>
                  {semFavoritos
                    ? "Toque na estrela de uma obra para reunir suas favoritas nesta aba."
                    : "Nenhuma obra combina com esta seleção. Tente outro nome ou remova um dos filtros."}
                </p>
                <button type="button" className="btn-primary" onClick={limparFiltros}>
                  Ver todas as obras
                </button>
                <p className="demo-vazio-nota">
                  Ao limpar os filtros, o progresso e os favoritos desta demo são mantidos.
                </p>
              </div>
            </section>
          )}
        </div>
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
    </div>
  );
}
