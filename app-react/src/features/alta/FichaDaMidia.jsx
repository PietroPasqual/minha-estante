import { AnimatePresence } from "motion/react";
import ErrorBoundary from "../../components/ErrorBoundary";
import FichaMidia from "./FichaMidia";

// A ficha da mídia, com a saída animada e o ErrorBoundary. Mora num
// arquivo próprio porque duas telas a montam: a descoberta (Em alta) e o
// feed (o chip da obra no post). Só uma seção fica na tela por vez, então
// nunca há duas fichas montadas.
//
// Não está no `App.jsx` como as outras camadas: quem nunca abre a
// descoberta nem lê o feed não baixa a ficha. Isso não a deixa de fora do
// resto: o estado é da loja (`fichaAberta`), então o Voltar do Android a
// fecha como fecha qualquer modal — ver a tabela do `useRota.js`.
//
// `AnimatePresence` para a saída animada acontecer com o componente ainda
// montado, e `ErrorBoundary` pela mesma razão dos modais do `App.jsx`: um
// erro dentro da ficha fecha a ficha, e não a aba inteira.
export default function FichaDaMidia({ aberta, aoFechar }) {
  return (
    <AnimatePresence>
      {aberta && (
        <ErrorBoundary aoFechar={aoFechar}>
          {/* A `key` garante que trocar de obra remonte a ficha: sem ela,
              o "Ler mais" aberto numa obra continuaria aberto na
              seguinte, mostrando a sinopse inteira de outra. */}
          <FichaMidia key={aberta.midia_id || aberta.titulo} />
        </ErrorBoundary>
      )}
    </AnimatePresence>
  );
}
