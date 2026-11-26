import NetInfo from "@react-native-community/netinfo";
import { useEffect } from "react";
import { AppState } from "react-native";

import { local } from "@/dados/local";
import { contarCapitulos } from "@/recursos/catalogo/contagem";
import { ambienteDaContagem } from "@/recursos/catalogo/contexto";
import { avisarEstante, ouvirEstante } from "@/recursos/estante/avisos";
import { obterRepositorio } from "@/recursos/estante/contexto";
import { conferirNovidades } from "@/recursos/novidades/conferir";
import { registrar } from "@/seguranca/logger";

// ---------- quando a conferida roda ----------
// Ao abrir o app (com quatro segundos para a tela carregar antes, como na
// web), ao voltar para a frente e quando a estante desce — a primeira
// abertura de quem vem da web ainda não tem obra no aparelho nos primeiros
// segundos. A trava do dia (em `conferirNovidades`) faz as três portas
// valerem uma rodada só; esta faz duas não correrem juntas.
const ESPERA_INICIAL_MS = 4_000;

export function useConferida(userId: string | null): void {
  useEffect(() => {
    if (!userId) return undefined;
    let viva = true;
    let rodando = false;
    let relogio: ReturnType<typeof setTimeout> | undefined;

    const rodar = async () => {
      if (rodando || !viva) return;
      const rede = await NetInfo.fetch();
      if (!rede.isConnected) return;
      rodando = true;
      try {
        const ambiente = ambienteDaContagem();
        const resumo = await conferirNovidades(userId, {
          repo: await obterRepositorio(),
          local,
          contar: (nome, tipo) => contarCapitulos(nome, tipo, ambiente),
          agora: Date.now,
          esperar: (ms) => new Promise((r) => setTimeout(r, ms)),
          continuar: () => viva && AppState.currentState === "active",
        });
        if (resumo && (resumo.comNovidade > 0 || resumo.atualizadas > 0)) avisarEstante(userId);
      } catch (erro) {
        registrar.aviso("a conferida de capítulos não terminou", erro);
      } finally {
        rodando = false;
      }
    };

    const agendar = () => {
      clearTimeout(relogio);
      relogio = setTimeout(() => void rodar(), ESPERA_INICIAL_MS);
    };

    agendar();
    const estado = AppState.addEventListener("change", (s) => {
      if (s === "active") agendar();
    });
    // A conferida avisa a estante quando grava; ela mesma ouvir esse aviso
    // só reagendaria uma rodada que a trava do dia descarta.
    const parar = ouvirEstante((dono) => {
      if (dono === userId && !rodando) agendar();
    });

    return () => {
      viva = false;
      clearTimeout(relogio);
      estado.remove();
      parar();
    };
  }, [userId]);
}
