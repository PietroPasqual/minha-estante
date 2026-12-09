import * as Haptics from "expo-haptics";
import { gravarModo, lerModo, type ModoDaEstante } from "@/recursos/estante/modo";
import {
  ControleDeAtualizar,
  PUXAR_LIGADO,
  usePuxarParaAtualizar,
} from "@/componentes/PuxarParaAtualizar";
import { sincronizarAgora } from "@/sync/useSincronizacao";
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import {
  avisoDaPasta,
  avisoDaTag,
  nomesDasPastas,
  pastaDoLote,
  tagDoLote,
} from "@/nucleo/organizarEmLote";
import { pedidoDosParams } from "@/nucleo/irParaEstante";
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  BackHandler,
  FlatList,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";

import { AvisoComDesfazer } from "@/componentes/AvisoComDesfazer";
import { BannerAssistindo } from "@/componentes/BannerAssistindo";
import { BarraDeSelecao, Marcavel } from "@/componentes/BarraDeSelecao";
import { CartaoDaObra, CartaoDeGrade } from "@/componentes/CartaoDaObra";
import { CartaoDePasta, PastaDeGrade } from "@/componentes/CartaoDePasta";
import { Deslizavel } from "@/componentes/Deslizavel";
import { Esqueleto } from "@/componentes/Esqueleto";
import { Chip, FiltrosDaEstante, type MudancaDeFiltro } from "@/componentes/FiltrosDaEstante";
import {
  IconeBusca,
  IconeEtiqueta,
  IconeGrade,
  IconeLista,
  IconeLombadas,
  IconePasta,
  IconeSelecionar,
} from "@/componentes/Icones";
import { Lombada } from "@/componentes/Lombada";
import { CaixaVazia } from "@/componentes/Moldura";
import { Masthead } from "@/componentes/Tela";
import { useUserId } from "@/dados/useUserId";
import { useTema } from "@/design/tema";
import { tom } from "@/design/tom";
import {
  borda,
  espaco,
  familias,
  raio,
  status as tokensDeStatus,
  tipografia,
} from "@/design/tokens";
import {
  chaveDoContexto,
  contarFiltros,
  criarOrdemEstavel,
  filtrarObras,
  tagsVisiveis,
  type Criterios,
} from "@/nucleo/filtros";
import { avancaPelaDireita, destinoPelaEsquerda } from "@/nucleo/deslize";
import { agruparEmPastas, membrosDaPasta, type EntradaDaEstante } from "@/nucleo/pastas";
import {
  ABAS,
  STATUS,
  TIPOS,
  tipoDe,
  type NomeDeAba,
  type NomeDeStatus,
  type NomeDeTipo,
} from "@/nucleo/tipos";
import {
  avisoDaMudanca,
  avisoDoArquivo,
  avisoDoAvanco,
  avisoDoLote,
  avisoDoReler,
  type Aviso,
  type AvisoDoLote,
} from "@/recursos/estante/avisoDoAvanco";
import { ESPERAS_DA_RELEITURA } from "@/recursos/conquistas/useConquistasDaConta";
import { ouvirEstante, versaoDaEstante } from "@/recursos/estante/avisos";
import { obterRepositorio } from "@/recursos/estante/contexto";
import type { Obra } from "@/recursos/estante/repositorio";
import {
  PASTA_VAZIA,
  mensagemDeVazio,
  type AcaoDoVazio,
  type Vazio,
} from "@/recursos/estante/vazio";
import { registrar } from "@/seguranca/logger";

// ---------- a Estante (Passo 9a, ADR 0027) ----------
// Lê a estante INTEIRA do SQLite uma vez e filtra na memória com
// `filtrarObras`, a regra da web portada e conferida por vetor. Digitar na
// busca não volta ao banco; marcar um capítulo relê e a lista se refaz.
//
// A lista é a própria rolagem da tela (`FlatList`), e não uma lista dentro
// de um `ScrollView`: antes, todo card era montado de uma vez, e a maior
// estante de produção tem 736 obras.
type Modo = ModoDaEstante;

const MODOS: readonly { id: Modo; rotulo: string }[] = [
  { id: "lista", rotulo: "Lista" },
  { id: "grade", rotulo: "Grade" },
  { id: "lombada", rotulo: "Lombadas" },
];
const rotuloDoModo = (m: Modo) => MODOS.find((x) => x.id === m)?.rotulo ?? "Lista";
const proximoModo = (m: Modo): Modo =>
  m === "lista" ? "grade" : m === "grade" ? "lombada" : "lista";

const LARGURA_DA_LOMBADA = 36;

// O aviso de uma obra só (`volta`) vira o do lote (`voltas`): o desfazer
// lembra de QUAIS obras ele fala, e não do que estiver no topo da lista.
const doAviso = (aviso: Aviso, obraId: string): AvisoDoLote =>
  aviso.volta ? { texto: aviso.texto, voltas: [{ id: obraId, volta: aviso.volta }] } : aviso;

// O aviso da leitura que falhou é um objeto só: a leitura seguinte que der
// certo o reconhece e tira da tela (ADR 0051).
const FALHA_DA_LEITURA: AvisoDoLote = { texto: "Não foi possível ler a estante deste aparelho." };

