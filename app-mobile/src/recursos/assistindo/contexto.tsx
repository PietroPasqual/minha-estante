import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AppState } from "react-native";

import {
  criarRelogioMonotonico,
  interpretar,
  type Assistindo,
  type SessaoBruta,
} from "@/nucleo/assistindo";
import {
  casarComEstante,
  chaveDeSequencia,
  chaveRemotaDe,
  type Casamento,
  type Gravacao,
  type OQueTocou,
  type VinculoDeStreaming,
} from "@/nucleo/casarComEstante";
import { casarPorCatalogo, type EpisodioCatalogo } from "@/nucleo/casarPorCatalogo";
import {
  acompanhar,
  chaveDoEpisodio,
  type Acompanhamento,
  type ProgressoSalvo,
} from "@/nucleo/episodioAssistido";
import { buscarCatalogoSobDemanda, sincronizarCatalogoLocal } from "@/recursos/assistindo/catalogo";
import {
  configurarSegundoPlano,
  disponivel,
  drenarVistosEmSegundoPlano,
  lerSessoes,
  observarSessoes,
  segundoPlanoAtivo,
  temAcesso,
} from "@/recursos/assistindo/nativo";
import {
  obterRepositorioDeAssistindo,
  type MidiaAliasLocal,
  type TmdbObraLocal,
  type VistoPersistido,
} from "@/recursos/assistindo/repositorio";
import { fonteDaDescoberta } from "@/recursos/descobrir/contexto";
import { avisoDoAvanco } from "@/recursos/estante/avisoDoAvanco";
import { avisarEstante, ouvirEstante } from "@/recursos/estante/avisos";
import { obterRepositorio } from "@/recursos/estante/contexto";
import type { Obra, Volta } from "@/recursos/estante/repositorio";
import { registrar } from "@/seguranca/logger";

export type SessaoInterpretada = {
  bruta: SessaoBruta;
  a: Assistindo;
};

export type AvisoDeAssistindo = {
  texto: string;
  desfazer?: () => Promise<void>;
};

export type ContextoDeAssistindo = {
  acesso: boolean;
  segundoPlano: boolean;
  sessoes: SessaoBruta[];
  lidas: SessaoInterpretada[];
  acompanhamento: Acompanhamento;
  vistos: VistoPersistido[];
  vistosPendentes: VistoPersistido[];
  obras: Obra[];
  vinculos: VinculoDeStreaming[];
  buscandoCatalogo: ReadonlySet<string>;
  aviso: AvisoDeAssistindo | null;
  gravando: boolean;
  casar: (alvo: OQueTocou) => Casamento<Obra>;
  marcar: (g: Gravacao, opcoes?: { vistoId?: string; origem?: OQueTocou }) => Promise<void>;
  desfazer: () => Promise<void>;
  fecharAviso: () => void;
  dispensar: (id: string) => Promise<void>;
  vincularManualmente: (alvo: OQueTocou, obra: Obra) => Promise<void>;
  mudarSegundoPlano: (ativado: boolean) => void;
  reler: () => void;
};

const VAZIO_SET: ReadonlySet<string> = new Set();

const VAZIO: ContextoDeAssistindo = {
  acesso: false,
  segundoPlano: false,
  sessoes: [],
  lidas: [],
  acompanhamento: {},
  vistos: [],
  vistosPendentes: [],
  obras: [],
  vinculos: [],
  buscandoCatalogo: VAZIO_SET,
  aviso: null,
  gravando: false,
  casar: (alvo) => casarComEstante(alvo, []),
  marcar: async () => undefined,
  desfazer: async () => undefined,
  fecharAviso: () => undefined,
  dispensar: async () => undefined,
  vincularManualmente: async () => undefined,
  mudarSegundoPlano: () => undefined,
  reler: () => undefined,
};

const Contexto = createContext<ContextoDeAssistindo>(VAZIO);

export function useAssistindo(): ContextoDeAssistindo {
  return useContext(Contexto);
}

const INTERVALO_PERSISTENCIA_MS = 10_000;
const INTERVALO_TOCANDO_GLOBAL_MS = 15_000;

