// ---------- o fuso dos testes é fixo, e é do Brasil ----------
// Data, semana e sequência respondem no relógio local. Rodando em UTC — o
// padrão do CI — um porte errado concordaria com o vetor e a suíte ficaria
// verde: os três defeitos que a web registra (dia trocado no mapa,
// sequência quebrada, meta zerando às 21h) só aparecem fora de UTC.
//
// Vale para o `globalSetup`, que roda antes de os trabalhadores nascerem;
// mudar isso depois não alcança todos eles. O `tempo.test.ts` confere que
// pegou, e o vetor guarda o fuso em que foi gerado.
export const FUSO_DOS_TESTES = "America/Sao_Paulo";

export default function preparar(): void {
  process.env.TZ = FUSO_DOS_TESTES;
}