export default function Estante() {
  const { cor } = useTema();
  const router = useRouter();
  const navegacao = useNavigation();
  const userId = useUserId();
  const { width } = useWindowDimensions();
  const [todas, setTodas] = useState<Obra[]>([]);
  // O selo 🆕 de cada obra (a conferida diária, ADR 0032).
  const [novidades, setNovidades] = useState<Record<string, number>>({});
  const [lida, setLida] = useState(false);
  // A última leitura falhou: sem nada lido, a tela não sabe se a estante
  // está vazia, e não pode dizer que está (regra 5, ADR 0051).
  const [falhou, setFalhou] = useState(false);
  const [criterios, setCriterios] = useState<Criterios>({});
  const [modo, setModoNaTela] = useState<Modo>("lista");
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [aviso, setAviso] = useState<AvisoDoLote | null>(null);
  const [ordemEstavel] = useState(criarOrdemEstavel);
  // ---------- a pasta aberta e a seleção (Passo 9d, ADR 0030) ----------
  // Como na web, abrir a pasta é um estado da Estante, e não uma tela: a
  // busca, as abas e os filtros continuam onde estavam na volta.
  const [pasta, setPasta] = useState<string | null>(null);
  const [selecionando, setSelecionando] = useState(false);
  const [marcadas, setMarcadas] = useState<string[]>([]);

  // Sem conta não há o que ler: "carregando" é derivado, e não um estado
  // que um efeito desliga.
  const carregando = Boolean(userId) && !lida;

  // ---------- a leitura que falhou tenta de novo sozinha (Passo 16f, ADR 0061) ----------
  // No terceiro APK, a leitura falhou enquanto a sincronização gravava, e o
  // aviso ficou até a pessoa sair e voltar. Agora ela tenta de novo duas
  // vezes; o aviso some na primeira que der certo.
  const tentativas = useRef(0);
  const [releitura, setReleitura] = useState(0);
  const [focada, setFocada] = useState(true);
  const versaoLidaRef = useRef<{ userId: string; versao: number } | null>(null);

  const recarregar = useCallback(async () => {
    if (!userId) return;
    versaoLidaRef.current = { userId, versao: versaoDaEstante(userId) };
    try {
      const repo = await obterRepositorio();
      setTodas(await repo.todas(userId));
      setNovidades(await repo.novidades(userId));
      setFalhou(false);
      tentativas.current = 0;
      setAviso((atual) => (atual === FALHA_DA_LEITURA ? null : atual));
    } catch (erro) {
      registrar.erro("não foi possível ler a estante", erro);
      setFalhou(true);
      setAviso(FALHA_DA_LEITURA);
      if (tentativas.current < ESPERAS_DA_RELEITURA.length) {
        tentativas.current += 1;
        setReleitura((r) => r + 1);
      }
    } finally {
      setLida(true);
    }
  }, [userId]);

  // O modo escolhido volta ao reabrir o app. Se a pessoa já trocou antes de a
  // leitura terminar, a escolha dela vale mais que a gravada.
  const trocouAntes = useRef(false);
  useEffect(() => {
    if (!userId) return undefined;
    let viva = true;
    void lerModo(userId)
      .then((m) => {
        if (viva && m && !trocouAntes.current) setModoNaTela(m);
      })
      .catch((erro: unknown) => registrar.aviso("não deu para ler o modo da estante", erro));
    return () => {
      viva = false;
    };
  }, [userId]);
  const setModo = useCallback(
    (m: Modo) => {
      trocouAntes.current = true;
      setModoNaTela(m);
      if (userId) {
        void gravarModo(userId, m).catch((erro: unknown) =>
          registrar.aviso("não deu para guardar o modo da estante", erro)
        );
      }
    },
    [userId]
  );

  // Puxar a lista: sincroniza e relê.
  const atualizar = useCallback(async () => {
    await sincronizarAgora();
    await recarregar();
  }, [recarregar]);
  const puxar = usePuxarParaAtualizar(atualizar);

  useEffect(() => {
    if (releitura === 0) return undefined;
    const espera = ESPERAS_DA_RELEITURA[tentativas.current - 1] ?? 0;
    const tique = setTimeout(() => void recarregar(), espera);
    return () => clearTimeout(tique);
  }, [releitura, recarregar]);

  // Ao voltar do detalhe, o que mudou lá (favorito, status, nota) aparece.
  useFocusEffect(
    useCallback(() => {
      setFocada(true);
      if (userId) {
        const v = versaoDaEstante(userId);
        if (versaoLidaRef.current?.userId !== userId || versaoLidaRef.current.versao !== v) {
          void recarregar();
        }
      }
      return () => setFocada(false);
    }, [recarregar, userId])
  );

  // A descida e a troca de id gravam em segundo plano (avisos.ts).
  useEffect(
    () =>
      ouvirEstante((dono) => {
        if (dono === userId) void recarregar();
      }),
    [recarregar, userId]
  );

  // ---------- quando a ordem congelada é esquecida ----------
  // Na web ela cai quando a estante desmonta (ir ao Social, ao Perfil). No
  // app as abas não desmontam, então a fronteira é TROCAR DE ABA: quem leu
  // dez capítulos no Ler e volta quer ver o que leu no topo. Abrir o
  // detalhe não conta — a pessoa volta para o mesmo lugar da lista. A
  // diferença entre os dois: trocando de aba, o grupo das abas continua em
  // foco; abrindo o detalhe, que é uma tela por cima dele, não.
  //
  // A seleção cai junto, como na troca de tela da web: marcar três obras,
  // ir ao Perfil e voltar não deixa a barra de lote esperando.
  useEffect(
    () =>
      navegacao.addListener("blur", () => {
        if (!navegacao.getParent()?.isFocused()) return;
        ordemEstavel.esquecer();
        setSelecionando(false);
        setMarcadas([]);
      }),
    [navegacao, ordemEstavel]
  );

  // ---------- o voltar do Android ----------
  // Primeiro sai da seleção, depois fecha a pasta; só então sai da tela.
  useFocusEffect(
    useCallback(() => {
      const assinatura = BackHandler.addEventListener("hardwareBackPress", () => {
        if (selecionando) {
          setSelecionando(false);
          setMarcadas([]);
          return true;
        }
        if (pasta !== null) {
          setPasta(null);
          return true;
        }
        return false;
      });
      return () => assinatura.remove();
    }, [selecionando, pasta])
  );

  const buscaAdiada = useDeferredValue(criterios.busca ?? "");
  const criteriosFiltrados = useMemo(
    () => ({ ...criterios, busca: buscaAdiada }),
    [criterios, buscaAdiada]
  );

  const visiveis = useMemo(
    () =>
      ordemEstavel.aplicar(
        filtrarObras(todas, criteriosFiltrados),
        chaveDoContexto(criteriosFiltrados)
      ),
    [todas, criteriosFiltrados, ordemEstavel]
  );

  const naPasta = useMemo(
    () =>
      pasta === null ? null : membrosDaPasta(todas, pasta, Boolean(criterios.mostrarArquivadas)),
    [todas, pasta, criterios.mostrarArquivadas]
  );

  // Na lista e na grade, duas ou mais obras da mesma pasta viram uma pilha
  // (a regra da web, por vetor). Na lombada não: ela é a estante vista de
  // lado, como o modo compacto da web, que também não agrupa.
  const itens = useMemo((): EntradaDaEstante<Obra>[] => {
    const soObras = (lista: readonly Obra[]) => lista.map((it) => ({ tipo: "obra" as const, it }));
    if (naPasta) return soObras(naPasta);
    if (modo === "lombada") return soObras(visiveis);
    return agruparEmPastas(visiveis);
  }, [naPasta, visiveis, modo]);

  // A tag reservada do arquivo nunca vira chip (na web ela vira: ADR 0027).
  const tags = useMemo(
    () =>
      [...new Set(todas.flatMap((o) => tagsVisiveis(o)))].sort((a, b) =>
        a.localeCompare(b, "pt-BR")
      ),
    [todas]
  );

  // ---------- chegar de um gráfico das Estatísticas ----------
  // Filtros limpos, e só o que a barra diz; a `vez` faz o mesmo pedido valer de
  // novo. Sai da pasta e da seleção, que esconderiam o resultado.
  const params = useLocalSearchParams<{ filtroTags?: string; filtroNota?: string; vez?: string }>();
  // Ajuste durante o desenho (o padrão "guardar o valor anterior"): a `vez` nova
  // aplica o pedido uma vez, sem efeito e sem desenhar a tela velha antes.
  const [vezAplicada, setVezAplicada] = useState<string | null>(null);
  if (params.vez && vezAplicada !== params.vez) {
    setVezAplicada(params.vez);
    const pedido = pedidoDosParams(params);
    if (pedido) {
      setPasta(null);
      setSelecionando(false);
      setMarcadas([]);
      setCriterios({
        aba: "todos",
        busca: "",
        tipo: "",
        tags: pedido.tags ?? [],
        modoTag: "ou",
        notaMin: pedido.notaMin ?? 0,
      });
    }
  }

  const mudar = useCallback(
    (mudanca: MudancaDeFiltro & { aba?: NomeDeAba; busca?: string }) =>
      setCriterios((c) => ({ ...c, ...mudanca })),
    []
  );
  const limpar = useCallback(
    () => setCriterios((c) => ({ ...c, tipo: "", tags: [], notaMin: 0, busca: "" })),
    []
  );

  const abrir = useCallback(
    (obra: Obra) => router.push({ pathname: "/obra/[id]", params: { id: obra.id } }),
    [router]
  );

  const atualizarObra = useCallback(
    async (obraId: string) => {
      if (!userId) return;
      const repo = await obterRepositorio();
      if (typeof repo.porId !== "function") {
        await recarregar();
        return;
      }
      const atualizada = await repo.porId(userId, obraId);
      if (atualizada) {
        setTodas((atuais) => atuais.map((o) => (o.id === atualizada.id ? atualizada : o)));
      }
    },
    [userId, recarregar]
  );

  // ---------- erro dito, e não só registrado ----------
  // A gravação é local e quase nunca falha; quando falhar, a pessoa
  // precisa saber que o toque não ficou (regra 5).
  const comRepo = useCallback(
    async (
      oque: string,
      tarefa: (
        repo: Awaited<ReturnType<typeof obterRepositorio>>
      ) => Promise<AvisoDoLote | null | void>,
      obraId?: string
    ) => {
      if (!userId) return;
      try {
        const novo = await tarefa(await obterRepositorio());
        setAviso(novo ?? null);
        if (obraId) {
          await atualizarObra(obraId);
        } else {
          await recarregar();
        }
      } catch (erro) {
        registrar.erro(`não foi possível salvar ${oque}`, erro);
        setAviso({ texto: `Não foi possível salvar ${oque}. Tente de novo.` });
      }
    },
    [userId, atualizarObra, recarregar]
  );

  // As regras de fim moram no repositório (ADR 0028); aqui só se conta o
  // resultado: chegou ao fim (com desfazer), esbarrou no total, está travada.
  const avancar = useCallback(
    (obra: Obra) => {
      void Haptics.selectionAsync();
      void comRepo(
        "o capítulo",
        async (repo) => {
          const res = await repo.avancar(userId as string, obra.id);
          if (res.mudou) {
            setNovidades((atuais) => {
              if (!(obra.id in atuais)) return atuais;
              const copia = { ...atuais };
              delete copia[obra.id];
              return copia;
            });
          }
          const novo = avisoDoAvanco(obra, res);
          return novo && doAviso(novo, obra.id);
        },
        obra.id
      );
    },
    [comRepo, userId]
  );

  const reler = useCallback(
    (obra: Obra) => {
      void Haptics.selectionAsync();
      void comRepo(
        "o recomeço",
        async (repo) => {
          const { mudanca, volta } = await repo.reler(userId as string, obra.id);
          return doAviso(avisoDoReler(obra, mudanca.releituras, volta), obra.id);
        },
        obra.id
      );
    },
    [comRepo, userId]
  );

  const desfazer = useCallback(
    (voltas: NonNullable<AvisoDoLote["voltas"]>) => {
      void Haptics.selectionAsync();
      void comRepo("o desfazer", async (repo) => {
        await repo.desfazerTodas(userId as string, voltas);
      });
    },
    [comRepo, userId]
  );

  // ---------- o deslize para a esquerda (Passo 16w, ADR 0072) ----------
  // A mesma gravação da barra da seleção, para uma obra só — com as
  // mesmas regras (a obra que acabou os capítulos não troca de status) —,
  // e com o "Desfazer" que o lote não tem.
  const mover = useCallback(
    (obra: Obra, destino: NomeDeStatus) => {
      void Haptics.selectionAsync();
      void comRepo(
        "o status",
        async (repo) =>
          avisoDaMudanca(
            obra,
            STATUS[destino].label,
            await repo.mudarEmLote(userId as string, [obra.id], { status: destino })
          ),
        obra.id
      );
    },
    [comRepo, userId]
  );

  const favoritar = useCallback(
    (obra: Obra) => {
      void Haptics.selectionAsync();
      void comRepo(
        "o favorito",
        async (repo) => {
          await repo.mudarCampos(userId as string, obra.id, { favorite: !obra.favorite });
        },
        obra.id
      );
    },
    [comRepo, userId]
  );

  // ---------- a seleção ----------
  // Segurar um card entra no modo e já marca aquele; o "Selecionar" do
  // cabeçalho entra sem marcar nada — é a porta de quem usa leitor de tela
  // ou não consegue segurar (na web, o `selecionarPrimeira`).
  const segurar = useCallback((obra: Obra) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setSelecionando(true);
    setMarcadas((atuais) => (atuais.includes(obra.id) ? atuais : [...atuais, obra.id]));
  }, []);
  const alternarMarca = useCallback((obra: Obra) => {
    void Haptics.selectionAsync();
    setMarcadas((atuais) =>
      atuais.includes(obra.id) ? atuais.filter((id) => id !== obra.id) : [...atuais, obra.id]
    );
  }, []);
  const sairDaSelecao = useCallback(() => {
    setSelecionando(false);
    setMarcadas([]);
  }, []);

  const abrirPasta = useCallback((serie: string) => setPasta(serie), []);

  // A seleção é limpa ANTES de gravar, como na web: o lote age sobre o que
  // estava marcado no toque.
  const emLote = (oque: string, tarefa: Parameters<typeof comRepo>[1]) => {
    void Haptics.selectionAsync();
    sairDaSelecao();
    void comRepo(oque, tarefa);
  };
  const moverMarcadas = (status: NomeDeStatus) =>
    emLote("o status", async (repo) =>
      avisoDoLote(await repo.mudarEmLote(userId as string, marcadas, { status }))
    );
  const favoritarMarcadas = () =>
    emLote("o favorito", async (repo) =>
      avisoDoLote(await repo.mudarEmLote(userId as string, marcadas, { favorite: true }))
    );
  // Pasta e #tag: a recusa volta para o formulário da barra, que fica aberto;
  // aplicou, sai da seleção e o aviso fala o que houve.
  const organizarMarcadas = (modo: "pasta" | "tag", valor: string): string | null => {
    if (modo === "pasta") {
      const p = pastaDoLote(valor);
      if ("recusa" in p) return p.recusa;
      emLote("a pasta", async (repo) => ({
        texto: avisoDaPasta({
          mudadas: (await repo.pastaEmLote(userId as string, marcadas, p.pasta)).mudadas,
          pasta: p.pasta,
        }),
      }));
      return null;
    }
    const t = tagDoLote(valor, todas);
    if ("recusa" in t) return t.recusa;
    emLote("a tag", async (repo) => ({
      texto: avisoDaTag({
        ...(await repo.etiquetarEmLote(userId as string, marcadas, t.tag)),
        tag: t.tag,
      }),
    }));
    return null;
  };
  const arquivarMarcadas = () =>
    emLote("o arquivo", async (repo) => ({
      texto: avisoDoArquivo(await repo.arquivarEmLote(userId as string, marcadas)),
    }));

  // As contagens do `.tab .count` da web: quantas obras cada aba mostraria,
  // com a mesma regra que a aba usa para filtrar.
  const contagens = useMemo(
    () =>
      Object.fromEntries(
        ABAS.map((a) => [a.id, filtrarObras(todas, { aba: a.id }).length])
      ) as Record<NomeDeAba, number>,
    [todas]
  );
  const filtrosAtivos = contarFiltros({ ...criterios, busca: "" });
  const naoLida = falhou && todas.length === 0;
  const vazio =
    naPasta === null
      ? mensagemDeVazio({ carregando: carregando || naoLida, visiveis, todas, criterios })
      : naPasta.length === 0
        ? PASTA_VAZIA
        : null;
  const total = naPasta === null ? visiveis.length : naPasta.length;

  const colunas =
    modo === "lista"
      ? 1
      : modo === "grade"
        ? 3
        : Math.max(
            1,
            Math.floor(
              (width - espaco.margem * 2 + espaco.apertado) / (LARGURA_DA_LOMBADA + espaco.apertado)
            )
          );
  const larguraDaGrade = Math.floor((width - espaco.margem * 2 - espaco.padrao * 2) / 3);
  const marcadasSet = useMemo(() => new Set(marcadas), [marcadas]);

  const alturaDaGrade = Math.round(larguraDaGrade * 1.5) + 68;
  const getItemLayout = useMemo(() => {
    if (modo === "lombada") {
      const altura = 116;
      const passo = altura + espaco.apertado;
      return (_data: ArrayLike<EntradaDaEstante<Obra>> | null | undefined, index: number) => ({
        length: altura,
        offset: passo * index,
        index,
      });
    }
    if (modo === "grade") {
      const passo = alturaDaGrade + espaco.padrao;
      return (_data: ArrayLike<EntradaDaEstante<Obra>> | null | undefined, index: number) => ({
        length: alturaDaGrade,
        offset: passo * index,
        index,
      });
    }
    return undefined;
  }, [modo, alturaDaGrade]);

  const abrirFiltros = useCallback(() => setFiltrosAbertos(true), []);
  const entrarEmSelecao = useCallback(() => setSelecionando(true), []);
  const fecharPasta = useCallback(() => setPasta(null), []);

  const abaAtiva = criterios.aba ?? "todos";
  const ocultarStatus = naPasta === null && abaAtiva !== "todos" && abaAtiva !== "favoritos";

  const renderItem = useCallback(
    ({ item: entrada }: { item: EntradaDaEstante<Obra> }) => {
      if (entrada.tipo === "pasta") {
        return (
          <ItemPasta
            serie={entrada.serie}
            membros={entrada.membros}
            modo={modo}
            larguraDaGrade={larguraDaGrade}
            aoAbrir={abrirPasta}
          />
        );
      }
      const item = entrada.it;
      return (
        <ItemObra
          obra={item}
          modo={modo}
          larguraDaGrade={larguraDaGrade}
          selecionando={selecionando}
          marcada={marcadasSet.has(item.id)}
          novos={novidades[item.id]}
          ocultarStatus={ocultarStatus}
          aoAbrir={abrir}
          aoAvancar={avancar}
          aoReler={reler}
          aoFavoritar={favoritar}
          aoMover={mover}
          aoSegurar={segurar}
          aoAlternarMarca={alternarMarca}
        />
      );
    },
    [
      modo,
      larguraDaGrade,
      selecionando,
      marcadasSet,
      novidades,
      ocultarStatus,
      abrirPasta,
      abrir,
      avancar,
      reler,
      favoritar,
      mover,
      segurar,
      alternarMarca,
    ]
  );

  return (
    <View style={{ flex: 1, backgroundColor: cor.paper }}>
      <Masthead titulo="Estante" naAba ativa={focada} />
      <FlatList
        key={`${modo}-${colunas}`}
        data={itens}
        numColumns={colunas}
        keyExtractor={(e) => (e.tipo === "pasta" ? `pasta:${e.serie}` : e.it.id)}
        keyboardShouldPersistTaps="handled"
        refreshControl={PUXAR_LIGADO ? <ControleDeAtualizar {...puxar} /> : undefined}
        initialNumToRender={modo === "lombada" ? 60 : 10}
        windowSize={7}
        maxToRenderPerBatch={8}
        getItemLayout={getItemLayout}
        // O "+" de adicionar saiu do canto da lista e foi para o meio da
        // barra de abas (ADR 0062): o fim da lista não guarda mais lugar
        // para ele.
        contentContainerStyle={{
          paddingHorizontal: espaco.margem,
          paddingTop: espaco.apertado,
          paddingBottom: espaco.bloco,
        }}
        columnWrapperStyle={
          colunas > 1 ? { gap: modo === "grade" ? espaco.padrao : espaco.apertado } : undefined
        }
        ItemSeparatorComponent={modo === "lombada" ? SeparadorCurto : SeparadorPadrao}
        ListEmptyComponent={carregando && todas.length === 0 ? <EsqueletoDaEstante /> : undefined}
        ListHeaderComponentStyle={{ marginBottom: espaco.padrao }}
        ListHeaderComponent={
          <CabecalhoDaEstante
            criterios={criterios}
            modo={modo}
            total={total}
            contagens={contagens}
            pasta={pasta}
            selecionando={selecionando}
            carregando={carregando}
            naoLida={naoLida}
            filtrosAtivos={filtrosAtivos}
            vazio={vazio}
            aoMudar={mudar}
            aoLimpar={limpar}
            aoModo={setModo}
            aoAbrirFiltros={abrirFiltros}
            aoSelecionar={entrarEmSelecao}
            aoFecharPasta={fecharPasta}
            aoAdicionar={() => router.push("/obra/nova")}
            aoDescobrir={() => router.push("/descobrir")}
          />
        }
        renderItem={renderItem}
      />
      {/* ---------- o aviso fica embaixo, perto do dedo (Passo 16w, ADR 0072) ----------
          Ele morava no cabeçalho da lista. Com o deslize, o que gera aviso
          acontece em qualquer cartão, e o "Desfazer" lá em cima ficava fora
          da tela de quem estava no meio da estante. Aqui ele fica preso acima
          da barra de abas, e a lista encolhe para ele em vez de ficar por
          baixo. */}
      {aviso ? (
        <View style={{ paddingHorizontal: espaco.margem, paddingVertical: espaco.apertado }}>
          <AvisoComDesfazer
            texto={aviso.texto}
            aoDesfazer={aviso.voltas ? () => desfazer(aviso.voltas ?? []) : undefined}
            aoFechar={() => setAviso(null)}
          />
        </View>
      ) : null}
      {selecionando ? (
        <BarraDeSelecao
          marcadas={marcadas.length}
          aoMudarStatus={moverMarcadas}
          aoFavoritar={favoritarMarcadas}
          aoArquivar={arquivarMarcadas}
          aoOrganizar={organizarMarcadas}
          pastas={nomesDasPastas(todas)}
          aoCancelar={sairDaSelecao}
        />
      ) : null}
      <FiltrosDaEstante
        visivel={filtrosAbertos}
        criterios={criterios}
        tags={tags}
        total={visiveis.length}
        aoMudar={mudar}
        aoLimpar={limpar}
        aoFechar={() => setFiltrosAbertos(false)}
      />
    </View>
  );
}

