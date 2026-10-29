import { useState } from "react";
import { useStore } from "../../store/useStore";
import { noAr, nuncaConferido } from "../../lib/publicacao";
import { fmtChap, tipoDe, statusLabel } from "../../lib/helpers";

// Quantas cabem antes de a lista virar rolagem no meio do perfil. Não é
// um teto: é o ponto em que ela passa a ser dobrável — ver o botão no fim
// do arquivo.
const LIMITE = 8;

// ---------- Em exibição agora ----------
// As obras da estante que ainda estão saindo — o oposto do "já acabou, é
// só correr atrás". Sai tudo do que já está no banco (pub_status), sem
// nenhuma chamada de rede: quem preenche esse campo é a busca do
// formulário e o botão Novidades da estante.
//
// As classes são próprias (noar-*) de propósito: .perfil-list-item já
// existe no AtividadeCard com outro desenho (bloco com borda à
// esquerda), e reaproveitar o nome para um botão em linha estragaria
// aquele card.
export default function NoArCard() {
  const obras = useStore((s) => s.obras);
  const abrirForm = useStore((s) => s.abrirForm);
  const [tudo, setTudo] = useState(false);

  const lista = noAr(obras);
  // A coluna tem default 'lancamento' e ficou sem ninguém escrever nela
  // desde a migração para React. Se NENHUMA obra tem outro valor, "tudo
  // no ar" não é um dado — é o default aparecendo. Dizer isso é melhor
  // do que exibir a estante inteira como se fosse resposta.
  const semDado = nuncaConferido(obras);
  const mostrar = tudo ? lista : lista.slice(0, LIMITE);
  const resto = lista.length - mostrar.length;

  return (
    <section className="perfil-card perfil-identidade perfil-noar">
      <span className="perfil-handle">No ar</span>
      <h3 className="perfil-section-title display">Em exibição agora</h3>

      {lista.length === 0 ? (
        <p className="perfil-empty">
          Nenhuma obra sua está em lançamento — o que você acompanha já foi finalizado ou está em
          hiato.
        </p>
      ) : (
        <>
          {semDado && (
            <p className="noar-aviso">
              O app ainda não conferiu quais das suas obras continuam saindo, então esta lista é um
              chute. Toque em <strong>Novidades</strong> na estante para descobrir de uma vez — ou
              ajuste “Situação da obra” ao editar cada uma.
            </p>
          )}

          <ul className="noar-lista">
            {mostrar.map((o) => {
              const t = tipoDe(o);
              const atrasada =
                o.last_chapter != null && Number(o.chapter || 0) < Number(o.last_chapter);
              return (
                <li key={o.id}>
                  <button
                    className="noar-item"
                    onClick={() => abrirForm(o)}
                    title={`Editar ${o.name}`}
                  >
                    {o.cover_url ? (
                      <img className="noar-capa" src={o.cover_url} alt="" loading="lazy" />
                    ) : (
                      <span className="noar-capa noar-capa-ph" aria-hidden="true">
                        {t.emoji}
                      </span>
                    )}
                    <span className="noar-txt">
                      <span className="noar-nome">{o.name}</span>
                      <span className="noar-sub mono">
                        {statusLabel(o, o.status)} · {t.unidade} {fmtChap(o.chapter)}
                        {o.last_chapter != null && ` / ${fmtChap(o.last_chapter)}`}
                      </span>
                    </span>
                    {atrasada && <span className="badge behind">atrás</span>}
                  </button>
                </li>
              );
            })}
          </ul>

          {/* ---------- "e mais 12 obras." era texto morto ----------
              A lista corta em 8 e o resto era anunciado numa frase que
              não levava a lugar nenhum: dava para saber que existiam mais
              doze e não dava para vê-las. E cada linha daqui abre o
              editor da obra, então esconder metade é esconder o atalho.

              `.btn-more` é o mesmo botão do "Mais detalhes" do
              formulário: o app já tinha um jeito de dobrar conteúdo, e
              inventar um segundo seria mais uma família de botão.

              A condição carrega o `|| tudo` porque, aberta a lista,
              `resto` é zero — sem isso o botão sumiria e não haveria como
              voltar a fechar. */}
          {(resto > 0 || tudo) && (
            <button
              type="button"
              className="btn-more noar-mais"
              onClick={() => setTudo(!tudo)}
              aria-expanded={tudo}
            >
              {tudo ? "Ver menos" : `Ver mais ${resto} ${resto === 1 ? "obra" : "obras"}`}
            </button>
          )}
        </>
      )}
    </section>
  );
}
