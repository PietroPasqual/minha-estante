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
import { continuaUmaSessao } from "@/nucleo/sessaoDeEpisodios";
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
  gravacaoDe,
  type Casamento,
  type Gravacao,
  type OQueTocou,
  type VinculoDeStreaming,
} from "@/nucleo/casarComEstante";
import {
  avaliarCandidatosGlobais,
  casarPorCatalogo,
  type CandidatoGlobal,
  type EpisodioCatalogo,
} from "@/nucleo/casarPorCatalogo";
import {
  acompanhar,
  chaveDoEpisodio,
  type Acompanhamento,
  type ProgressoSalvo,
} from "@/nucleo/episodioAssistido";
import {
  buscarCatalogoSobDemanda,
  podeBuscarEpisodioNoCatalogo,
  sincronizarCatalogoLocal,
} from "@/recursos/assistindo/catalogo";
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
  automatico?: boolean;
  desfazer?: () => Promise<void>;
};

export type ContextoDeAssistindo = {
  acesso: boolean;
  segundoPlano: boolean;
  marcarAutomatico: boolean;
  estanteCarregada: boolean;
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
  marcar: (
    g: Gravacao,
    opcoes?: { vistoId?: string; origem?: OQueTocou; automatico?: boolean }
  ) => Promise<void>;
  desfazer: () => Promise<void>;
  fecharAviso: () => void;
  dispensar: (id: string) => Promise<void>;
  // Os já marcados na estante: some da lista, a estante não muda.
  tirarDaLista: (ids: readonly string[]) => Promise<void>;
  limparMarcados: () => Promise<void>;
  vincularManualmente: (alvo: OQueTocou, obra: Obra) => Promise<void>;
  mudarSegundoPlano: (ativado: boolean) => void;
  mudarMarcarAutomatico: (ativado: boolean) => void;
  reler: () => void;
};

const VAZIO_SET: ReadonlySet<string> = new Set();

const VAZIO: ContextoDeAssistindo = {
  acesso: false,
  segundoPlano: false,
  marcarAutomatico: true,
  estanteCarregada: false,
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
  tirarDaLista: async () => undefined,
  limparMarcados: async () => undefined,
  vincularManualmente: async () => undefined,
  mudarSegundoPlano: () => undefined,
  mudarMarcarAutomatico: () => undefined,
  reler: () => undefined,
};

export type PendenciasDeAssistindo = Pick<
  ContextoDeAssistindo,
  | "estanteCarregada"
  | "vistosPendentes"
  | "aviso"
  | "gravando"
  | "casar"
  | "marcar"
  | "desfazer"
  | "fecharAviso"
  | "dispensar"
>;

const PENDENCIAS_VAZIO: PendenciasDeAssistindo = {
  estanteCarregada: VAZIO.estanteCarregada,
  vistosPendentes: VAZIO.vistosPendentes,
  aviso: VAZIO.aviso,
  gravando: VAZIO.gravando,
  casar: VAZIO.casar,
  marcar: VAZIO.marcar,
  desfazer: VAZIO.desfazer,
  fecharAviso: VAZIO.fecharAviso,
  dispensar: VAZIO.dispensar,
};

const Contexto = createContext<ContextoDeAssistindo>(VAZIO);
const ContextoDePendencias = createContext<PendenciasDeAssistindo>(PENDENCIAS_VAZIO);

export function useAssistindo(): ContextoDeAssistindo {
  return useContext(Contexto);
}

export function usePendenciasAssistindo(): PendenciasDeAssistindo {
  return useContext(ContextoDePendencias);
}

const INTERVALO_PERSISTENCIA_MS = 10_000;

function chaveDoAlvo(a: OQueTocou): string | null {
  return chaveDoEpisodio({
    streaming: a.streaming,
    idNoStreaming: a.idNoStreaming ?? null,
    filme: a.filme,
    serie: a.serie,
    temporada: a.temporada,
    episodio: a.episodio,
    tituloDoEpisodio: a.tituloDoEpisodio,
  });
}
const INTERVALO_TOCANDO_GLOBAL_MS = 15_000;
// Consulta sob demanda que falhou (rede caída, função ainda não republicada)
// só é tentada de novo depois disto — e não a cada leitura de 15 s.
const ESPERA_APOS_FALHA_MS = 2 * 60_000;