const SeparadorPadrao = () => <View style={{ height: espaco.padrao }} />;
const SeparadorCurto = () => <View style={{ height: espaco.apertado }} />;

function EsqueletoDaEstante() {
  return (
    <View style={{ gap: espaco.padrao }}>
      <Esqueleto altura={146} arredondamento={raio.grande} />
      <Esqueleto altura={146} arredondamento={raio.grande} />
      <Esqueleto altura={146} arredondamento={raio.grande} />
    </View>
  );
}

const ItemPasta = memo(function ItemPasta({
  serie,
  membros,
  modo,
  larguraDaGrade,
  aoAbrir,
}: {
  serie: string;
  membros: Obra[];
  modo: Modo;
  larguraDaGrade: number;
  aoAbrir: (serie: string) => void;
}) {
  const onAbrir = useCallback(() => aoAbrir(serie), [aoAbrir, serie]);
  return modo === "grade" ? (
    <PastaDeGrade serie={serie} membros={membros} largura={larguraDaGrade} aoAbrir={onAbrir} />
  ) : (
    <CartaoDePasta serie={serie} membros={membros} aoAbrir={onAbrir} />
  );
});

const ItemObra = memo(function ItemObra({
  obra,
  modo,
  larguraDaGrade,
  selecionando,
  marcada,
  novos,
  ocultarStatus,
  aoAbrir,
  aoAvancar,
  aoReler,
  aoFavoritar,
  aoMover,
  aoSegurar,
  aoAlternarMarca,
}: {
  obra: Obra;
  modo: Modo;
  larguraDaGrade: number;
  selecionando: boolean;
  marcada: boolean;
  novos?: number;
  ocultarStatus: boolean;
  aoAbrir: (obra: Obra) => void;
  aoAvancar: (obra: Obra) => void;
  aoReler: (obra: Obra) => void;
  aoFavoritar: (obra: Obra) => void;
  aoMover: (obra: Obra, destino: NomeDeStatus) => void;
  aoSegurar: (obra: Obra) => void;
  aoAlternarMarca: (obra: Obra) => void;
}) {
  const { cor } = useTema();
  const onAbrir = useCallback(() => aoAbrir(obra), [aoAbrir, obra]);
  const onAvancar = useCallback(() => aoAvancar(obra), [aoAvancar, obra]);
  const onReler = useCallback(() => aoReler(obra), [aoReler, obra]);
  const onFavoritar = useCallback(() => aoFavoritar(obra), [aoFavoritar, obra]);
  const onSegurar = useCallback(() => aoSegurar(obra), [aoSegurar, obra]);
  const onAlternarMarca = useCallback(() => aoAlternarMarca(obra), [aoAlternarMarca, obra]);

  const destino = modo === "lista" && !selecionando ? destinoPelaEsquerda(obra) : null;
  const podeAvancar = modo === "lista" && !selecionando && avancaPelaDireita(obra);

  const direita = useMemo(
    () =>
      podeAvancar
        ? {
            rotulo: `+1 ${tipoDe(obra).unidade}`,
            fundo: cor.ink,
            tinta: cor.paper,
            aoSoltar: onAvancar,
          }
        : null,
    [podeAvancar, obra, cor.ink, cor.paper, onAvancar]
  );

  const esquerda = useMemo(
    () =>
      destino
        ? {
            rotulo: STATUS[destino].label,
            fundo: cor[tokensDeStatus[destino].cor],
            tinta: cor.sobreStatus,
            aoSoltar: () => aoMover(obra, destino),
          }
        : null,
    [destino, cor, aoMover, obra]
  );

  const acaoAcessivel = useMemo(
    () =>
      destino
        ? {
            rotulo: `Mover para ${STATUS[destino].label}`,
            aoAcionar: () => aoMover(obra, destino),
          }
        : undefined,
    [destino, aoMover, obra]
  );

  if (modo === "lista" && !selecionando) {
    return (
      <Deslizavel testID={`deslize-${obra.id}`} direita={direita} esquerda={esquerda}>
        <CartaoDaObra
          obra={obra}
          aoAbrir={onAbrir}
          aoAvancar={onAvancar}
          aoReler={onReler}
          aoFavoritar={onFavoritar}
          aoSegurar={onSegurar}
          novos={novos}
          acaoAcessivel={acaoAcessivel}
          ocultarStatus={ocultarStatus}
        />
      </Deslizavel>
    );
  }

  const cartao =
    modo === "lista" ? (
      <CartaoDaObra
        obra={obra}
        aoAbrir={onAbrir}
        aoAvancar={onAvancar}
        aoReler={onReler}
        aoFavoritar={onFavoritar}
        aoSegurar={onSegurar}
        novos={novos}
        ocultarStatus={ocultarStatus}
        marcacao={selecionando ? marcada : undefined}
      />
    ) : modo === "grade" ? (
      <CartaoDeGrade
        obra={obra}
        largura={larguraDaGrade}
        aoAbrir={onAbrir}
        aoFavoritar={onFavoritar}
        aoSegurar={onSegurar}
        marcacao={selecionando ? marcada : undefined}
      />
    ) : (
      <Lombada
        obra={obra}
        aoAbrir={onAbrir}
        aoSegurar={onSegurar}
        marcacao={selecionando ? marcada : undefined}
      />
    );

  return selecionando ? (
    <Marcavel nome={obra.name} marcada={marcada} aoAlternar={onAlternarMarca}>
      {cartao}
    </Marcavel>
  ) : (
    cartao
  );
});

