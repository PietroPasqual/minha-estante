import { useId } from "react";
import { IconChevronDir } from "../../../components/Icons";

// ---------- Uma linha do índice de Configurações ----------
// A anatomia da tela de Configurações do X, e só a anatomia: ícone à
// esquerda, título em negrito, uma descrição curta dizendo o que tem
// dentro, e a ponta de seta que promete outra tela. O visual é o do
// Estanty (ver `perfil.css`), não o do X.
//
// É um `<button>` de largura total, e não um `<a>` ou uma `<div>` com
// clique: abrir um painel é uma AÇÃO na loja (`setPainelConfig`), e o
// endereço muda como consequência dela — ver `useRota.js`. Um link com
// `href` faria o navegador navegar por conta própria, fora do laço
// loja → URL que o Voltar do Android depende.
//
// ---------- o nome acessível é o título, e só ele ----------
// A descrição entra por `aria-describedby`, e não dentro do nome: um
// leitor de tela anuncia "Privacidade, botão" e SÓ DEPOIS "quem vê seu
// perfil…". Com tudo no nome, quem navega por lista de botões ouviria
// seis frases inteiras para escolher uma.
//
// Só o `aria-describedby` não bastaria: o nome de um botão sem rótulo
// próprio é o TEXTO INTEIRO dele, descrição inclusa. O `aria-labelledby`
// apontando para o título é o que corta o nome no lugar certo — e é o
// que deixa um teste (e um leitor de tela) pedir o botão "Segurança"
// pelo nome, sem o resto.
//
// ---------- `valor`: a linha de informação ----------
// O X tem um segundo tipo de linha, que mostra o VALOR atual embaixo do
// rótulo ("E-mail" / o e-mail). É a mesma anatomia com outro texto na
// segunda linha, então é uma prop e não outro componente. Hoje nenhum
// painel a usa — os valores da conta são campos editáveis, não linhas
// de leitura —, e ela fica aqui para o dia em que um painel precisar
// mostrar algo que não se edita nele.
//
// ---------- `estado`: o resumo vivo, embaixo da descrição ----------
// "Perfil: Amigos · Estante: Só eu" diz o que está ligado sem abrir o
// painel. Ele SOMA à descrição em vez de trocá-la (o `valor` troca): a
// descrição diz o que mora lá dentro, o estado diz como está. Vai DENTRO
// do mesmo span descrito, numa linha própria, para o `aria-describedby`
// continuar apontando para um elemento só. `alerta` pinta o resumo como
// pendência ("12 capas faltando").
export default function LinhaConfig({
  icone: Icone,
  titulo,
  descricao,
  valor,
  estado,
  alerta = false,
  painel,
  ativa = false,
  onClick,
}) {
  const idTitulo = useId();
  const idSegundaLinha = useId();
  const segundaLinha = valor != null ? valor : descricao;

  return (
    <button
      type="button"
      className={`linha-config ${ativa ? "ativa" : ""}`}
      onClick={onClick}
      // No computador o índice fica ao lado do painel aberto, e a linha
      // dele é marcada como o `.rail-item.ativo`: tinta invertida e a
      // faixa vermelha. `aria-current` é o que diz isso a quem ouve.
      aria-current={ativa ? "true" : undefined}
      aria-labelledby={idTitulo}
      aria-describedby={segundaLinha ? idSegundaLinha : undefined}
      // Quem volta do painel precisa reencontrar a linha de onde saiu
      // (ver `IndiceConfig.jsx`); o atributo é o endereço dela.
      data-painel={painel}
    >
      {Icone && (
        <span className="linha-config-icone" aria-hidden="true">
          <Icone />
        </span>
      )}
      <span className="linha-config-texto">
        <span className="linha-config-titulo" id={idTitulo}>
          {titulo}
        </span>
        {segundaLinha && (
          <span
            className={valor != null ? "linha-config-valor" : "linha-config-desc"}
            id={idSegundaLinha}
          >
            {segundaLinha}
            {estado && (
              <span className={`linha-config-estado ${alerta ? "alerta" : ""}`}>{estado}</span>
            )}
          </span>
        )}
      </span>
      <IconChevronDir className="linha-config-seta" aria-hidden="true" />
    </button>
  );
}
