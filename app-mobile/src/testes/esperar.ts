// ---------- esperar um elemento SUMIR ----------
// `expect(elemento).toBeNull()` dentro de um `waitFor` é caro quando falha:
// o Jest monta a mensagem formatando o elemento inteiro, com a árvore
// interna do React junto — centenas de milissegundos a cada volta da
// espera. Sob carga (a cópia limpa, o CI com cobertura), o prazo de 1 s do
// `waitFor` estourava com a tela já pronta. Medido em 06/10, na tela
// Bloqueados: 1,2 s esperando o indicador sumir, contra 76 ms esperando as
// linhas aparecerem. Comparar com `null` não formata nada.
export function sumiu(elemento: unknown): void {
  expect(elemento === null).toBe(true);
}
