// ---------- o CSS que a tela realmente recebe ----------
// Metade dos testes deste diretório lê `index.css` como texto e pergunta
// coisas sobre a estante: o alvo de toque do `.stats-btn`, o piso em que
// a `.lc-row` vira grade, o `⋯ Mais` que some no PC.
//
// Desde que a estante ganhou folha própria, `index.css` deixou de ser a
// resposta: as regras dela estão nos DOIS arquivos, e ler só o primeiro
// faz o teste dizer "essa regra não existe" sobre uma regra que existe.
//
// A ordem importa e não é arbitrária: é a ordem em que o navegador
// recebe as duas folhas. O `main.jsx` importa a base antes de qualquer
// componente justamente para que seja esta, e em empate de
// especificidade quem vem depois vence — um teste que concatenasse ao
// contrário leria o vencedor errado.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const ler = (caminho) => readFileSync(resolve(process.cwd(), caminho), "utf8");

// Só a folha base. Para quem pergunta o que TODO MUNDO baixa.
export const cssBase = () => ler("src/styles/index.css");

// A folha base mais a da estante, na ordem de carregamento.
export const cssDaEstante = () =>
  ler("src/styles/index.css") + "\n" + ler("src/features/estante/estante.css");

// ---------- o mesmo `@media` agora existe duas vezes ----------
// Um `@media` que cobria estante e resto do app foi partido pela
// divisão das folhas: `min-height: 44px` vale para `.tab` e `.stats-btn`
// e ficou na base, o `min-width: 44px` é só do `.stats-btn` e viajou.
// Os dois continuam dentro do MESMO `@media`, só que cada um no seu
// arquivo — procurar "o bloco" e achar o primeiro passou a ler metade.
//
// Devolve todos os blocos que abrem com este prelúdio, com a varredura
// de chaves de sempre: `[^}]*` pararia na primeira `}` de dentro.
export function blocosDe(css, prelude) {
  const achados = [];
  let i = css.indexOf(prelude);
  while (i !== -1) {
    let d = 0;
    for (let k = css.indexOf("{", i); k < css.length; k++) {
      if (css[k] === "{") d++;
      else if (css[k] === "}" && --d === 0) {
        achados.push({ texto: css.slice(i, k), inicio: i, fim: k });
        break;
      }
    }
    i = css.indexOf(prelude, i + prelude.length);
  }
  return achados;
}
