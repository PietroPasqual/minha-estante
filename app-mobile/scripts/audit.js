const { readFileSync } = require("node:fs");
const { spawnSync } = require("node:child_process");
const { join } = require("node:path");

// ---------- o portão de vulnerabilidades, com exceção nomeada ----------
// O CI barrava qualquer aviso `high` ou `critical` nas dependências de
// produção (`npm audit --omit=dev --audit-level=high`, ADR 0026). Em 02/10
// apareceu um aviso sem versão corrigida (GHSA-86w9-cpqp-85rv, no
// `node-forge`), que entra só pela ferramenta de build do Expo — e o dono
// decidiu (ADR 0037): exceção para ESSE aviso, pelo id, com data para rever,
// e o portão continua barrando todo o resto.
//
// Baixar o nível para `critical` faria o mesmo hoje e deixaria passar o
// próximo `high` sem ninguém ver; uma exceção sem data viraria permanente.
// Aqui a exceção vence sozinha: passada a data, o CI fica vermelho de novo e
// alguém tem de olhar.

const SEVERIDADES_QUE_BARRAM = ["high", "critical"];

// O id do aviso vem do endereço ("https://github.com/advisories/GHSA-…"):
// é o que aparece no relatório e o que se procura no GitHub.
const idDoAviso = (url) => (String(url ?? "").match(/GHSA-[\w-]+/) ?? [null])[0];

// Só os AVISOS de fato, e não os pacotes que dependem deles: no relatório,
// `expo` aparece como `high` porque depende do `@expo/cli`, que depende do
// `node-forge`. A causa é uma só, e é ela que a exceção nomeia.
function avisosQueBarram(relatorio) {
  const vistos = new Map();
  for (const vulnerabilidade of Object.values(relatorio?.vulnerabilities ?? {})) {
    for (const via of vulnerabilidade?.via ?? []) {
      if (!via || typeof via !== "object") continue;
      if (!SEVERIDADES_QUE_BARRAM.includes(via.severity)) continue;
      const aviso = idDoAviso(via.url) ?? `fonte-${via.source}`;
      if (!vistos.has(aviso)) {
        vistos.set(aviso, { aviso, pacote: via.name, severidade: via.severity, titulo: via.title });
      }
    }
  }
  return [...vistos.values()].sort((a, b) => a.aviso.localeCompare(b.aviso));
}

// Datas em ISO ("2026-11-01"): a comparação de texto é a de calendário.
// Exceção sem data não vale — o motivo de ter data é ela vencer.
const vigentes = (excecoes, hoje) =>
  (excecoes ?? []).filter(
    (e) => e && typeof e.aviso === "string" && typeof e.rever_em === "string" && e.rever_em >= hoje
  );

function julgar(relatorio, excecoes, hoje) {
  const aceitas = new Map(vigentes(excecoes, hoje).map((e) => [e.aviso, e]));
  const avisos = avisosQueBarram(relatorio);
  return {
    barrados: avisos.filter((a) => !aceitas.has(a.aviso)),
    aceitos: avisos
      .filter((a) => aceitas.has(a.aviso))
      .map((a) => ({ ...a, ...aceitas.get(a.aviso) })),
    // A exceção que não tem mais aviso para cobrir pode sair do arquivo.
    sobrando: [...aceitas.keys()].filter((id) => !avisos.some((a) => a.aviso === id)),
  };
}

const hojeLocal = () => new Date().toISOString().slice(0, 10);

// `node scripts/audit.js [relatorio.json] [excecoes.json] [hoje]`. Sem o
// relatório, roda o `npm audit` aqui mesmo; os argumentos existem para o
// teste rodar o script inteiro — saída e código de saída — sem rede.
if (require.main === module) {
  const raiz = join(__dirname, "..");
  const [arquivo, arquivoDeExcecoes = join(raiz, "audit-excecoes.json"), hoje = hojeLocal()] =
    process.argv.slice(2);
  let texto;
  if (arquivo) {
    texto = readFileSync(arquivo, "utf8");
  } else {
    // O `npm audit` sai com código diferente de zero quando acha qualquer
    // coisa, inclusive o que a exceção cobre: quem decide é este script.
    const r = spawnSync("npm", ["audit", "--omit=dev", "--json"], { cwd: raiz, encoding: "utf8" });
    texto = r.stdout;
  }
  let relatorio;
  try {
    relatorio = JSON.parse(texto);
  } catch {
    console.error("Não foi possível ler o relatório do npm audit (rede? registro fora do ar?).");
    process.exit(1);
  }
  const { barrados, aceitos, sobrando } = julgar(
    relatorio,
    JSON.parse(readFileSync(arquivoDeExcecoes, "utf8")),
    hoje
  );
  for (const a of aceitos) {
    console.log(`aceito por exceção até ${a.rever_em}: ${a.aviso} (${a.pacote}, ${a.severidade})`);
  }
  for (const id of sobrando) console.log(`exceção sem aviso para cobrir, pode sair: ${id}`);
  if (barrados.length) {
    for (const a of barrados) {
      console.error(`BARRADO: ${a.aviso} (${a.pacote}, ${a.severidade}) — ${a.titulo ?? ""}`);
    }
    console.error(
      "\nAviso alto ou crítico sem exceção vigente. Exceção é decisão do dono, com data para " +
        "rever, no audit-excecoes.json — ver ADR 0037."
    );
    process.exit(1);
  }
  console.log("Nenhum aviso alto ou crítico fora das exceções.");
}

module.exports = { avisosQueBarram, vigentes, julgar, idDoAviso };
