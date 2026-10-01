import { useEffect, useState } from "react";
import { observarInstalacaoPwa, pedirInstalacaoPwa } from "../../../lib/instalacaoPwa";

// ---------- Estanty como aplicativo, no PC e no celular ----------
// O botão de instalar só existia no onboarding, e quem passou dele (ou
// pulou) não tinha mais porta nenhuma: sobrava achar o ícone na barra de
// endereço sem saber que ele existia. No computador, instalado pelo
// Chrome ou pelo Edge, o Estanty abre em janela própria, ganha ícone no
// Menu Iniciar e na barra de tarefas — é o "launcher" sem `.exe`.
//
// Três estados, os mesmos do passo do onboarding:
// - já instalado (aberto em janela própria): diz isso e não oferece nada;
// - o navegador ofereceu o pedido (`beforeinstallprompt`): um toque instala;
// - não ofereceu (Firefox, Safari, ou o pedido ainda não chegou): o botão
//   mostra o caminho à mão, porque um botão que não faz nada é pior que
//   uma instrução.
export default function InstalarAppCard() {
  const [pwa, setPwa] = useState({ instalado: false, disponivel: false });
  const [mostrarAjuda, setMostrarAjuda] = useState(false);

  useEffect(() => observarInstalacaoPwa(setPwa), []);

  const instalar = async () => {
    const resultado = await pedirInstalacaoPwa();
    if (!resultado.instalado && !resultado.disponivel) setMostrarAjuda(true);
  };

  return (
    <div className="field">
      <span className="rotulo-grupo" id="g-instalar">
        Aplicativo no computador e no celular
      </span>
      <div className="chips" role="group" aria-labelledby="g-instalar">
        {pwa.instalado ? (
          <button type="button" className="chip on" disabled>
            Você já está no aplicativo
          </button>
        ) : (
          <button type="button" className="chip" onClick={instalar}>
            {pwa.disponivel ? "Instalar o Estanty" : "Como instalar"}
          </button>
        )}
      </div>
      <p className="label-hint" style={{ marginTop: 6 }}>
        Abre em janela própria, com ícone na área de trabalho, no menu Iniciar e na barra de
        tarefas. Atualiza sozinho e usa a mesma conta.
      </p>
      {mostrarAjuda && !pwa.instalado && (
        <p className="label-hint" role="status" style={{ marginTop: 6 }}>
          No computador, use o Chrome ou o Edge: clique no ícone de instalar na barra de endereço,
          ou abra o menu ⋮ e escolha “Instalar Estanty”. No Android, menu ⋮ → “Instalar aplicativo”.
          No iPhone, Compartilhar → “Adicionar à Tela de Início”.
        </p>
      )}
    </div>
  );
}
