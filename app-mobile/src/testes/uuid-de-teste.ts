// ---------- ids de teste que o Postgres aceitaria ----------
// Os testes usavam `id-1`, `id-2`… e por isso nunca viram que a produção
// subia ids que o banco recusa (ver nucleo/ids.ts). Estes são UUID de
// verdade — sequenciais, para o teste continuar legível e determinístico.
export const uuidDeTeste = (n: number): string =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export function geradorDeUuid(): () => string {
  let n = 0;
  return () => uuidDeTeste((n += 1));
}