// ---------- o cabeçalho da lista ----------
// Um componente de verdade, passado como ELEMENTO: uma função anônima no
// `ListHeaderComponent` seria um componente novo a cada renderização, e o
// campo de busca perderia o foco a cada letra digitada.
// ---------- as peças da barra (Passo 16b, ADR 0057) ----------
// O botão quadrado do site (`.icon-btn`): borda de tinta e o ícone no meio.
function BotaoQuadrado({
  rotulo,
  aoTocar,
  ativo = false,
  children,
}: {
  rotulo: string;
  aoTocar: () => void;
  ativo?: boolean;
  children: React.ReactNode;
}) {
  const { cor } = useTema();
  return (
    <Pressable
      onPress={aoTocar}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: borda.padrao,
        borderColor: ativo ? cor.red : cor.ink,
        borderRadius: raio.medio,
        backgroundColor: ativo ? tom(cor.red, 0.14) : pressed ? cor.surface2 : cor.surface,
      })}
    >
      {children}
    </Pressable>
  );
}

// A aba com a contagem dentro (o `.tab` com `.count` da web). Ativa, ela
// ganha a cor do status; Todos e Favoritos ficam na tinta, com a letra no
// papel, como no site — o vermelho ali não dizia nada (ADR 0058). O nome
// vai em caixa alta, peso 800, como o `.tab` do site (Passo 16x, ADR
// 0073); a caixa alta é só desenho, e o leitor de tela lê o nome como foi
// escrito. A sombra dura do `.tab.active` não veio: no app ela marca o que
// registra leitura (ADR 0064). A borda na tinta fica nos dois estados
// (ADR 0066, ADR 0070): sem ela, a aba apagada seria só um texto solto.
// O nome continua sendo só o da aba; a contagem vai no valor, que o
// leitor de tela lê depois do nome.
function ChipDeAba({
  rotulo,
  contagem,
  ativo,
  corAtiva,
  aoTocar,
}: {
  rotulo: string;
  contagem: number;
  ativo: boolean;
  corAtiva: string | null;
  aoTocar: () => void;
}) {
  const { cor } = useTema();
  const { width } = useWindowDimensions();
  const estreito = width < 360;
  const fundo = ativo ? (corAtiva ?? cor.ink) : cor.surface;
  const tinta = ativo ? (corAtiva ? cor.sobreStatus : cor.paper) : cor.ink;
  return (
    <Pressable
      onPress={aoTocar}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      accessibilityState={{ selected: ativo }}
      accessibilityValue={{ text: `${contagem} ${contagem === 1 ? "obra" : "obras"}` }}
      hitSlop={{ top: 4, bottom: 4 }}
      style={{
        minHeight: 40,
        flexDirection: "row",
        alignItems: "center",
        gap: estreito ? 5 : 7,
        paddingHorizontal: estreito ? 10 : 14,
        borderRadius: raio.pequeno,
        borderWidth: borda.padrao,
        borderColor: cor.ink,
        backgroundColor: fundo,
      }}
    >
      <Text
        style={{
          fontFamily: familias.corpoExtrabold,
          fontSize: 12.5,
          letterSpacing: estreito ? 0 : 0.4,
          textTransform: "uppercase",
          color: tinta,
        }}
      >
        {rotulo}
      </Text>
      {/* A contagem é o `.count` do site: apagada, um tom acima do
          cartão; acesa, a superfície com a tinta, que se lê sobre
          qualquer uma das cores do status. */}
      <View
        style={{
          minWidth: 22,
          paddingHorizontal: 6,
          borderRadius: raio.pequeno,
          backgroundColor: ativo ? cor.surface : cor.surface2,
        }}
      >
        <Text
          style={{
            fontFamily: familias.corpoBold,
            fontSize: 11,
            lineHeight: 18,
            textAlign: "center",
            color: cor.ink,
          }}
        >
          {contagem}
        </Text>
      </View>
    </Pressable>
  );
}

