// ---------- busca as features da Motion, e cura o que dá para curar ----------
// Mora fora do main.jsx só para poder ser testado: aquele arquivo monta
// o app no nível do módulo, então importá-lo num teste subiria a
// aplicação inteira.
//
// Enquanto as features não chegam, todo `m.algo` fica parado no
// `initial` — e o `initial` do modal e dos cards da estante é
// `opacity: 0`. Ou seja: se este pedaço NUNCA carregar, a tela fica em
// branco sem nenhum erro aparecer.
//
// São duas causas com curas diferentes, e por isso duas tentativas:
//   - rede passageira: tentar de novo resolve, e é o caso comum;
//   - `index.html` velho pedindo um /assets/ que o deploy seguinte
//     renomeou: tentar de novo nunca resolve, porque o endereço em si
//     não existe mais. Aí a cura é limpar o cache e o service worker e
//     recarregar — exatamente o que o index.html já faz quando o script
//     de ENTRADA falha. A diferença é que um `import()` não tem elemento
//     <script>, logo não dispara o `error` que aquele bloco escuta; sem
//     esta chamada, nada perceberia a falha.
// ---------- por que o importador é um parâmetro ----------
// Só para poder ser testado. Um `import()` literal é resolvido pelo
// registro de módulos, que guarda o resultado: a segunda tentativa nunca
// chegaria a acontecer de verdade num teste, e a repetição — que é a
// coisa toda que este arquivo faz — ficaria sem cobertura. Quem chama em
// produção não passa nada e fica com o `import()` de sempre.
export function carregarAnimacoes(importar = () => import("./animacoes")) {
  return importar().catch(() =>
    importar().catch((erro) => {
      if (typeof window !== "undefined") window.__curarCache?.();
      throw erro;
    })
  );
}
