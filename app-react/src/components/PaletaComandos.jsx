import { lazy, Suspense } from "react";
import Modal from "./Modal";
import { adiar } from "../lib/adiado";

const Conteudo = lazy(() => adiar(() => import("./PaletaComandosConteudo")));

// A janela abre imediatamente, mas busca e comandos só chegam quando pedidos.
// O mesmo Modal permanece durante a espera: Escape, Tab e retorno do foco
// continuam funcionando mesmo ao cancelar antes de o conteúdo carregar.
export default function PaletaComandos({ onClose }) {
  return (
    <Modal onClose={onClose} className="paleta" rotulo="Buscar e comandos">
      <Suspense
        fallback={
          <p className="paleta-vazio" role="status">
            Carregando busca…
          </p>
        }
      >
        <Conteudo onClose={onClose} />
      </Suspense>
    </Modal>
  );
}
