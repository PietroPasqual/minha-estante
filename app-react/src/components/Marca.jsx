// Assinatura horizontal compartilhada pelo app e pelas páginas públicas.
// A pilha à esquerda repete o ícone; somente o nome é anunciado.
export default function Marca() {
  return (
    <h1 className="display">
      <span className="lombada">
        <span className="marca-pilha" aria-hidden="true">
          <span className="marca-livro" />
          <span className="marca-livro marca-livro-meio" />
          <span className="marca-livro" />
        </span>
        Estanty
        <i className="tarja" aria-hidden="true" />
      </span>
    </h1>
  );
}