export function ProvedorDeAssistindo({
  userId,
  children,
}: {
  userId: string | null;
  children: ReactNode;
}) {
  if (!userId) return <Contexto.Provider value={VAZIO}>{children}</Contexto.Provider>;
  return (
    <ProvedorAtivo key={userId} userId={userId}>
      {children}
    </ProvedorAtivo>
  );
}

function ProvedorAtivo({ userId, children }: { userId: string; children: ReactNode }) {
  const [acesso, setAcesso] = useState(() => disponivel && temAcesso());
  const [segundoPlano, setSegundoPlano] = useState(() => disponivel && segundoPlanoAtivo());
  const [sessoes, setSessoes] = useState<SessaoBruta[]>(() =>
    disponivel && temAcesso() ? lerSessoes() : []
  );
  const acompanhamentoAtual = useRef<Acompanhamento>({});
  const memoriasRef = useRef<Map<string, ProgressoSalvo>>(new Map());
  const ultimaGravacaoProgressoRef = useRef<Map<string, number>>(new Map());
  const relogioMonotonico = useRef(criarRelogioMonotonico());

  const [acompanhamento, setAcompanhamento] = useState<Acompanhamento>({});
  const [vistos, setVistos] = useState<VistoPersistido[]>([]);
  const [obras, setObras] = useState<Obra[]>([]);
  const [vinculos, setVinculos] = useState<VinculoDeStreaming[]>([]);
  const [aliases, setAliases] = useState<Map<string, MidiaAliasLocal>>(() => new Map());
  const [tmdbObras, setTmdbObras] = useState<Map<string, TmdbObraLocal>>(() => new Map());
  const [episodiosLocais, setEpisodiosLocais] = useState<EpisodioCatalogo[]>([]);
  const [buscandoCatalogo, setBuscandoCatalogo] = useState<ReadonlySet<string>>(() => new Set());
  const [aviso, setAviso] = useState<AvisoDeAssistindo | null>(null);
  const [gravando, setGravando] = useState(false);
  const gravandoRef = useRef(false);
  const sincronizandoCatalogoRef = useRef(false);
  const consultadosSobDemandaRef = useRef<Set<string>>(new Set());

  const lerEstante = useCallback(() => {
    obterRepositorio()
      .then((repo) => repo.todas(userId))
      .then(setObras)
      .catch((erro: unknown) => registrar.erro("não foi possível ler a estante", erro));
  }, [userId]);

  const drenarSegundoPlano = useCallback(async () => {
    if (!disponivel) return;
    const brutos = drenarVistosEmSegundoPlano();
    if (brutos.length === 0) return;
    try {
      const repo = await obterRepositorioDeAssistindo();
      let inseriu = false;
      for (const item of brutos) {
        const interpretado = interpretar(item.sessao);
        if (!interpretado || interpretado.duracaoMs === null) continue;
        const contadoEm =
          Number.isFinite(item.contadoEm) && item.contadoEm > 0
            ? Math.round(item.contadoEm)
            : Date.now();
        const assistidoMs = Math.max(0, Math.round(item.assistidoMs));
        const chave = chaveDoEpisodio(interpretado);
        if (chave) {
          memoriasRef.current.set(chave, { assistidoMs, contado: true });
        }
        await repo.registrarVisto(
          userId,
          {
            streaming: interpretado.streaming,
            tipo: interpretado.tipo,
            filme: interpretado.filme,
            serie: interpretado.serie,
            temporada: interpretado.temporada,
            episodio: interpretado.episodio,
            tituloDoEpisodio: interpretado.tituloDoEpisodio,
            idNoStreaming: interpretado.idNoStreaming,
            duracaoMs: interpretado.duracaoMs,
            assistidoMs,
            contadoEm,
          },
          contadoEm
        );
        inseriu = true;
      }
      if (inseriu) setVistos(await repo.listarVistos(userId));
    } catch (erro) {
      registrar.erro("não foi possível importar vistos de segundo plano", erro);
    }
  }, [userId]);

  const recarregarPersistidos = useCallback(
    () =>
      obterRepositorioDeAssistindo()
        .then((repo) =>
          Promise.all([
            repo.lerProgressos(),
            repo.listarVistos(userId),
            repo.listarVinculos(userId),
            repo.lerAliases(),
            repo.lerTmdbObras(userId),
            repo.lerEpisodiosCatalogo(),
          ])
        )
        .then(([progs, listaVistos, listaVinculos, mapaAliases, mapaTmdbObras, eps]) => {
          memoriasRef.current = progs;
          setVistos(listaVistos);
          setVinculos(listaVinculos);
          setAliases(mapaAliases);
          setTmdbObras(mapaTmdbObras);
          setEpisodiosLocais(eps);
        })
        .catch((erro: unknown) =>
          registrar.aviso("não foi possível ler o histórico local de assistindo", erro)
        ),
    [userId]
  );

  const reler = useCallback(() => {
    if (!disponivel) {
      setAcesso(false);
      setSessoes([]);
      return;
    }
    const ok = temAcesso();
    const brutas = ok ? lerSessoes() : [];
    setAcesso(ok);
    setSessoes(brutas);
    void drenarSegundoPlano();

    const leituras = brutas.map(interpretar).filter((a): a is Assistindo => a !== null);
    const agoraMono = relogioMonotonico.current.agora(brutas);
    const r = acompanhar(
      acompanhamentoAtual.current,
      leituras,
      agoraMono,
      undefined,
      memoriasRef.current
    );
    acompanhamentoAtual.current = r.acompanhamento;
    setAcompanhamento(r.acompanhamento);

    const agoraReal = Date.now();
    for (const item of Object.values(r.acompanhamento)) {
      if (!item) continue;
      memoriasRef.current.set(item.chave, {
        assistidoMs: item.assistidoMs,
        contado: item.contado,
      });
      const ultima = ultimaGravacaoProgressoRef.current.get(item.chave) ?? 0;
      const mudouRelevante = !item.tocando || item.contado;
      if (
        item.assistidoMs > 0 &&
        (mudouRelevante || agoraReal - ultima >= INTERVALO_PERSISTENCIA_MS)
      ) {
        ultimaGravacaoProgressoRef.current.set(item.chave, agoraReal);
        void obterRepositorioDeAssistindo()
          .then((repo) =>
            repo.salvarProgresso(item.chave, item.assistidoMs, item.contado, agoraReal)
          )
          .catch((erro: unknown) => registrar.aviso("progresso de assistindo não salvou", erro));
      }
    }

    if (r.vistos.length > 0) {
      void obterRepositorioDeAssistindo()
        .then(async (repo) => {
          for (const novo of r.vistos) {
            const chave = chaveDoEpisodio(novo);
            if (chave) {
              memoriasRef.current.set(chave, { assistidoMs: novo.assistidoMs, contado: true });
            }
            await repo.registrarVisto(userId, novo, agoraReal);
          }
          return repo.listarVistos(userId);
        })
        .then(setVistos)
        .catch((erro: unknown) => registrar.erro("não foi possível salvar episódio visto", erro));
    }
  }, [userId, drenarSegundoPlano]);

  const mudarSegundoPlano = useCallback((ativado: boolean) => {
    if (!disponivel) return;
    configurarSegundoPlano(ativado);
    setSegundoPlano(ativado);
  }, []);

  useEffect(() => {
    lerEstante();
    void recarregarPersistidos().then(() => {
      if (disponivel && temAcesso()) reler();
      else void drenarSegundoPlano();
    });
    return ouvirEstante((dono) => {
      if (dono === userId) lerEstante();
    });
  }, [userId, lerEstante, recarregarPersistidos, reler, drenarSegundoPlano]);

  useEffect(() => {
    if (!disponivel || !acesso || obras.length === 0 || sincronizandoCatalogoRef.current) {
      return undefined;
    }
    let vivo = true;
    sincronizandoCatalogoRef.current = true;
    void obterRepositorioDeAssistindo()
      .then(async (repo) => {
        const res = await sincronizarCatalogoLocal(userId, obras, repo, fonteDaDescoberta());
        if (!vivo) return;
        setAliases(res.aliases);
        setTmdbObras(res.tmdbObras);
        if (res.atualizouEpisodios) {
          const eps = await repo.lerEpisodiosCatalogo();
          if (vivo) setEpisodiosLocais(eps);
        }
      })
      .catch((erro: unknown) =>
        registrar.aviso("não foi possível atualizar o catálogo local de episódios", erro)
      )
      .finally(() => {
        sincronizandoCatalogoRef.current = false;
      });
    return () => {
      vivo = false;
    };
  }, [userId, acesso, obras]);

  useEffect(() => {
    if (!disponivel) return undefined;
    const estado = AppState.addEventListener("change", (s) => {
      if (s === "active") reler();
    });
    const desligar = acesso ? observarSessoes(reler) : () => {};
    return () => {
      estado.remove();
      desligar();
    };
  }, [acesso, reler]);

  const tocando = sessoes.some((s) => s.estado === 3);
  useEffect(() => {
    if (!disponivel || !acesso || !tocando) return undefined;
    const id = setInterval(reler, INTERVALO_TOCANDO_GLOBAL_MS);
    return () => clearInterval(id);
  }, [acesso, tocando, reler]);

  const lidas = useMemo(
    () =>
      sessoes
        .map((s) => ({ bruta: s, a: interpretar(s) }))
        .filter((x): x is SessaoInterpretada => x.a !== null),
    [sessoes]
  );

  const obrasEnriquecidas = useMemo(
    () =>
      obras.map((o) => {
        const daMidia = o.midiaId ? aliases.get(o.midiaId) : undefined;
        const daObra = tmdbObras.get(o.id);
        if (!daMidia && !daObra) return o;
        const combinados = new Set<string>([
          ...(daMidia?.aliases ?? []),
          ...(daObra?.aliases ?? []),
        ]);
        return {
          ...o,
          aliases: [...combinados],
          tmdbId: daObra?.tmdbId ?? daMidia?.tmdbId ?? null,
        };
      }),
    [obras, aliases, tmdbObras]
  );

  const casar = useCallback(
    (alvo: OQueTocou): Casamento<Obra> =>
      casarPorCatalogo(alvo, obrasEnriquecidas, episodiosLocais, {
        vinculos,
        agora: Date.now(),
      }),
    [obrasEnriquecidas, episodiosLocais, vinculos]
  );

  // Estágio 2 (sob demanda): quando o Estágio 1 síncrono ainda devolver
  // `sem-numero` (HBO Max) ou `sem-nome` (Netflix / Crunchyroll), consulta
  // o TMDB uma única vez por chave de episódio.
  useEffect(() => {
    if (!disponivel || !acesso || obras.length === 0 || lidas.length === 0) return undefined;
    let vivo = true;
    const pendentes: { a: Assistindo; chave: string; base: Casamento<Obra> }[] = [];
    for (const { a } of lidas) {
      const chave = chaveDoEpisodio(a);
      if (!chave || consultadosSobDemandaRef.current.has(chave)) continue;
      const atual = casar(a);
      const precisa =
        (atual.situacao === "casou" && atual.avanco.tipo === "sem-numero") ||
        atual.situacao === "sem-nome";
      if (precisa) {
        consultadosSobDemandaRef.current.add(chave);
        pendentes.push({ a, chave, base: atual });
      }
    }
    if (pendentes.length === 0) return undefined;

    for (const item of pendentes) {
      void obterRepositorioDeAssistindo()
        .then(async (repo) => {
          if (!vivo) return;
          setBuscandoCatalogo((prev) => {
            const prox = new Set(prev);
            prox.add(item.chave);
            return prox;
          });
          const res = await buscarCatalogoSobDemanda(
            userId,
            item.a,
            obras,
            item.base,
            repo,
            fonteDaDescoberta()
          );
          if (!vivo) return;
          setAliases(res.aliases);
          setTmdbObras(res.tmdbObras);
          if (res.atualizouEpisodios) {
            const eps = await repo.lerEpisodiosCatalogo();
            if (vivo) setEpisodiosLocais(eps);
          }
        })
        .catch((erro: unknown) =>
          registrar.aviso("não foi possível consultar o episódio no catálogo", erro)
        )
        .finally(() => {
          if (!vivo) return;
          setBuscandoCatalogo((prev) => {
            if (!prev.has(item.chave)) return prev;
            const prox = new Set(prev);
            prox.delete(item.chave);
            return prox;
          });
        });
    }

    return () => {
      vivo = false;
    };
  }, [userId, acesso, obras, lidas, casar]);

  const registrarSequencia = useCallback(
    async (origem: OQueTocou | undefined, obraId: string) => {
      if (!origem || origem.temporada === null || origem.episodio === null) return;
      try {
        const repoAssistindo = await obterRepositorioDeAssistindo();
        await repoAssistindo.salvarVinculo(userId, {
          streaming: origem.streaming,
          chaveRemota: chaveDeSequencia(origem.temporada, origem.episodio),
          obraId,
          temporada: origem.temporada,
          episodio: origem.episodio,
        });
        setVinculos(await repoAssistindo.listarVinculos(userId));
      } catch (erro) {
        registrar.aviso("não foi possível salvar sequência de episódio", erro);
      }
    },
    [userId]
  );

  const marcar = useCallback(
    async (g: Gravacao, opcoes?: { vistoId?: string; origem?: OQueTocou }) => {
      const obra = obras.find((o) => o.id === g.obraId);
      if (!obra || gravandoRef.current) return;
      const antes: Volta = {
        status: obra.status,
        chapter: obra.chapter,
        finalizacoes: obra.finalizacoes,
      };
      gravandoRef.current = true;
      setGravando(true);

      const chaveOrigem = opcoes?.origem
        ? chaveDoEpisodio({
            streaming: opcoes.origem.streaming,
            idNoStreaming: opcoes.origem.idNoStreaming ?? null,
            filme: opcoes.origem.filme,
            serie: opcoes.origem.serie,
            temporada: opcoes.origem.temporada,
            episodio: opcoes.origem.episodio,
            tituloDoEpisodio: opcoes.origem.tituloDoEpisodio,
          })
        : null;
      const vistoAlvoId =
        opcoes?.vistoId ??
        (chaveOrigem
          ? vistos.find((v) => v.status === "pendente" && chaveDoEpisodio(v) === chaveOrigem)?.id
          : undefined);

      const concluirVisto = async () => {
        if (!vistoAlvoId) return;
        const repoAssistindo = await obterRepositorioDeAssistindo();
        await repoAssistindo.marcarVisto(userId, vistoAlvoId, obra.id);
        setVistos(await repoAssistindo.listarVistos(userId));
      };
      const reabrirVistoSeMarcado = async () => {
        if (!vistoAlvoId) return;
        const repoAssistindo = await obterRepositorioDeAssistindo();
        await repoAssistindo.reabrirVisto(userId, vistoAlvoId);
        setVistos(await repoAssistindo.listarVistos(userId));
      };

      try {
        const repo = await obterRepositorio();
        if (g.tipo === "finalizar") {
          await repo.mudarCampos(userId, obra.id, { status: "finalizado" });
          await concluirVisto();
          setAviso({
            texto: `"${obra.name}" ficou como visto.`,
            desfazer: async () => {
              await repo.desfazer(userId, obra.id, antes);
              await reabrirVistoSeMarcado();
            },
          });
        } else {
          const r = await repo.avancar(userId, obra.id, g.quanto);
          const andou = r.capitulo - obra.chapter;
          if (!r.mudou) {
            setAviso({ texto: avisoDoAvanco(obra, r)?.texto ?? "Nada mudou na estante." });
          } else if (r.fim) {
            await concluirVisto();
            await registrarSequencia(opcoes?.origem, obra.id);
            setAviso({
              texto: `🏁 "${obra.name}" chegou ao fim no ep. ${r.capitulo}.`,
              desfazer: async () => {
                await repo.desfazer(userId, obra.id, r.fim!.volta);
                await repo.avancar(userId, obra.id, -andou);
                await repo.desfazer(userId, obra.id, antes);
                await reabrirVistoSeMarcado();
              },
            });
          } else {
            if (g.promoverParaLendo) {
              await repo.mudarCampos(userId, obra.id, { status: "lendo" });
            }
            await concluirVisto();
            await registrarSequencia(opcoes?.origem, obra.id);
            setAviso({
              texto: `"${obra.name}" foi para o ep. ${r.capitulo}.`,
              desfazer: async () => {
                await repo.avancar(userId, obra.id, -andou);
                if (g.promoverParaLendo) {
                  await repo.desfazer(userId, obra.id, antes);
                }
                await reabrirVistoSeMarcado();
              },
            });
          }
        }
        avisarEstante(userId);
      } catch (erro) {
        registrar.erro("não foi possível marcar na estante", erro);
        const motivo = erro instanceof Error && "campo" in erro ? erro.message : null;
        setAviso({ texto: motivo ?? "Não foi possível marcar na estante. Tente de novo." });
      } finally {
        gravandoRef.current = false;
        setGravando(false);
        lerEstante();
      }
    },
    [obras, userId, vistos, lerEstante, registrarSequencia]
  );

  const desfazer = useCallback(async () => {
    if (!aviso?.desfazer) return;
    try {
      await aviso.desfazer();
      setAviso(null);
      avisarEstante(userId);
    } catch (erro) {
      registrar.erro("não foi possível desfazer", erro);
      setAviso({ texto: "Não foi possível desfazer. Tente de novo." });
    } finally {
      lerEstante();
    }
  }, [aviso, userId, lerEstante]);

  const fecharAviso = useCallback(() => setAviso(null), []);

  const dispensar = useCallback(
    async (id: string) => {
      try {
        const repo = await obterRepositorioDeAssistindo();
        await repo.dispensarVisto(userId, id);
        setVistos(await repo.listarVistos(userId));
      } catch (erro) {
        registrar.erro("não foi possível dispensar o episódio", erro);
      }
    },
    [userId]
  );

  const vincularManualmente = useCallback(
    async (alvo: OQueTocou, obra: Obra) => {
      const chaveRemota = chaveRemotaDe(alvo);
      if (!chaveRemota) return;
      try {
        const repo = await obterRepositorioDeAssistindo();
        const momento = Date.now();
        await repo.salvarVinculo(
          userId,
          {
            streaming: alvo.streaming,
            chaveRemota,
            obraId: obra.id,
            temporada: alvo.temporada,
            episodio: alvo.episodio,
          },
          momento
        );
        if (alvo.temporada !== null && alvo.episodio !== null) {
          await repo.salvarVinculo(
            userId,
            {
              streaming: alvo.streaming,
              chaveRemota: chaveDeSequencia(alvo.temporada, alvo.episodio),
              obraId: obra.id,
              temporada: alvo.temporada,
              episodio: alvo.episodio,
            },
            momento
          );
        }
        setVinculos(await repo.listarVinculos(userId));
      } catch (erro) {
        registrar.erro("não foi possível salvar o vínculo da obra", erro);
      }
    },
    [userId]
  );

  const vistosPendentes = useMemo(() => vistos.filter((v) => v.status === "pendente"), [vistos]);

  const valor = useMemo<ContextoDeAssistindo>(
    () => ({
      acesso,
      segundoPlano,
      sessoes,
      lidas,
      acompanhamento,
      vistos,
      vistosPendentes,
      obras,
      vinculos,
      buscandoCatalogo,
      aviso,
      gravando,
      casar,
      marcar,
      desfazer,
      fecharAviso,
      dispensar,
      vincularManualmente,
      mudarSegundoPlano,
      reler,
    }),
    [
      acesso,
      segundoPlano,
      sessoes,
      lidas,
      acompanhamento,
      vistos,
      vistosPendentes,
      obras,
      vinculos,
      buscandoCatalogo,
      aviso,
      gravando,
      casar,
      marcar,
      desfazer,
      fecharAviso,
      dispensar,
      vincularManualmente,
      mudarSegundoPlano,
      reler,
    ]
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
