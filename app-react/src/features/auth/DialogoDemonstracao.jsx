import { useState } from "react";
import Modal from "../../components/Modal";
import { TIPOS } from "../../lib/helpers";

export default function DialogoDemonstracao({ dialogo, aoFechar, aoSalvar, aoCriarConta }) {
  const { tipo, obra } = dialogo;
  const [nome, setNome] = useState(obra.name);
  const [total, setTotal] = useState(String(obra.last_chapter ?? ""));
  const [erro, setErro] = useState("");
  const titulos = {
    editar: "Editar obra de exemplo",
    historico: "Histórico do exemplo",
    recomendar: "Recomendar uma obra",
    foco: "Modo Foco",
  };
  const salvar = (e) => {
    e.preventDefault();
    const quantidade = Number(total);
    if (
      !nome.trim() ||
      !Number.isSafeInteger(quantidade) ||
      quantidade < Math.max(1, obra.chapter) ||
      quantidade > 100000
    ) {
      setErro("Informe um nome e um total inteiro que seja igual ou maior que o progresso atual.");
      return;
    }
    aoSalvar({ name: nome.trim(), last_chapter: quantidade });
  };
  return (
    <Modal rotulo={titulos[tipo]} onClose={aoFechar} className="medio demo-dialogo">
      <div className="demo-dialogo-cabecalho">
        <h2 className="display">{titulos[tipo]}</h2>
        <button type="button" className="icon-btn" aria-label="Fechar" onClick={aoFechar}>
          ✕
        </button>
      </div>
      <div className="demo-dialogo-conteudo">
        {tipo === "editar" ? (
          <form onSubmit={salvar}>
            <div className="field">
              <label htmlFor="demo-editar-nome">Nome da obra</label>
              <input
                id="demo-editar-nome"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                required
                maxLength={120}
              />
            </div>
            <div className="field">
              <label htmlFor="demo-editar-total">{TIPOS[obra.tipo].rotuloTotal}</label>
              <input
                id="demo-editar-total"
                type="number"
                min={Math.max(1, obra.chapter)}
                max={100000}
                value={total}
                onChange={(e) => setTotal(e.target.value)}
                required
              />
            </div>
            <p className="demo-aviso">
              Você está editando apenas este exemplo. O progresso é mantido.
            </p>
            {erro && (
              <p className="demo-erro" role="alert">
                {erro}
              </p>
            )}
            <button className="btn-primary" type="submit">
              Salvar exemplo
            </button>
          </form>
        ) : tipo === "historico" ? (
          <>
            <h3 className="display">{obra.name}</h3>
            <p>
              Progresso: {obra.chapter} de {obra.last_chapter}.
            </p>
            <p>
              {obra.releituras?.length
                ? `${obra.releituras.length} recomeço(s) nesta demonstração.`
                : "Nenhum recomeço nesta demonstração."}
            </p>
            <p className="demo-aviso">
              Na sua estante, o histórico reúne as datas das suas leituras.
            </p>
          </>
        ) : (
          <>
            <h3 className="display">{obra.name}</h3>
            <p>
              {tipo === "foco"
                ? "Na sua estante, o Modo Foco ajuda a acompanhar uma sessão de leitura."
                : "Na sua estante, você pode recomendar esta obra aos seus amigos."}
            </p>
            <p className="demo-aviso">
              Esta ação precisa de uma conta. Os exemplos continuam aqui para você experimentar.
            </p>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                aoFechar();
                aoCriarConta();
              }}
            >
              Criar minha estante
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}
