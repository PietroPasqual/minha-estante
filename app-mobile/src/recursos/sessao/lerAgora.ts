import type { ObraDaSessao } from "@/nucleo/sessaoLeitura";
import { criarControleDaSessao } from "@/recursos/sessao/controle";
import type { PortaDeAvisos } from "@/recursos/sessao/avisos";
import type { RepositorioDaSessao } from "@/recursos/sessao/repositorio";

export type ResultadoDoLerAgora = "iniciou" | "antiga" | "mesma" | "trocar";

type Portas = {
  repo: RepositorioDaSessao;
  avisos: PortaDeAvisos;
  usuarioId: string;
  obra: ObraDaSessao;
  agora?: () => number;
};

const controleDa = ({ repo, avisos, usuarioId, obra, agora }: Portas) =>
  criarControleDaSessao({
    repo,
    avisos,
    usuarioId,
    agora,
    nomeDaObra: () => obra.name ?? null,
  });

export async function lerAgora(portas: Portas): Promise<ResultadoDoLerAgora> {
  const controle = controleDa(portas);
  const { maquina } = await controle.carregar();
  const sessao = maquina.sessao;
  if (!sessao) {
    await controle.despachar({ tipo: "iniciarSessaoLeitura", obra: portas.obra });
    return "iniciou";
  }
  if (maquina.antiga) return "antiga";
  if (sessao.obraId === portas.obra.id) return "mesma";
  if (!sessao.obraId) {
    await controle.despachar({ tipo: "definirObraDaSessao", obra: portas.obra });
    return "iniciou";
  }
  return "trocar";
}

export async function trocarParaAObra(portas: Portas): Promise<void> {
  const controle = controleDa(portas);
  await controle.carregar();
  await controle.despachar({ tipo: "definirObraDaSessao", obra: portas.obra });
}
