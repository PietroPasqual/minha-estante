import { useEffect, useState } from "react";
import { useCampos } from "../../store/useCampos";
import * as depoimentoService from "../../services/depoimentoService";
import { STATUS, repartir } from "../../lib/depoimentos";
import { tempoRel } from "../../lib/helpers";
import Avatar from "../../components/Avatar";
import NomeComSelo from "../../components/NomeComSelo";
import Modulo from "./Modulo";
import { estaOculto } from "./modulos";

// ---------- Depoimentos de amigos (Etapa 10) ----------
// O que outras pessoas escreveram sobre quem é dono deste perfil, e que
// o dono aprovou. É o único bloco do perfil em que o texto NÃO é do
// dono — e é por isso que ele tem três caras:
//
//   quem visita   vê os aprovados, com "Denunciar" ao lado de cada um,
//                 e o botão de escrever o seu (se for amigo)
//   o autor       vê o próprio em qualquer estado, com o estado escrito
//                 e os botões de reescrever e apagar
//   o dono        vê tudo: uma aba "Pendentes" com Aprovar/Recusar, e os
//                 aprovados com "Esconder"
//
// ---------- quem decide o que aparece é o banco ----------
// A lista já vem filtrada pela RLS (supabase/depoimentos.sql): quem não
// pode ver o perfil não recebe linha nenhuma, quem pode recebe só os
// aprovados, e o autor e o dono recebem os seus. O `repartir` só separa
// em montes o que chegou; ele não esconde nada, porque não há o que
// esconder.
//
// ---------- e a resposta é carimbada com o dono ----------
// O mesmo carimbo do `ListaDestaqueCard`: trocar de perfil não pode
// deixar os depoimentos de Ana no perfil de Bruno até a resposta nova
// chegar.
export default function DepoimentosCard({ dono, nome, ordem, meu = false, podeEscrever = false }) {
  const {
    user,
    nomes,
    garantirPerfisDe,
    abrirDenuncia,
    abrirDepoimento,
    depoimentosVersao,
    mostrarToast,
  } = useCampos(
    "user",
    "nomes",
    "garantirPerfisDe",
    "abrirDenuncia",
    "abrirDepoimento",
    "depoimentosVersao",
    "mostrarToast"
  );
  const [resposta, setResposta] = useState(null);
  const [aba, setAba] = useState("aprovados");
  const [ocupado, setOcupado] = useState(null); // id do depoimento sendo moderado
  const oculto = estaOculto(ordem, "depoimentos");

  useEffect(() => {
    if (!dono || oculto) return;
    let vivo = true;
    depoimentoService
      .doPerfil(dono)
      .then((lista) => vivo && setResposta({ de: dono, itens: lista }))
      // Falha de rede é o mesmo que lista vazia para esta tela: um bloco
      // a menos, e o perfil inteiro de pé.
      .catch(() => vivo && setResposta({ de: dono, itens: [] }));
    return () => {
      vivo = false;
    };
    // `depoimentosVersao` é o aviso do modal de que gravou algo: ver o
    // comentário do contador no uiSlice.
  }, [dono, oculto, depoimentosVersao]);

  const itens = resposta && resposta.de === dono ? resposta.itens : null;

  // Os nomes de quem escreveu. Quem não é amigo do VISITANTE não está no
  // `nomes` da carga do social; o `garantirPerfisDe` busca em lote, e
  // quem a RLS de `perfis` não deixar ver fica como "Leitor".
  useEffect(() => {
    if (!itens || !itens.length) return;
    garantirPerfisDe(itens.map((d) => d.autor_id));
  }, [itens, garantirPerfisDe]);

  if (oculto || !dono) return null;
  if (!itens) return null;

  const { meus, aprovados, pendentes, recusados, ocultos } = repartir(itens, user && user.id);
  const meuDepoimento = meus[0] || null;

  // ---------- quando o bloco NÃO existe ----------
  // Para quem visita, sem depoimento aprovado e sem poder escrever, não
  // há nada a dizer — e "ninguém escreveu nada sobre esta pessoa" é uma
  // frase que ninguém quer no próprio perfil. Para o dono o bloco fica,
  // vazio, porque é ali que ele descobre que o recurso existe.
  const nadaParaVer = aprovados.length === 0 && !meuDepoimento && pendentes.length === 0;
  if (!meu && nadaParaVer && !podeEscrever) return null;

  const moderar = async (id, status, frase) => {
    setOcupado(id);
    try {
      const nova = await depoimentoService.moderar(id, status);
      setResposta((r) =>
        r && r.de === dono ? { ...r, itens: r.itens.map((d) => (d.id === id ? nova : d)) } : r
      );
      mostrarToast(frase);
    } catch (e) {
      mostrarToast(e.message);
    } finally {
      setOcupado(null);
    }
  };

  const apagar = async (id) => {
    setOcupado(id);
    try {
      await depoimentoService.apagar(id);
      setResposta((r) =>
        r && r.de === dono ? { ...r, itens: r.itens.filter((d) => d.id !== id) } : r
      );
      mostrarToast("Depoimento apagado.");
    } catch (e) {
      mostrarToast(e.message);
    } finally {
      setOcupado(null);
    }
  };

  const denunciar = (d) =>
    abrirDenuncia({ tipo: "depoimento", alvoId: d.id, titulo: d.texto.slice(0, 80) });

  const autorDe = (d) => nomes[d.autor_id] || {};

  // ---------- uma linha, para as três caras ----------
  // O autor com moldura e selo (a mesma peça do feed e da lista de
  // amigos), o texto com as quebras de linha que a pessoa escreveu, e as
  // ações que cabem a quem está olhando.
  const linha = (d, acoes) => {
    const info = autorDe(d);
    const nomeAutor = d.autor_id === (user && user.id) ? "Você" : info.nome || "Leitor";
    return (
      <li className="depoimento" key={d.id} data-status={d.status}>
        <div className="depoimento-cabeca">
          <Avatar
            classe="perfil-avatar-circle perfil-avatar-sm"
            url={info.avatarUrl}
            nome={nomeAutor}
            moldura={info.moldura}
            corMoldura={info.molduraCor}
            cor={info.cor}
          />
          <div className="depoimento-quem">
            <span className="depoimento-nome">
              <NomeComSelo nome={nomeAutor} titulo={info.titulo || null} cor={info.cor} />
            </span>
            <span className="depoimento-quando mono">
              {tempoRel(d.updated_at || d.created_at)}
              {/* O estado só é escrito quando NÃO é o normal: um
                  "Aprovado" em cada linha da lista de aprovados não diz
                  nada. Pendente, recusado e escondido são a exceção, e
                  a exceção precisa de nome. */}
              {d.status !== "aprovado" && (
                <span className="depoimento-estado"> · {STATUS[d.status]}</span>
              )}
            </span>
          </div>
        </div>
        <p className="depoimento-texto">{d.texto}</p>
        {acoes && <div className="depoimento-acoes">{acoes}</div>}
      </li>
    );
  };

  const botao = (rotulo, aoTocar, d, classe = "perfil-pill") => (
    <button
      type="button"
      className={classe}
      onClick={aoTocar}
      disabled={ocupado === d.id}
      aria-label={`${rotulo} o depoimento de ${autorDe(d).nome || "Leitor"}`}
    >
      {rotulo}
    </button>
  );

  const acoesDoDono = (d) => (
    <>
      {d.status !== "aprovado" &&
        botao("Aprovar", () => moderar(d.id, "aprovado", "Depoimento aprovado."), d)}
      {d.status === "pendente" &&
        botao("Recusar", () => moderar(d.id, "recusado", "Depoimento recusado."), d)}
      {d.status === "aprovado" &&
        botao("Esconder", () => moderar(d.id, "oculto", "Depoimento escondido."), d)}
      {botao("Denunciar", () => denunciar(d), d, "perfil-pill perigo")}
    </>
  );

  const acoesDoAutor = (d) => (
    <>
      <button
        type="button"
        className="perfil-pill"
        onClick={() => abrirDepoimento({ donoId: dono, nome, existente: d })}
      >
        Reescrever
      </button>
      <button
        type="button"
        className="perfil-pill perigo"
        onClick={() => apagar(d.id)}
        disabled={ocupado === d.id}
      >
        Apagar
      </button>
    </>
  );

  const acoesDoVisitante = (d) => (
    <button
      type="button"
      className="perfil-pill perigo"
      onClick={() => denunciar(d)}
      aria-label={`Denunciar o depoimento de ${autorDe(d).nome || "Leitor"}`}
    >
      Denunciar
    </button>
  );

  // ---------- as abas do dono ----------
  // "Pendentes" leva o número porque é a única coisa aqui que pede ação
  // dele. Recusados e escondidos ficam numa terceira aba, para o dono
  // poder voltar atrás (aprovar um recusado) sem eles poluírem a
  // vitrine.
  const guardados = [...recusados, ...ocultos];
  const abas = meu
    ? [
        ["aprovados", `Aprovados${aprovados.length ? ` (${aprovados.length})` : ""}`],
        ["pendentes", `Pendentes${pendentes.length ? ` (${pendentes.length})` : ""}`],
        ...(guardados.length ? [["guardados", `Guardados (${guardados.length})`]] : []),
      ]
    : [];

  const lista = meu
    ? aba === "pendentes"
      ? pendentes
      : aba === "guardados"
        ? guardados
        : aprovados
    : aprovados;

  const vazio = meu
    ? aba === "pendentes"
      ? "Nenhum depoimento esperando você."
      : aba === "guardados"
        ? "Nada recusado nem escondido."
        : "Ninguém escreveu ainda. Seus amigos podem escrever um depoimento a partir do seu perfil."
    : "Ninguém escreveu ainda.";

  return (
    <Modulo
      id="depoimentos"
      alca="Amigos"
      alcaAlt
      titulo="Depoimentos"
      acao={
        podeEscrever && !meuDepoimento ? (
          <button
            type="button"
            className="perfil-pill social"
            onClick={() => abrirDepoimento({ donoId: dono, nome, existente: null })}
          >
            Escrever um depoimento
          </button>
        ) : null
      }
    >
      {abas.length > 0 && (
        <div className="depoimentos-abas" role="tablist" aria-label="Depoimentos">
          {abas.map(([id, rotulo]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={aba === id}
              className={`depoimentos-aba ${aba === id ? "ativa" : ""}`}
              onClick={() => setAba(id)}
            >
              {rotulo}
            </button>
          ))}
        </div>
      )}

      {/* O SEU depoimento vem primeiro e separado, em qualquer estado:
          é o único da lista que você pode mudar, e "esperando
          aprovação" é a resposta à pergunta que quem acabou de enviar
          está fazendo. */}
      {meuDepoimento && (
        <ul className="depoimentos-lista depoimentos-meu">
          {linha(meuDepoimento, acoesDoAutor(meuDepoimento))}
        </ul>
      )}

      {lista.length === 0 ? (
        <p className="perfil-empty">{vazio}</p>
      ) : (
        <ul className="depoimentos-lista">
          {lista.map((d) => linha(d, meu ? acoesDoDono(d) : acoesDoVisitante(d)))}
        </ul>
      )}
    </Modulo>
  );
}
