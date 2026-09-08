import { useEffect, useState } from "react";
import { useStore } from "../../store/useStore";
import { abrirJanelinha, fecharJanelinha, janelinhaDisponivel } from "../../lib/janelinha";
import { formatarDuracao, restanteDoTimer } from "../../lib/sessaoLeitura";
import { tipoDe } from "../../lib/helpers";
import "./sessao.css";

// ---------- o botão que solta a sessão da aba ----------
// "Sair para ler" abre a janelinha do navegador (o PiP), que o Android
// mantém por cima do app em que você for ler. O porquê de ela ser um
// vídeo desenhado, e o que ela não pode ter dentro, está no cabeçalho de
// lib/janelinha.js.
//
// Ele NÃO aparece onde não existe: navegador sem PiP recebe uma tela sem
// promessa quebrada, em vez de um botão que dá erro ao ser tocado. Quem
// fica sem ele continua com o painel flutuante, que era o que havia.

const HORA = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });

// O que a janelinha desenha, lido do store no momento de cada quadro —
// e não capturado no clique. É o que faz o capítulo e o cronômetro
// continuarem certos depois de dez minutos com o app em segundo plano.
export function estadoDaJanelinha(loja, agora = Date.now()) {
  const sessao = loja.sessaoLeitura;
  if (!sessao) return null;
  // A sessão pode não ter obra — é só o cronômetro. A janelinha mostra o
  // que existir: com obra, o capítulo; sem ela, o tempo no lugar dele.
  const obra = sessao.obraId ? loja.obras.find((o) => o.id === sessao.obraId) : null;

  const timer = sessao.estado === "intervalo" ? sessao.cronometroPausa : sessao.limiteLeitura;
  const restante = restanteDoTimer(timer, agora);
  const correndo = timer.estado === "em_andamento" || timer.estado === "pausado";
  const total = obra && obra.last_chapter != null ? String(obra.last_chapter) : null;

  return {
    nome: obra ? obra.name : "Sessão de leitura",
    unidade: obra ? tipoDe(obra).unidade : null,
    capitulo: obra ? String(obra.chapter || 0) : null,
    total,
    estado: sessao.estado,
    tempo: correndo ? formatarDuracao(restante) : null,
    // O horário do fim só existe com o cronômetro CORRENDO: pausado, ele
    // seria uma promessa falsa — o fim anda junto com a pausa.
    termina:
      timer.estado === "em_andamento" && restante > 0
        ? HORA.format(new Date(agora + restante))
        : null,
    progresso: total ? (Number(obra.chapter) || 0) / Number(total) : null,
  };
}

export default function BotaoJanelinha({ compacto = false }) {
  const [disponivel] = useState(janelinhaDisponivel);
  const mostrarToast = useStore((s) => s.mostrarToast);

  // A janelinha some junto com a sessão: sair do foco e encerrar a
  // leitura não podem deixar um vídeo do Estanty flutuando na tela de
  // quem já fechou tudo.
  useEffect(() => fecharJanelinha, []);

  if (!disponivel) return null;

  const abrir = async () => {
    const ok = await abrirJanelinha(() => estadoDaJanelinha(useStore.getState()));
    if (!ok) mostrarToast("Este navegador não deixou abrir a janelinha agora.");
  };

  return (
    <button
      type="button"
      // Compacto não leva classe: dentro do painel, o
      // `.sessao-painel-acoes button` já veste todos os botões da
      // fileira, e uma classe própria seria uma regra a mais dizendo o
      // que a folha já diz.
      className={compacto ? undefined : "btn-ghost sessao-sair"}
      onClick={abrir}
      title="Abre uma janelinha que fica por cima dos outros apps"
    >
      {compacto ? "⧉" : "⧉ Sair para ler"}
    </button>
  );
}