function CabecalhoDaEstante({
  criterios,
  modo,
  total,
  contagens,
  pasta,
  selecionando,
  carregando,
  naoLida,
  filtrosAtivos,
  vazio,
  aoMudar,
  aoLimpar,
  aoModo,
  aoAbrirFiltros,
  aoSelecionar,
  aoFecharPasta,
  aoAdicionar,
  aoDescobrir,
}: {
  criterios: Criterios;
  modo: Modo;
  total: number;
  contagens: Record<NomeDeAba, number>;
  pasta: string | null;
  selecionando: boolean;
  carregando: boolean;
  naoLida: boolean;
  filtrosAtivos: number;
  vazio: Vazio | null;
  aoMudar: (mudanca: MudancaDeFiltro & { aba?: NomeDeAba; busca?: string }) => void;
  aoLimpar: () => void;
  aoModo: (modo: Modo) => void;
  aoAbrirFiltros: () => void;
  aoSelecionar: () => void;
  aoFecharPasta: () => void;
  aoAdicionar: () => void;
  aoDescobrir: () => void;
}) {
  const { cor } = useTema();
  const aba = criterios.aba ?? "todos";
  const acoesDoVazio: Record<AcaoDoVazio["tipo"], () => void> = {
    adicionar: aoAdicionar,
    descobrir: aoDescobrir,
    limpar: aoLimpar,
    todas: () => aoMudar({ aba: "todos" }),
    sairDoArquivo: () => aoMudar({ mostrarArquivadas: false }),
    sairDaPasta: aoFecharPasta,
  };
  const caixaVazia = vazio ? (
    <CaixaVazia
      titulo={vazio.titulo}
      texto={vazio.texto}
      rosto={vazio.rosto}
      acao={
        vazio.acao
          ? {
              rotulo: vazio.acao.rotulo,
              principal: vazio.acao.tipo === "adicionar",
              aoTocar: acoesDoVazio[vazio.acao.tipo],
            }
          : undefined
      }
      outraAcao={
        vazio.outraAcao
          ? { rotulo: vazio.outraAcao.rotulo, aoTocar: acoesDoVazio[vazio.outraAcao.tipo] }
          : undefined
      }
    />
  ) : null;
  const tipo = criterios.tipo ?? "";
  const tagsAtivas = criterios.tags ?? [];
  const notaMin = criterios.notaMin ?? 0;

  const botaoSelecionar =
    !selecionando && total > 0 ? (
      <BotaoQuadrado rotulo="Selecionar várias obras" aoTocar={aoSelecionar}>
        <IconeSelecionar tamanho={20} />
      </BotaoQuadrado>
    ) : null;

  const proximo = proximoModo(modo);
  const IconeAtual = modo === "lista" ? IconeLista : modo === "grade" ? IconeGrade : IconeLombadas;
  const botaoModo = (
    <BotaoQuadrado
      rotulo={`Ver em ${rotuloDoModo(proximo).toLowerCase()}, agora em ${rotuloDoModo(modo).toLowerCase()}`}
      aoTocar={() => aoModo(proximo)}
    >
      <IconeAtual tamanho={20} cor={cor.ink} />
    </BotaoQuadrado>
  );
  const buscando = (criterios.busca ?? "").trim().length > 0 || filtrosAtivos > 0;
  const contagem =
    carregando || naoLida || buscando ? (
      <Text
        numberOfLines={1}
        style={{ fontFamily: familias.corpo, fontSize: 14, color: cor.muted }}
      >
        {carregando
          ? "Carregando…"
          : naoLida
            ? "Estante não lida"
            : `${total} ${total === 1 ? "obra encontrada" : "obras encontradas"}`}
      </Text>
    ) : null;

  const modos = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}>
      {botaoModo}
      {botaoSelecionar}
    </View>
  );

  // ---------- dentro da pasta ----------
  // Busca, abas e filtros somem: a pasta mostra a coleção inteira, e um
  // filtro que não filtra nada seria mentira na tela.
  if (pasta !== null) {
    return (
      <View style={{ gap: espaco.padrao }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}>
          <Chip
            rotulo="← Voltar"
            rotuloAcessivel="Fechar a pasta"
            ativo={false}
            aoTocar={aoFecharPasta}
          />
          <IconePasta tamanho={18} />
          <Text
            accessibilityRole="header"
            numberOfLines={2}
            style={{ flex: 1, fontFamily: familias.corpoBold, fontSize: 17, color: cor.ink }}
          >
            {pasta}
          </Text>
          <Text style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.muted }}>
            {total} {total === 1 ? "obra" : "obras"}
          </Text>
        </View>
        {modos}
        {caixaVazia}
      </View>
    );
  }

  return (
    <View style={{ gap: espaco.padrao }}>
      <BannerAssistindo />
      <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}>
        <View
          style={{
            flex: 1,
            flexDirection: "row",
            alignItems: "center",
            gap: espaco.apertado,
            minHeight: 48,
            borderWidth: borda.padrao,
            borderColor: cor.ink,
            borderRadius: raio.medio,
            paddingLeft: 14,
            paddingRight: (criterios.busca ?? "").length > 0 ? 0 : espaco.padrao,
            backgroundColor: cor.surface,
          }}
        >
          <IconeBusca tamanho={18} cor={cor.muted} />
          <TextInput
            value={criterios.busca ?? ""}
            onChangeText={(busca) => aoMudar({ busca })}
            placeholder="Buscar por nome, #tag ou pasta…"
            placeholderTextColor={cor.muted}
            accessibilityLabel="Buscar na estante"
            autoCorrect={false}
            style={{
              flex: 1,
              minWidth: 0,
              fontFamily: familias.corpo,
              fontSize: tipografia.corpo.tamanho,
              color: cor.ink,
              paddingVertical: espaco.apertado,
              minHeight: 44,
            }}
          />
          {(criterios.busca ?? "").length > 0 ? (
            <Pressable
              onPress={() => aoMudar({ busca: "" })}
              accessibilityRole="button"
              accessibilityLabel="Limpar busca"
              style={{
                width: 44,
                height: 44,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ fontFamily: familias.corpoBold, fontSize: 16, color: cor.muted }}>
                ✕
              </Text>
            </Pressable>
          ) : null}
        </View>
        <BotaoQuadrado
          rotulo={filtrosAtivos > 0 ? `Filtros, ${filtrosAtivos} ativos` : "Filtros e ordenação"}
          aoTocar={aoAbrirFiltros}
          ativo={filtrosAtivos > 0}
        >
          <IconeEtiqueta tamanho={20} cor={filtrosAtivos > 0 ? cor.red : cor.ink} />
          {filtrosAtivos > 0 ? (
            <Text
              style={{
                position: "absolute",
                top: 2,
                right: 4,
                fontFamily: familias.corpoBold,
                fontSize: 11,
                color: cor.red,
              }}
            >
              {filtrosAtivos}
            </Text>
          ) : null}
        </BotaoQuadrado>
        {botaoSelecionar}
      </View>

      {contagem}
      {/* As abas numa fileira que corre de lado, como a `.tabs` da web: em
          duas linhas, elas empurravam a primeira obra para o meio da tela. */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flex: 1, marginLeft: -espaco.margem }}
          contentContainerStyle={{
            paddingLeft: espaco.margem,
            paddingRight: espaco.apertado,
            gap: espaco.apertado,
          }}
        >
          {ABAS.map((a) => (
            <ChipDeAba
              key={a.id}
              rotulo={a.label}
              contagem={contagens[a.id] ?? 0}
              ativo={a.id === aba}
              corAtiva={
                a.id === "todos" || a.id === "favoritos" ? null : cor[tokensDeStatus[a.id].cor]
              }
              aoTocar={() => {
                void Haptics.selectionAsync();
                aoMudar({ aba: a.id });
              }}
            />
          ))}
        </ScrollView>
        {botaoModo}
      </View>

      {/* Os filtros ativos ficam à vista, cada um com o próprio "tirar" —
          o mesmo papel da Tagbar da web. */}
      {filtrosAtivos > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.respiro }}>
          {tipo ? (
            <Chip
              rotulo={`✕ ${TIPOS[tipo as NomeDeTipo]?.label ?? tipo}`}
              rotuloAcessivel={`Tirar o filtro de tipo ${TIPOS[tipo as NomeDeTipo]?.label ?? tipo}`}
              ativo
              aoTocar={() => aoMudar({ tipo: "" })}
            />
          ) : null}
          {tagsAtivas.map((t) => (
            <Chip
              key={t}
              rotulo={`✕ #${t}`}
              rotuloAcessivel={`Tirar o filtro da tag ${t}`}
              ativo
              aoTocar={() => aoMudar({ tags: tagsAtivas.filter((x) => x !== t) })}
            />
          ))}
          {notaMin > 0 ? (
            <Chip
              rotulo={`✕ ★ ${notaMin}+`}
              rotuloAcessivel={`Tirar o filtro de nota ${notaMin} ou mais`}
              ativo
              aoTocar={() => aoMudar({ notaMin: 0 })}
            />
          ) : null}
          <Chip rotulo="Limpar" ativo={false} aoTocar={aoLimpar} />
        </View>
      ) : null}

      {criterios.mostrarArquivadas ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: espaco.apertado,
            backgroundColor: cor.surface2,
            borderRadius: raio.pequeno,
            padding: espaco.apertado,
          }}
        >
          <Text style={{ flex: 1, fontFamily: familias.corpoBold, fontSize: 13, color: cor.ink }}>
            Vendo o arquivo
          </Text>
          <Chip
            rotulo="Voltar à estante"
            ativo={false}
            aoTocar={() => aoMudar({ mostrarArquivadas: false })}
          />
        </View>
      ) : null}

      {caixaVazia}
    </View>
  );
}
