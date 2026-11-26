import { writeFileSync } from "node:fs";
import { capaSvg as capa } from "./amostra.mjs";
for (let n = 0; n < 30; n++) {
  const svg = decodeURIComponent(capa(["Eleceed","Bleach","Bleach TYBW","Bleach","Steel Ball Run","Gigantes","Gavião","Slime","Lanternas","Secretly","Ballad","Veteran","Remes","Black Clover","Frieren","Chainsaw","Solo Leveling","Jujutsu","Reacher","Sobrenatural","The Boys","Extra 1","Extra 2","Extra 3","Extra 4","Extra 5","Extra 6","Extra 7","Extra 8","Extra 9"][n], n).split(",").slice(1).join(","));
  writeFileSync(`capas/${n}.svg`, svg);
}
