import { useEffect, useRef, useState } from "react";
import Marca from "../../components/Marca";
import { EXEMPLOS } from "../../lib/apresentacao";
import { TIPOS } from "../../lib/helpers";
import { prepararImportacao } from "../../lib/importar";
import DemonstracaoImportacao from "./DemonstracaoImportacao";
import RodapePublico from "./RodapePublico";
import "./publico.css";

// Apenas estado desta tela: experimentar não cria sessão, não escreve
// na loja da estante e não salva exemplos na conta que será criada.
const exemplos = () => [
  ...EXEMPLOS.map(({ id, name, tipo, chapter, last_chapter, status, favorite }) => ({
    id,
    name,
    tipo,
    chapter,
    last_chapter,
    status,
    favorite: Boolean(favorite),
  })),
  {
    id: "demo-livro",
    name: "O jardim das histórias",
    tipo: "livro",
    chapter: 0,
    last_chapter: 240,
    status: "comecar",
    favorite: false,
  },
];

export default function Demonstracao({ aoVoltar, aoCriarConta, aoAjuda }) {
  const [obras, setObras] = useState(exemplos);
  const [tipo, setTipo] = useState("todos");
  const [favoritos, setFavoritos] = useState(false);
  const [nome, setNome] = useState("");
  const [tipoNovo, setTipoNovo] = useState("manga");
  const [total, setTotal] = useState("12");
  const [erro, setErro] = useState("");
  const [anuncio, setAnuncio] = useState("");
  const [reinicios, setReinicios] = useState(0);
  const proximoId = useRef(0);
  const titulo = useRef(null);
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
    setFavoritos(false);
    setAnuncio(`${nome.trim()} adicionada à demonstração.`);
    setNome("");
    setErro("");
  };
  const visiveis = obras.filter(
    (obra) => (tipo === "todos" || obra.tipo === tipo) && (!favoritos || obra.favorite)
  );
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
    setFavoritos(false);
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
      <main className="demo-wrap">
        <button type="button" className="auth-voltar" onClick={aoVoltar}>
          ← Voltar
        </button>
        <div className="demo-intro">
          <p className="demo-etiqueta">Demonstração · sem cadastro</p>
          <h2 className="display" ref={titulo} tabIndex={-1}>
            Sua próxima história começa aqui.
          </h2>
          <p>Experimente marcar o progresso, mudar o status e guardar seus favoritos.</p>
          <p className="demo-aviso">
            Esta é uma estante de exemplo. Os títulos e números servem para experimentar; suas
            alterações duram até sair desta tela.
          </p>
        </div>
        <div className="demo-barra">
          <div className="field">
            <label htmlFor="demo-filtro">Tipo de mídia</label>
            <select id="demo-filtro" value={tipo} onChange={(e) => setTipo(e.target.value)}>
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
            className="btn-ghost"
            aria-pressed={favoritos}
            onClick={() => setFavoritos(!favoritos)}
          >
            Só favoritos
          </button>
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              setObras(exemplos());
              setTipo("todos");
              setFavoritos(false);
              setReinicios((atual) => atual + 1);
              setAnuncio("Exemplos reiniciados.");
            }}
          >
            Reiniciar exemplos
          </button>
        </div>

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
        <p className="sr-only" role="status" aria-live="polite">
          {anuncio}
        </p>
        <p className="demo-contagem">
          {visiveis.length} {visiveis.length === 1 ? "obra" : "obras"}
        </p>
        <div className="demo-grade">
          {visiveis.map((obra) => {
            const midia = TIPOS[obra.tipo];
            return (
              <article className="demo-card" key={obra.id} aria-labelledby={`${obra.id}-titulo`}>
                <div className="demo-card-topo">
                  <div>
                    <p className="demo-midia">{midia.label}</p>
                    <h3 id={`${obra.id}-titulo`}>{obra.name}</h3>
                  </div>
                  <button
                    type="button"
                    className="demo-favorito"
                    aria-label={`Favoritar ${obra.name}`}
                    aria-pressed={obra.favorite}
                    onClick={() => {
                      editar(obra.id, { favorite: !obra.favorite });
                      setAnuncio(
                        `${obra.name} ${obra.favorite ? "removida dos" : "adicionada aos"} favoritos.`
                      );
                    }}
                  >
                    <span aria-hidden="true">{obra.favorite ? "★" : "☆"}</span>
                  </button>
                </div>
                <div className="field">
                  <label htmlFor={`${obra.id}-status`}>Status de {obra.name}</label>
                  <select
                    id={`${obra.id}-status`}
                    value={obra.status}
                    onChange={(e) =>
                      editar(obra.id, {
                        status: e.target.value,
                        ...(e.target.value === "finalizado" ? { chapter: obra.last_chapter } : {}),
                      })
                    }
                  >
                    <option value="comecar">Na fila</option>
                    <option value="lendo">{midia.verbo}</option>
                    <option value="em_pausa">Em pausa</option>
                    <option value="finalizado">Finalizado</option>
                  </select>
                </div>
                <div className="demo-progresso">
                  <span>{midia.unidadeLonga} atual</span>
                  <div className="demo-passo">
                    <button
                      type="button"
                      className="btn-ghost"
                      aria-label={`Diminuir progresso de ${obra.name}`}
                      disabled={obra.chapter === 0}
                      onClick={() => avancar(obra, -1)}
                    >
                      −
                    </button>
                    <output aria-label={`Progresso de ${obra.name}`}>
                      <strong>{obra.chapter}</strong>
                      <span> de {obra.last_chapter}</span>
                    </output>
                    <button
                      type="button"
                      className="btn-ghost"
                      aria-label={`Aumentar progresso de ${obra.name}`}
                      disabled={obra.chapter === obra.last_chapter}
                      onClick={() => avancar(obra, 1)}
                    >
                      +
                    </button>
                  </div>
                  <progress
                    value={obra.chapter}
                    max={obra.last_chapter}
                    aria-label={`Progresso de ${obra.name}`}
                  />
                </div>
              </article>
            );
          })}
        </div>
        {visiveis.length === 0 && (
          <p className="demo-vazio">
            Nenhuma obra neste filtro. Escolha outro tipo ou desative “Só favoritos”.
          </p>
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
    </div>
  );
}
