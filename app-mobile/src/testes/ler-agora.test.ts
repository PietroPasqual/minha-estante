import { SESSAO_ANTIGA_MS, criarSessaoLeitura } from "@/nucleo/sessaoLeitura";
import { avisosDesligados } from "@/recursos/sessao/avisos";
import { lerAgora, trocarParaAObra } from "@/recursos/sessao/lerAgora";
import { criarRepositorioDaSessao, type RepositorioDaSessao } from "@/recursos/sessao/repositorio";
import { bancoDeTeste } from "@/testes/banco-de-teste";

// ---------- "Ler agora" na tela da obra (Passo 3, ADR 0080) ----------
const ANA = "ana";
const AGORA = Date.UTC(2026, 11, 8, 12);
const BERSERK = { id: "o1", name: "Berserk" };

let repo: RepositorioDaSessao;
const portas = (obra = BERSERK) => ({
  repo,
  avisos: avisosDesligados,
  usuarioId: ANA,
  obra,
  agora: () => AGORA,
});
const gravada = (obraId: string | null, ha: number) =>
  repo.gravar(ANA, criarSessaoLeitura(obraId, AGORA - ha, ANA));
const obraDaSessao = async () => (await repo.ler(ANA, AGORA)).sessao?.obraId;

beforeEach(async () => {
  repo = criarRepositorioDaSessao(bancoDeTeste());
  await repo.preparar();
});

it("sem sessão, começa uma com a obra", async () => {
  expect(await lerAgora(portas())).toBe("iniciou");
  expect(await obraDaSessao()).toBe("o1");
});

it("com a sessão da mesma obra, não mexe nela", async () => {
  await gravada("o1", 60_000);
  const antes = (await repo.ler(ANA, AGORA)).sessao?.criadaEm;
  expect(await lerAgora(portas())).toBe("mesma");
  expect((await repo.ler(ANA, AGORA)).sessao?.criadaEm).toBe(antes);
});

it("com a sessão de outra obra, pede para trocar e não troca sozinho", async () => {
  await gravada("o2", 60_000);
  expect(await lerAgora(portas())).toBe("trocar");
  expect(await obraDaSessao()).toBe("o2");
});

it("ao confirmar, troca a obra e mantém o cronômetro", async () => {
  await gravada("o2", 60_000);
  const antes = (await repo.ler(ANA, AGORA)).sessao?.criadaEm;
  await trocarParaAObra(portas());
  const depois = (await repo.ler(ANA, AGORA)).sessao;
  expect(depois?.obraId).toBe("o1");
  expect(depois?.criadaEm).toBe(antes);
});

it("com a sessão só do cronômetro, põe a obra nela sem perguntar", async () => {
  await gravada(null, 60_000);
  expect(await lerAgora(portas())).toBe("iniciou");
  expect(await obraDaSessao()).toBe("o1");
});

it("com a sessão de mais de 24 h, não mexe: a aba Ler pergunta", async () => {
  await gravada("o2", SESSAO_ANTIGA_MS + 60_000);
  expect(await lerAgora(portas())).toBe("antiga");
  expect(await obraDaSessao()).toBe("o2");
});
