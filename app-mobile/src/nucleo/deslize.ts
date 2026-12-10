import { capTravado, type ObraDeLeitura } from "@/nucleo/releitura";
import type { NomeDeStatus } from "@/nucleo/tipos";

// ---------- deslizar o cartão da Estante (Passo 16w, ADR 0072) ----------
// Para a direita, +1 capítulo; para a esquerda, a obra troca entre "Lendo"
// e "Em pausa". As regras são puras, e moram aqui: o componente
// (`Deslizavel`) só mede o dedo e pergunta.

// Quantos pontos o dedo anda antes de o gesto ser do cartão. Abaixo disso
// o toque ainda é um toque (abrir, segurar), e não um deslize. Tem de ficar
// no limiar de toque do Android (~8 pontos): acima dele, a rolagem da lista
// pega o gesto antes do cartão, e a obra sobe e desce junto com a lista.
export const ARRANQUE_DO_DESLIZE = 8;

// O deslize é de lado quando anda bem mais na horizontal do que na
// vertical. Sem a folga de 1,5×, a rolagem da lista, que nunca é reta,
// viraria deslize a cada passada de dedo.
export const FOLGA_DA_HORIZONTAL = 1.5;

// Até onde o cartão precisa ir para valer: 30% da largura, e nunca menos
// que 72 pontos, para um cartão estreito não disparar com um tremor.
export const FRACAO_DO_LIMIAR = 0.3;
export const LIMIAR_MINIMO = 72;

// O peteleco: o dedo rápido vale mesmo antes do limiar, como nas listas
// do sistema. Em pontos por milissegundo.
export const VELOCIDADE_DO_PETELECO = 0.9;
export const DISTANCIA_DO_PETELECO = 48;

// O lado que não tem ação puxa duro: o cartão mal sai do lugar, e o dedo
// sente que ali não há nada.
export const RESISTENCIA_SEM_ACAO = 0.15;

// O cartão não sai inteiro da tela: o rótulo de trás precisa continuar à
// vista para a pessoa ler o que vai acontecer.
export const ALCANCE_MAXIMO = 0.6;

export type Lado = "direita" | "esquerda";
export type LadosComAcao = Record<Lado, boolean>;

export const limiarDo = (largura: number) => {
  "worklet";
  return Math.max(LIMIAR_MINIMO, Math.round(largura * FRACAO_DO_LIMIAR));
};

export const ladoDe = (dx: number): Lado => {
  "worklet";
  return dx > 0 ? "direita" : "esquerda";
};

// O cartão pega o gesto? Só se ele é de lado E o lado tem o que fazer —
// um deslize para o nada fica com a lista.
export function pegaODeslize(dx: number, dy: number, lados: LadosComAcao): boolean {
  if (Math.abs(dx) <= ARRANQUE_DO_DESLIZE) return false;
  if (Math.abs(dx) <= Math.abs(dy) * FOLGA_DA_HORIZONTAL) return false;
  return lados[ladoDe(dx)];
}

// Onde o cartão fica com o dedo em `dx`.
export function deslocamento(dx: number, largura: number, lados: LadosComAcao): number {
  "worklet";
  if (dx === 0) return 0;
  if (!lados[ladoDe(dx)]) return dx * RESISTENCIA_SEM_ACAO;
  if (largura <= 0) return dx;
  const teto = largura * ALCANCE_MAXIMO;
  return Math.max(-teto, Math.min(teto, dx));
}

// Ao soltar: qual lado vale, ou nenhum. `vx` é a velocidade no fim do
// gesto, e só conta se aponta para o mesmo lado em que o cartão está —
// quem puxou e voltou o dedo desistiu.
export function ladoAoSoltar(
  dx: number,
  vx: number,
  limiar: number,
  lados: LadosComAcao
): Lado | null {
  "worklet";
  if (dx === 0) return null;
  const lado = ladoDe(dx);
  if (!lados[lado]) return null;
  if (Math.abs(dx) >= limiar) return lado;
  const peteleco =
    Math.abs(vx) >= VELOCIDADE_DO_PETELECO &&
    Math.abs(dx) >= DISTANCIA_DO_PETELECO &&
    Math.sign(vx) === Math.sign(dx);
  return peteleco ? lado : null;
}

// ---------- o que cada lado faz com esta obra ----------
// A direita é o +1, e a finalizada não avança (ADR 0028): o Reler continua
// sendo um botão, porque recomeçar a contagem não pode ser um gesto que se
// faz sem querer ao rolar a lista.
export const avancaPelaDireita = (obra: ObraDeLeitura) => !capTravado(obra);

// A esquerda tira da leitura ou devolve a ela. A finalizada fica parada
// pelo mesmo motivo do Reler.
export function destinoPelaEsquerda(obra: Pick<ObraDeLeitura, "status">): NomeDeStatus | null {
  if (obra.status === "lendo") return "em_pausa";
  if (obra.status === "finalizado") return null;
  return "lendo";
}
