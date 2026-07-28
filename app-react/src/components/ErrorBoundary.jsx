import { Component } from "react";

// ---------- Proteção contra tela preta ----------
// Sem isto, um erro em qualquer componente apaga o app inteiro e o
// usuário vê só uma tela vazia, sem saída. Aqui o erro fica contido:
// mostra o que aconteceu e oferece um caminho de volta.
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { erro: null };
  }

  static getDerivedStateFromError(erro) {
    return { erro };
  }

  componentDidCatch(erro, info) {
    console.error("Erro na interface:", erro, info);
  }

  render() {
    if (!this.state.erro) return this.props.children;

    // erro dentro de um modal: fecha o modal e mantém o app de pé
    if (this.props.aoFechar) {
      return (
        <div className="overlay">
          <div className="modal" role="alertdialog" aria-label="Algo deu errado">
            <h2 className="display">Algo deu errado</h2>
            <p className="sub">
              Esta parte do app teve um problema. O resto continua funcionando.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn-primary"
                onClick={() => { this.setState({ erro: null }); this.props.aoFechar(); }}
              >
                Voltar
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="empty" style={{ margin: 24 }}>
        <div className="kao">(×_×)</div>
        <div className="big display">Algo deu errado</div>
        <p>O app encontrou um problema inesperado. Recarregar costuma resolver.</p>
        <div className="modal-actions" style={{ justifyContent: "center" }}>
          <button type="button" className="btn-primary" onClick={() => location.reload()}>
            Recarregar
          </button>
        </div>
      </div>
    );
  }
}
