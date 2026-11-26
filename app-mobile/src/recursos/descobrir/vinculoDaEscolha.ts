// ---------- o vínculo de uma escolha (Passo 9e, ADR 0031) ----------
// O `usarSugestao` da web, sem o React: escolher uma sugestão na Nova obra
// pede o `midia_id` ao catálogo e NÃO espera — a pessoa continua
// preenchendo o resto. Se salvar antes da resposta, a obra vai sem
// vínculo, que é o estado de 769 das 1.029 obras de hoje e não atrapalha
// nada. Salvar nunca espera a rede.
//
// Duas regras, as da web:
// - escolher DE NOVO apaga o vínculo anterior na hora: se a segunda busca
//   falhar, a obra salva sem vínculo, e não com o da primeira, que seria
//   outra obra;
// - trocar o TIPO também apaga: o vínculo é com uma linha do catálogo que
//   tem tipo próprio, e mantê-lo apontaria o anime para o registro do
//   mangá de mesmo nome.
export type Vinculador = (
  sugestao: { titulo?: unknown; ids?: unknown },
  tipo: string
) => Promise<string | null>;

export function criarVinculoDaEscolha(vincular: Vinculador) {
  let vez = 0;
  let midiaId: string | null = null;
  return {
    escolher(sugestao: { titulo?: unknown; ids?: unknown }, tipo: string): Promise<void> {
      const minha = ++vez;
      midiaId = null;
      return vincular(sugestao, tipo).then(
        (id) => {
          if (id && vez === minha) midiaId = id;
        },
        () => undefined
      );
    },
    esquecer(): void {
      vez += 1;
      midiaId = null;
    },
    get midiaId(): string | null {
      return midiaId;
    },
  };
}
