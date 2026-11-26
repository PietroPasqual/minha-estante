import { useEffect, useMemo, useState } from "react";

import {
  combinacoesParaVoce,
  generosParaVoce,
  itensParaVoce,
  sementesParaVoce,
  tiposParaVoce,
  tiposSemPergunta as semPergunta,
  type ObraDoGosto,
} from "@/nucleo/gostos";
import { TIPO_PADRAO, type NomeDeTipo } from "@/nucleo/tipos";
import {
  consultarParaVoce,
  type FontesDoParaVoce,
  type RespostaDoParaVoce,
} from "@/recursos/descobrir/paraVoce";
import { registrar } from "@/seguranca/logger";

// ---------- o "Para você" como estado de tela (Passo 9g, ADR 0033) ----------
// O `useParaVoce` da web. O ranking guarda OITO gêneros (para cada tipo
// descer até achar os que a fonte dele entende); dois viram pergunta por
// tipo.
const TETO_DO_RANKING = 8;

export function useParaVoce({
  obras,
  escolhidos,
  dispensadas,
  filtroTipo,
  esperandoEstante,
  fontes,
}: {
  obras: readonly ObraDoGosto[];
  escolhidos: readonly string[];
  dispensadas: readonly string[];
  filtroTipo: NomeDeTipo | null;
  esperandoEstante: boolean;
  fontes: FontesDoParaVoce;
}) {
  const generos = useMemo(
    () => generosParaVoce(obras, escolhidos, TETO_DO_RANKING),
    [obras, escolhidos]
  );
  // Quem marcou um gênero à mão em geral não tem estante — e sem estante
  // não há tipo para ler NELA: a escolha cai no tipo padrão.
  const escolheuAMao = generos.length > 0 && generos[0]?.base === "escolhido";
  const tipos = useMemo((): NomeDeTipo[] => {
    const daEstante = tiposParaVoce(obras);
    if (daEstante.length) return daEstante;
    return escolheuAMao ? [TIPO_PADRAO] : [];
  }, [obras, escolheuAMao]);
  // O filtro vale contra os tipos de AGORA: um tipo que sumiu da estante não
  // prende a seção numa aba vazia.
  const filtroValido = filtroTipo && tipos.includes(filtroTipo) ? filtroTipo : null;
  const combinacoes = useMemo(() => combinacoesParaVoce(generos, tipos), [generos, tipos]);

  // ---------- a rodada: o que faz "Trocar" trocar ----------
  // Gira as sementes e avança a página do catálogo. `tentativa` soma junto,
  // para o "Tentar novamente" depois de uma falha refazer a consulta mesmo
  // quando a pergunta não mudou.
  const chaveDaPergunta = `${combinacoes
    .map(({ g, tipo }) => `${tipo}:${g.genero}`)
    .join(",")}|${tipos.join(",")}`;
  const [pedido, setPedido] = useState({ chave: chaveDaPergunta, rodada: 0, tentativa: 0 });
  const mesmaPergunta = pedido.chave === chaveDaPergunta;
  const rodada = mesmaPergunta ? pedido.rodada : 0;
  const tentativa = mesmaPergunta ? pedido.tentativa : 0;

  const sementes = useMemo(() => sementesParaVoce(obras, rodada), [obras, rodada]);
  const pergunta = `${chaveDaPergunta}|${sementes.map((s) => s.obra.id).join(",")}|${rodada}|${tentativa}`;
  // A estante que ainda não foi lida NÃO é estante vazia: com gêneros
  // escolhidos, ela viraria pergunta no tipo padrão, sem tirar o que a
  // pessoa já tem.
  const podeRecomendar = !esperandoEstante && generos.length > 0 && tipos.length > 0;

  const [resposta, setResposta] = useState<(RespostaDoParaVoce & { pergunta: string }) | null>(
    null
  );
  // ---------- a pergunta já respondida não se repete ----------
  // Reler a estante (ao voltar à aba) devolve listas NOVAS com o mesmo
  // conteúdo, e o efeito roda de novo; a string da pergunta é o que diz se
  // há algo novo a perguntar.
  const respondida = resposta?.pergunta ?? null;
  useEffect(() => {
    if (!podeRecomendar || respondida === pergunta) return undefined;
    let vivo = true;
    consultarParaVoce({ sementes, combinacoes, rodada }, fontes).then(
      (r) => {
        if (vivo) setResposta({ ...r, pergunta });
      },
      (erro: unknown) => {
        registrar.erro("o Para você não conseguiu perguntar", erro);
        if (vivo) setResposta({ listas: [], erro: true, espera: 0, pergunta });
      }
    );
    return () => {
      vivo = false;
    };
  }, [pergunta, podeRecomendar, respondida, sementes, combinacoes, rodada, fontes]);

  const atual = resposta && resposta.pergunta === pergunta ? resposta : null;

  const itens = useMemo(
    () =>
      !atual || atual.erro ? [] : itensParaVoce(atual.listas, obras, dispensadas, filtroValido),
    [atual, obras, dispensadas, filtroValido]
  );

  const tiposSemPergunta = useMemo(
    () => semPergunta(tipos, combinacoes, sementes),
    [tipos, combinacoes, sementes]
  );

  return {
    itens,
    tipos,
    generos,
    tiposSemPergunta,
    podeRecomendar,
    carregando: podeRecomendar && !atual,
    erro: Boolean(atual?.erro),
    // Sem candidato depois de tirar o que você tem e o que dispensou: é
    // diferente de falhar, e a tela diz outra coisa.
    vazio: Boolean(atual && !atual.erro && itens.length === 0),
    // O 429 chega como lista vazia; a tela precisa distinguir "acabou" de
    // "o catálogo pediu uma pausa".
    espera: atual?.espera ?? 0,
    trocar: () =>
      setPedido((p) => {
        const base = p.chave === chaveDaPergunta ? p : { rodada: 0, tentativa: 0 };
        return { chave: chaveDaPergunta, rodada: base.rodada + 1, tentativa: base.tentativa + 1 };
      }),
  };
}
