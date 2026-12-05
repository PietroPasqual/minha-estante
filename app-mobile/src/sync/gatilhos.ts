export const GATILHOS = [
  "sessao-restaurada",
  "rede-voltou",
  "primeiro-plano",
  "manual",
  "segundo-plano",
] as const;

export type Gatilho = (typeof GATILHOS)[number];

export const ESPACAMENTO_MINIMO_MS = 3_000;

export type Motivo = { gatilho: Gatilho; em: number };

// ---------- por que existe um espaçamento, e por que o manual escapa ----------
// Numa rede instável o `rede-voltou` pisca: três eventos em dois segundos
// disparariam três sincronizações. A trava impede o dano, mas cada disparo
// ainda custa uma ida ao banco local e uma tentativa de trava.
//
// O `manual` NUNCA é engolido. Ele é a pessoa tocando "tentar agora" numa
// tela que mostra pendências: engolir seria a tela não reagir ao toque, e
// a conclusão razoável de quem toca é que o app travou.
export function criarPorteiro(agora: () => number = Date.now) {
  let ultimo = -Infinity;

  return {
    permite(gatilho: Gatilho): boolean {
      if (gatilho === "manual") {
        ultimo = agora();
        return true;
      }
      const momento = agora();
      if (momento - ultimo < ESPACAMENTO_MINIMO_MS) return false;
      ultimo = momento;
      return true;
    },
    esquecer() {
      ultimo = -Infinity;
    },
  };
}

export type Porteiro = ReturnType<typeof criarPorteiro>;

export type Ambiente = {
  temRede: boolean;
  emPrimeiroPlano: boolean;
  temSessao: boolean;
};

// ---------- vale a pena tentar agora? ----------
// Sem sessão não há a quem a operação pertença, e sem rede o resultado é
// uma rodada inteira de falhas que só serve para gastar tentativas do
// backoff — sete delas, e a operação vai para a quarentena sem nunca ter
// chegado perto do servidor.
//
// O `segundo-plano` é a exceção que confirma: ele existe justamente para
// rodar sem ninguém olhando, então não exige o primeiro plano.
export function valeTentar(gatilho: Gatilho, ambiente: Ambiente): boolean {
  if (!ambiente.temSessao) return false;
  if (!ambiente.temRede) return false;
  if (gatilho === "segundo-plano") return true;
  if (gatilho === "manual") return true;
  return ambiente.emPrimeiroPlano;
}

export function deveSincronizar(
  gatilho: Gatilho,
  ambiente: Ambiente,
  porteiro: Porteiro
): { sim: boolean; porque?: "sem-sessao" | "sem-rede" | "em-segundo-plano" | "muito-junto" } {
  if (!ambiente.temSessao) return { sim: false, porque: "sem-sessao" };
  if (!ambiente.temRede) return { sim: false, porque: "sem-rede" };
  if (!valeTentar(gatilho, ambiente)) return { sim: false, porque: "em-segundo-plano" };
  if (!porteiro.permite(gatilho)) return { sim: false, porque: "muito-junto" };
  return { sim: true };
}

// ---------- a troca de estado do app vira gatilho ----------
// Voltar à frente sincroniza (o que mudou noutro aparelho desce). Ir para
// trás também: o `segundo-plano` estava na lista e no `valeTentar`, mas
// ninguém o disparava. Sem ele, o que a pessoa mudou no app só subia na
// próxima vez que ela o abrisse — editar, fechar e ir ao site mostrava a
// estante velha. O "inactive" (a central de notificações por cima, a troca
// de app no iOS) não é nem um nem outro.
export function gatilhoDoEstado(estado: string): Gatilho | null {
  if (estado === "active") return "primeiro-plano";
  if (estado === "background") return "segundo-plano";
  return null;
}
