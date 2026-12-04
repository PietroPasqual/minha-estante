import { useEffect, useState } from "react";
import Capa from "../../components/Capa";
import Modulo from "./Modulo";
import * as colecaoService from "../../services/colecaoService";
import { estaOculto } from "./modulos";

// Seis capas: o que o enunciado pediu, e o que cabe em duas linhas de
// três num telefone sem a grade virar rolagem.
const CAPAS = 6;

// ---------- A lista em destaque ----------
// Uma pasta publicada por link, em vitrine no perfil. O que se mostra é
// o nome, até seis capas e o caminho para a lista inteira.
//
// ---------- por que a leitura é pela porta PÚBLICA ----------
// `colecao_publica(share)` só responde para `visibilidade = 'link'`. É a
// mesma função que serve o link que a pessoa mandou para alguém, e usá-la
// aqui é o que garante que a vitrine nunca mostra mais do que o link
// mostra. Nenhum SQL novo: o portão já existia.
//
// ---------- despublicar tem de ser visível para o dono ----------
// O gatilho `perfis_escolhas_sao_suas` garante "era sua e era pública
// QUANDO você escolheu", e não pode garantir mais que isso — despublicar
// acontece depois, noutra tela. Então a conferência mora AQUI, na
// leitura: para quem visita o bloco some, e para o dono ele vira aviso.
// Sumir em silêncio para o dono seria ele continuar achando que a
// vitrine está no ar.
//
// A resposta vazia tem duas causas — despublicada ou sem obra nenhuma —
// e o aviso não tenta adivinhar qual: as duas se resolvem no mesmo
// lugar, e é para lá que ele aponta.
export default function ListaDestaqueCard({ share, ordem, meu = false, acao = null }) {
  // A resposta carrega DE QUAL lista ela é — o mesmo carimbo do
  // `MaratonaCard`: sem ele, trocar de perfil deixaria as capas de Ana
  // aparecerem no perfil de Bruno até a resposta nova chegar.
  const [resposta, setResposta] = useState(null);
  const oculto = estaOculto(ordem, "lista-destaque");

  useEffect(() => {
    if (!share || oculto) return;
    let vivo = true;
    colecaoService
      .listaPublica(share)
      // Falha de rede é o mesmo que lista vazia para esta tela: não dá
      // para desenhar capa nenhuma. Derrubar o perfil por causa de uma
      // vitrine seria trocar o principal pelo acessório.
      .then((linhas) => vivo && setResposta({ de: share, itens: linhas || [] }))
      .catch(() => vivo && setResposta({ de: share, itens: [] }));
    return () => {
      vivo = false;
    };
  }, [share, oculto]);

  if (oculto || !share) return null;
  // Enquanto não chegou não há bloco: um esqueleto aqui piscaria no meio
  // de uma coluna que já tem cinco cartões.
  if (!resposta || resposta.de !== share) return null;
  const itens = resposta.itens;

  if (itens.length === 0) {
    if (!meu) return null;
    return (
      <Modulo acao={acao} id="lista-destaque" alca="Lista" titulo="Lista em destaque">
        <p className="perfil-empty">
          A lista que você pôs em destaque não está mais publicada por link (ou ficou sem obras), e
          por isso ninguém a vê aqui. Escolha outra em Configurações › Aparência.
        </p>
      </Modulo>
    );
  }

  const nome = itens[0].colecao;
  const mostrar = itens.slice(0, CAPAS);
  const resto = itens.length - mostrar.length;
  const link = `${location.origin}${location.pathname}?lista=${share}`;

  return (
    <Modulo acao={acao} id="lista-destaque" alca="Lista" titulo={nome}>
      <div className="lista-destaque-grade">
        {mostrar.map((o) => (
          <div className="lista-destaque-item" key={o.id}>
            <Capa url={o.cover_url} nome={o.name} tipo={o.tipo} />
            <span className="lista-destaque-nome">{o.name}</span>
          </div>
        ))}
      </div>

      {/* Um `<a>` de verdade, e não um botão que chama a loja: a lista
          pública TEM endereço próprio (`?lista=`), e é dele que a pessoa
          precisa para mandar a alguém. Um botão roubaria o "copiar
          endereço do link" do menu do navegador. */}
      <a className="btn-more lista-destaque-link" href={link}>
        {itens.length === 1
          ? "Ver a lista (1 obra)"
          : `Ver a lista inteira (${itens.length} obras)`}
        {resto > 0 && <span className="sr-only">, {resto} além das mostradas</span>}
      </a>
    </Modulo>
  );
}
