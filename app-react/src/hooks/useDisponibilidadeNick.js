import { useEffect, useState } from "react";
import { nickDisponivel } from "../services/perfilService";
import { nickReservado } from "../lib/perfilPorEndereco";

// ---------- O @nick está livre? Conferido enquanto se digita ----------
// Morava dentro do AuthScreen; Configurações › Sua conta ficava muda e
// só respondia depois do "Salvar". As duas telas escolhem o MESMO @nick,
// e duas cópias desta conferência divergiriam na primeira correção.
//
// Devolve um de: null (nada a dizer), "curto", "reservado", "olhando",
// "livre", "ocupado". "reservado" é um @nick que é endereço do site
// (ver lib/perfilPorEndereco.js): nem vale perguntar ao banco.
//
// `ativo` desliga tudo (no login não há campo de @nick). `atual` é o
// @nick que a pessoa JÁ tem: ele não é "ocupado" por ela mesma, e não há
// o que perguntar ao banco sobre ele.
//
// ---------- o veredito carrega o @nick a que pertence ----------
// As respostas chegam fora de ordem: a de "pie" pode voltar depois da de
// "pietro". Com o nome junto, uma resposta velha nunca pinta o @nick
// novo — ela só é lida quando `veredito.nick === nick`.
//
// ---------- e "não sei" não é "ocupado" nem "conferindo" ----------
// Quando a pergunta falha (rede fora, ou a função do banco ainda fechada
// ao visitante), o veredito volta com `livre: null`: o aviso some em vez
// de acusar de tomado um @nick que talvez esteja livre, e em vez de
// prometer "Conferindo…" para sempre.
export function useDisponibilidadeNick(nick, { ativo = true, atual = null } = {}) {
  const [veredito, setVeredito] = useState(null); // { nick, livre } | null
  const proprio = !!atual && nick === atual;
  const reservado = nickReservado(nick);

  // Com espera: cada tecla dispararia uma ida ao banco. E só com três
  // letras: perguntar por "pi" gasta uma viagem para um valor que o envio
  // recusa de qualquer jeito.
  useEffect(() => {
    if (!ativo || proprio || reservado || nick.length < 3) return;
    const t = setTimeout(async () => {
      try {
        setVeredito({ nick, livre: await nickDisponivel(nick) });
      } catch {
        setVeredito({ nick, livre: null });
      }
    }, 400);
    return () => clearTimeout(t);
  }, [nick, ativo, proprio, reservado]);

  // Três dos cinco estados são CONTA, não memória: saem do que já está na
  // tela, sem um `setState` dentro do efeito para dizer o que o desenho
  // já sabe.
  if (!ativo || !nick || proprio) return null;
  if (nick.length < 3) return "curto";
  if (reservado) return "reservado";
  if (veredito?.nick !== nick) return "olhando";
  if (veredito.livre === null) return null;
  return veredito.livre ? "livre" : "ocupado";
}

// A classe do `.auth-aviso` (ver styles/index.css) e o texto de cada
// estado — os mesmos nas duas telas.
export const classeDoAvisoNick = (estado) =>
  estado === "ocupado" || estado === "reservado"
    ? "err"
    : estado === "livre"
      ? "ok"
      : estado === "olhando"
        ? "trabalhando"
        : "";

export const textoDoAvisoNick = (estado, nick) =>
  estado === "curto"
    ? "Precisa de ao menos 3 caracteres."
    : estado === "olhando"
      ? "Conferindo…"
      : estado === "livre"
        ? `@${nick} está livre.`
        : estado === "ocupado"
          ? `@${nick} já está em uso — escolha outro.`
          : estado === "reservado"
            ? `@${nick} é um endereço do site — escolha outro.`
            : null;
