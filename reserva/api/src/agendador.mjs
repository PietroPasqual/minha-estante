// Agendador mínimo, no lugar do pg_cron. Horários em UTC, como o pg_cron.
// Campos aceitos: *, número, lista (1,2), faixa (1-5), passo (*/15).
function campoBate(campo, valor, min, max) {
  return campo.split(",").some((parte) => {
    const [base, passo] = parte.split("/");
    const n = passo ? Number(passo) : 1;
    let de = min, ate = max;
    if (base !== "*") {
      const [a, b] = base.split("-");
      de = Number(a);
      ate = b !== undefined ? Number(b) : passo ? max : de;
    }
    return valor >= de && valor <= ate && (valor - de) % n === 0;
  });
}

export function bate(expr, d) {
  const c = expr.trim().split(/\s+/);
  if (c.length !== 5) throw new Error(`cron inválido: ${expr}`);
  return (
    campoBate(c[0], d.getUTCMinutes(), 0, 59) &&
    campoBate(c[1], d.getUTCHours(), 0, 23) &&
    campoBate(c[2], d.getUTCDate(), 1, 31) &&
    campoBate(c[3], d.getUTCMonth() + 1, 1, 12) &&
    campoBate(c[4], d.getUTCDay(), 0, 6)
  );
}

export function criarAgendador({ jobs, executar, agora = () => new Date(), log = () => {} }) {
  for (const j of jobs) bate(j.cron, new Date()); // falha cedo se a expressão for inválida
  let ultimoMinuto = -1;
  const emAndamento = new Set();

  async function tick() {
    const d = agora();
    const minuto = Math.floor(d.getTime() / 60_000);
    if (minuto === ultimoMinuto) return [];
    ultimoMinuto = minuto;
    const rodados = [];
    for (const j of jobs) {
      if (!bate(j.cron, d) || emAndamento.has(j.nome)) continue;
      rodados.push(j.nome);
      emAndamento.add(j.nome);
      executar(j)
        .then(() => log(`cron ${j.nome}: ok`))
        .catch((e) => log(`cron ${j.nome}: FALHOU — ${e.message}`))
        .finally(() => emAndamento.delete(j.nome));
    }
    return rodados;
  }

  let timer = null;
  return {
    tick,
    iniciar: () => { timer = setInterval(() => tick().catch(() => {}), 20_000); timer.unref?.(); },
    parar: () => clearInterval(timer),
  };
}
