// ---------- Roleta inteligente ----------
// Antes o sorteio era uniforme: uma obra que você adora e está atrasada
// tinha a mesma chance de uma que você nem lembra por que salvou.
// Aqui cada obra recebe um peso e o sorteio respeita esse peso.

export function pesoDe(obra) {
  let peso = 1;

  if (obra.favorite) peso += 3;                          // você marcou como favorita

  const nota = Number(obra.rating);
  if (!isNaN(nota) && nota > 0) peso += Math.max(0, (nota - 5) / 2);   // nota alta puxa

  // atrasada: quanto mais capítulos disponíveis, mais convidativa
  if (obra.last_chapter != null) {
    const atraso = Number(obra.last_chapter) - Number(obra.chapter || 0);
    if (atraso > 0) peso += Math.min(3, atraso / 10);
  }

  // obra parada há muito tempo ganha um empurrão (a ideia é desencalhar)
  const dias = (Date.now() - new Date(obra.updated_at).getTime()) / 86400000;
  if (!isNaN(dias) && dias > 14) peso += Math.min(2, dias / 60);

  if (obra.pub_status === "pausada") peso *= 0.4;        // em hiato: menos provável

  return Math.max(0.1, peso);
}

// Sorteia respeitando os pesos. `aleatorio` é injetável para testar.
export function sortearComPeso(obras, aleatorio = Math.random) {
  if (!obras.length) return null;

  const pesos = obras.map(pesoDe);
  const soma = pesos.reduce((a, b) => a + b, 0);
  let alvo = aleatorio() * soma;

  for (let i = 0; i < obras.length; i++) {
    alvo -= pesos[i];
    if (alvo <= 0) return obras[i];
  }
  return obras[obras.length - 1];
}

// Explica por que a obra foi escolhida (mostrado no modal).
export function motivoDe(obra) {
  const motivos = [];
  if (obra.favorite) motivos.push("é favorita");

  const nota = Number(obra.rating);
  if (!isNaN(nota) && nota >= 8) motivos.push(`você deu ${nota}`);

  if (obra.last_chapter != null) {
    const atraso = Number(obra.last_chapter) - Number(obra.chapter || 0);
    if (atraso > 0) motivos.push(`${atraso} capítulos esperando`);
  }

  const dias = Math.floor((Date.now() - new Date(obra.updated_at).getTime()) / 86400000);
  if (!isNaN(dias) && dias > 14) motivos.push(`parada há ${dias} dias`);

  if (!motivos.length) return "escolha do destino";
  return motivos.join(" · ");
}
