import { segundaDaSemana } from "@/nucleo/datas";

// ---------- a semana vira à 1h de segunda, e não à meia-noite ----------
// Decisão do dono, pelo horário de quem lê: virar à meia-noite zera a barra
// NO MEIO da leitura de domingo à noite. Entre 00:00 e 00:59 de segunda o
// recuo de uma hora cai em domingo, e a semana ainda é a que está acabando;
// à 01:00 em ponto ela vira.
//
// Um lugar só decide isto. O banco guarda a data que o app mandar e não
// recalcula nada — se os dois calculassem, um fuso de diferença faria a
// meta zerar duas vezes.
export const HORA_DA_VIRADA = 1;

export const ALVO_PADRAO = 30;

export const semanaAtual = (quando: Date = new Date()): string =>
  segundaDaSemana(new Date(quando.getTime() - HORA_DA_VIRADA * 3600 * 1000));

// ---------- quanto ainda resta da semana ----------
// "12 / 30" significa coisas opostas na terça e no domingo. Este é o outro
// metade do número.
//
// A conta usa os componentes LOCAIS da data: `new Date("2026-08-10")` é
// lido como meia-noite em UTC, e é a mesma armadilha que fez a semana virar
// às 21h. Arredonda para CIMA porque às 20h de domingo ainda resta um dia
// de leitura, e dizer "0 dias" para quem ainda pode ler seria mentira.
export function diasParaVirar(quando: Date = new Date()): number {
  const [ano, mes, dia] = semanaAtual(quando).split("-").map(Number);
  const virada = new Date(ano ?? NaN, (mes ?? 1) - 1, (dia ?? 1) + 7, HORA_DA_VIRADA, 0, 0, 0);
  return Math.ceil((virada.getTime() - quando.getTime()) / 3600000 / 24);
}