export function ProvedorDeAssistindo({
  userId,
  children,
}: {
  userId: string | null;
  children: ReactNode;
}) {
  if (!userId) {
    return (
      <ContextoDePendencias.Provider value={PENDENCIAS_VAZIO}>
        <Contexto.Provider value={VAZIO}>{children}</Contexto.Provider>
      </ContextoDePendencias.Provider>
    );
  }
  return (
    <ProvedorAtivo key={userId} userId={userId}>
      {children}
    </ProvedorAtivo>
  );
}

function ProvedorAtivo({ userId, children }: { userId: string; children: ReactNode }) {
  const [acesso, setAcesso] = useState(() => disponivel && temAcesso());
  const [segundoPlano, setSegundoPlano] = useState(() => disponivel && segundoPlanoAtivo());
  const [marcarAutomatico, setMarcarAutomatico] = useState(true);
  const [persistidosCarregados, setPersistidosCarregados] = useState(false);
  const [estanteCarregada, setEstanteCarregada] = useState(false);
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
  const obrasAssinaturaRef = useRef("");
  const tentarDepoisDeRef = useRef<Map<string, number>>(new Map());
  // Camadas 2/3 (índice global + Trakt), por chave de episódio: guardam só
  // os candidatos; quem decide é o `avaliarCandidatosGlobais`, a cada casar.
  const [candidatosGlobais, setCandidatosGlobais] = useState<
    ReadonlyMap<string, CandidatoGlobal[]>
  >(() => new Map());
  const tentadosAutoRef = useRef<Set<string>>(new Set());

  const lerEstante = useCallback(() => {
    obterRepositorio()
      .then((repo) => repo.todas(userId))
      .then(setObras)
      .catch((erro: unknown) => registrar.erro("não foi possível ler a estante", erro))
      .finally(() => setEstanteCarregada(true));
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
            repo.lerMarcarAutomatico(userId),
          ])
        )
        .then(([progs, listaVistos, listaVinculos, mapaAliases, mapaTmdbObras, eps, auto]) => {
          memoriasRef.current = progs;
          setVistos(listaVistos);
          setVinculos(listaVinculos);
          setAliases(mapaAliases);
          setTmdbObras(mapaTmdbObras);
          setEpisodiosLocais(eps);
          setMarcarAutomatico(auto);
        })
        .catch((erro: unknown) =>
          registrar.aviso("não foi possível ler o histórico local de assistindo", erro)
        )
        .finally(() => {
          setPersistidosCarregados(true);
        }),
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

  const mudarMarcarAutomatico = useCallback(
    (ativado: boolean) => {
      setMarcarAutomatico(ativado);
      void obterRepositorioDeAssistindo()
        .then((repo) => repo.salvarMarcarAutomatico(userId, ativado))
        .catch((erro: unknown) =>
          registrar.aviso("não foi possível salvar a preferência de marcação automática", erro)
        );
    },
    [userId]
  );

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
    (alvo: OQueTocou): Casamento<Obra> => {
      const local = casarPorCatalogo(alvo, obrasEnriquecidas, episodiosLocais, {
        vinculos,
        agora: Date.now(),
      });
      if (local.situacao !== "sem-nome" || candidatosGlobais.size === 0) return local;
      const chave = chaveDoAlvo(alvo);
      const globais = chave ? candidatosGlobais.get(chave) : undefined;
      if (!globais || globais.length === 0) return local;
      const global = avaliarCandidatosGlobais(alvo, globais, obrasEnriquecidas);
      return global.situacao === "sem-nome" ? local : global;
    },
    [obrasEnriquecidas, episodiosLocais, vinculos, candidatosGlobais]
  );

  const vistosPendentes = useMemo(() => vistos.filter((v) => v.status === "pendente"), [vistos]);

  // Uma obra nova (ou que mudou de status, tipo ou nome) pode resolver o que
  // antes não casava: a lista do que já foi consultado sob demanda recomeça.
  const assinaturaDasObras = useMemo(
    () =>
      obras
        .map((o) => `${o.id}:${o.status}:${o.tipo}:${o.name}`)
        .sort()
        .join("|"),
    [obras]
  );

  // Estágio 2 (sob demanda): quando o Estágio 1 síncrono ainda devolver
  // `sem-numero` (HBO Max) ou `sem-nome` (Netflix / Crunchyroll), consulta
  // o TMDB uma única vez por chave de episódio (tanto para o que toca agora
  // quanto para episódios concluídos pendentes, ex.: drenados do segundo plano).
  // Se a estante não resolver um episódio sem série, pergunta ao índice global
  // e ao Trakt (Camadas 2 e 3) — inclusive com a estante vazia, que é quando o
  // pop-up "fora da estante" mais ajuda.
  useEffect(() => {
    if (
      !disponivel ||
      !acesso ||
      !estanteCarregada ||
      (lidas.length === 0 && vistosPendentes.length === 0)
    ) {
      return undefined;
    }
    let vivo = true;
    if (obrasAssinaturaRef.current !== assinaturaDasObras) {
      obrasAssinaturaRef.current = assinaturaDasObras;
      consultadosSobDemandaRef.current.clear();
      tentarDepoisDeRef.current.clear();
    }
    const agoraReal = Date.now();
    const alvos: OQueTocou[] = [...lidas.map((x) => x.a), ...vistosPendentes];
    const pendentes: { a: OQueTocou; chave: string; base: Casamento<Obra> }[] = [];
    for (const a of alvos) {
      const chave = chaveDoAlvo(a);
      if (!chave || consultadosSobDemandaRef.current.has(chave)) continue;
      if ((tentarDepoisDeRef.current.get(chave) ?? 0) > agoraReal) continue;
      const atual = casar(a);
      if (podeBuscarEpisodioNoCatalogo(a, atual)) {
        consultadosSobDemandaRef.current.add(chave);
        pendentes.push({ a, chave, base: atual });
      }
    }
    if (pendentes.length === 0) return undefined;

    const liberarParaNovaTentativa = (chave: string) => {
      consultadosSobDemandaRef.current.delete(chave);
      tentarDepoisDeRef.current.set(chave, Date.now() + ESPERA_APOS_FALHA_MS);
    };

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
          // Rede caída no meio: libera a chave para a próxima leitura tentar de novo.
          if (res.falhou) liberarParaNovaTentativa(item.chave);
          if (!vivo) return;
          setAliases(res.aliases);
          setTmdbObras(res.tmdbObras);
          const globais = res.candidatosGlobais;
          if (globais !== null) {
            setCandidatosGlobais((prev) => {
              if (globais.length === 0 && !prev.has(item.chave)) return prev;
              const prox = new Map(prev);
              if (globais.length === 0) prox.delete(item.chave);
              else prox.set(item.chave, globais);
              return prox;
            });
          }
          if (res.atualizouEpisodios) {
            const eps = await repo.lerEpisodiosCatalogo();
            if (vivo) setEpisodiosLocais(eps);
          }
        })
        .catch((erro: unknown) => {
          liberarParaNovaTentativa(item.chave);
          registrar.aviso("não foi possível consultar o episódio no catálogo", erro);
        })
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
  }, [userId, acesso, estanteCarregada, obras, assinaturaDasObras, lidas, vistosPendentes, casar]);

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
    async (
      g: Gravacao,
      opcoes?: { vistoId?: string; origem?: OQueTocou; automatico?: boolean }
    ) => {
      const obra = obras.find((o) => o.id === g.obraId);
      if (!obra || gravandoRef.current) return;
      const automatico = Boolean(opcoes?.automatico);
      const sufixoAuto = automatico ? " automaticamente" : "";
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
            texto: `"${obra.name}" ficou como visto${sufixoAuto}.`,
            automatico,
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
              texto: `🏁 "${obra.name}" chegou ao fim no ep. ${r.capitulo}${sufixoAuto}.`,
              automatico,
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
              texto: `"${obra.name}" foi para o ep. ${r.capitulo}${sufixoAuto}.`,
              automatico,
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

  // Marcação automática: assim que um episódio ou filme concluído casa com uma
  // obra da estante, atualiza o progresso sozinho (mantendo o aviso com Desfazer).
  // Sugestão (`catalogo-provavel`) pede o toque no banner, a não ser que
  // continue uma sessão: o episódio anterior da mesma obra contado do mesmo
  // streaming nas últimas 48 h (`continuaUmaSessao`).
  // Processa do mais antigo para o mais recente, um por vez, e nunca remarca o
  // mesmo visto caso o usuário clique em Desfazer ou haja falha de gravação.
  useEffect(() => {
    if (
      !persistidosCarregados ||
      !marcarAutomatico ||
      obras.length === 0 ||
      vistosPendentes.length === 0 ||
      gravando ||
      gravandoRef.current
    ) {
      return;
    }
    let vivo = true;
    for (const v of [...vistosPendentes].reverse()) {
      if (tentadosAutoRef.current.has(v.id)) continue;
      const casamento = casar(v);
      const gravacao = gravacaoDe(casamento);
      const certo =
        casamento.situacao === "casou" &&
        (casamento.certeza !== "catalogo-provavel" ||
          continuaUmaSessao(v, casamento.obra.id, casamento.avanco, vistos));
      if (casamento.situacao === "casou" && certo && gravacao) {
        tentadosAutoRef.current.add(v.id);
        void Promise.resolve().then(() => {
          if (vivo) {
            void marcar(gravacao, { vistoId: v.id, origem: v, automatico: true });
          }
        });
        break;
      }
    }
    return () => {
      vivo = false;
    };
  }, [
    persistidosCarregados,
    marcarAutomatico,
    obras,
    vistos,
    vistosPendentes,
    gravando,
    casar,
    marcar,
  ]);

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

  const tirarDaLista = useCallback(
    async (ids: readonly string[]) => {
      try {
        const repo = await obterRepositorioDeAssistindo();
        await repo.dispensarVistos(userId, ids);
        setVistos(await repo.listarVistos(userId));
      } catch (erro) {
        registrar.erro("não foi possível tirar o episódio da lista", erro);
      }
    },
    [userId]
  );

  const limparMarcados = useCallback(async () => {
    try {
      const repo = await obterRepositorioDeAssistindo();
      await repo.dispensarMarcados(userId);
      setVistos(await repo.listarVistos(userId));
    } catch (erro) {
      registrar.erro("não foi possível limpar os episódios marcados", erro);
    }
  }, [userId]);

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

  const valor = useMemo<ContextoDeAssistindo>(
    () => ({
      acesso,
      segundoPlano,
      marcarAutomatico,
      estanteCarregada,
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
      tirarDaLista,
      limparMarcados,
      vincularManualmente,
      mudarSegundoPlano,
      mudarMarcarAutomatico,
      reler,
    }),
    [
      acesso,
      segundoPlano,
      marcarAutomatico,
      estanteCarregada,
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
      tirarDaLista,
      limparMarcados,
      vincularManualmente,
      mudarSegundoPlano,
      mudarMarcarAutomatico,
      reler,
    ]
  );

  const valorPendencias = useMemo<PendenciasDeAssistindo>(
    () => ({
      estanteCarregada,
      vistosPendentes,
      aviso,
      gravando,
      casar,
      marcar,
      desfazer,
      fecharAviso,
      dispensar,
    }),
    [
      estanteCarregada,
      vistosPendentes,
      aviso,
      gravando,
      casar,
      marcar,
      desfazer,
      fecharAviso,
      dispensar,
    ]
  );

  return (
    <ContextoDePendencias.Provider value={valorPendencias}>
      <Contexto.Provider value={valor}>{children}</Contexto.Provider>
    </ContextoDePendencias.Provider>
  );
}
