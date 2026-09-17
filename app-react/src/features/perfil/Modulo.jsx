import { useState } from "react";
import { IconChevronBaixo, IconChevronCima } from "../../components/Icons";
import { escrever, ler } from "../../lib/armazenamento";

// ---------- Um módulo do acervo ----------
// Os cinco blocos do acervo (dois de números, diário, favoritos, amigos)
// eram cinco `<section className="perfil-card">` com a mesma anatomia
// repetida em quatro arquivos: a alça rotacionada, o título de impacto,
// às vezes uma ação ao lado, e o corpo. Esta peça é essa anatomia num
// lugar só — e é ela que traz o recolher para cada módulo.
//
// ---------- por que o recolher ficou aqui, e não no CabecalhoSecao ----------
// O `CabecalhoSecao` é a peça do app inteiro, e ele desenha um título de
// BLOCO: linha própria, régua embaixo, controle ao lado. Os cartões do
// Perfil já têm outro cabeçalho, com a alça pendurada para fora da borda
// e a tipografia de impacto — trocar um pelo outro apagaria a identidade
// do Perfil para ganhar uniformidade, que é a troca errada.
//
// O que se reaproveita é o BOTÃO (`.cab-secao-recolher`, com o mesmo
// desenho e o mesmo nome acessível), porque recolher é o mesmo gesto nos
// dois lugares e ele não pode desenhar diferente conforme o vizinho.
//
// ---------- e por que cada módulo lembra sozinho ----------
// Quem fecha o Diário quer que ele continue fechado na volta. O estado
// mora no `localStorage`, com chave por módulo, e NÃO na loja: nada fora
// desta tela precisa saber, e pôr na loja faria todo assinante
// redesenhar a cada toque. É a mesma escolha da `.tagbar` e da paleta.
export default function Modulo({ id, alca, alcaAlt = false, titulo, acao, children }) {
  const chave = `perfil:modulo:${id}`;
  const [recolhido, setRecolhido] = useState(() => ler(chave) === "1");

  const alternar = () => {
    const novo = !recolhido;
    setRecolhido(novo);
    escrever(chave, novo ? "1" : "0");
  };

  return (
    // ---------- `data-modulo` não é enfeite de teste ----------
    // A partir da Etapa 8 a ordem dos blocos é dado, e não a ordem deste
    // arquivo. Sem um jeito de perguntar "quem é este bloco?", conferir
    // a ordem só daria por texto de cabeçalho — que é prosa, muda por
    // motivo de redação e faria um teste de ORDEM quebrar numa troca de
    // palavra.
    <section className="perfil-card perfil-acervo" data-modulo={id}>
      <span className={`perfil-handle ${alcaAlt ? "alt" : ""}`}>{alca}</span>
      <div className="perfil-card-head">
        <h3 className="perfil-section-title display">{titulo}</h3>
        {/* A ação do módulo (o "Ver ranking" dos amigos) fica ANTES do
            recolher: ela é do conteúdo, e o recolher é do bloco. */}
        {acao}
        <button
          type="button"
          className={`cab-secao-recolher ${recolhido ? "recolhido" : ""}`}
          onClick={alternar}
          aria-expanded={!recolhido}
          aria-controls={`${id}-corpo`}
        >
          {recolhido ? (
            <IconChevronBaixo aria-hidden="true" />
          ) : (
            <IconChevronCima aria-hidden="true" />
          )}
          {/* O nome acessível diz QUAL bloco: numa coluna de cinco
              módulos, cinco botões chamados "Recolher" não dizem nada. */}
          <span className="sr-only">{recolhido ? `Mostrar ${alca}` : `Recolher ${alca}`}</span>
        </button>
      </div>

      {/* `hidden`, e não `display: none` no CSS: o atributo tira o corpo
          da árvore de acessibilidade junto, que é o que "recolhido" quer
          dizer para quem lê a tela. */}
      <div id={`${id}-corpo`} hidden={recolhido}>
        {children}
      </div>
    </section>
  );
}
