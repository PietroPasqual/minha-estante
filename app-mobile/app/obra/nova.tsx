import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";

import { BotoesDeImagem, SEM_PERMISSAO_DA_CAMERA } from "@/componentes/BotoesDeImagem";
import { Capa } from "@/componentes/Capa";
import { EscolherCapa } from "@/componentes/EscolherCapa";
import { Estrelas } from "@/componentes/Estrelas";
import { IconeBusca, IconeTipo } from "@/componentes/Icones";
import { Cartao } from "@/componentes/Cartao";
import { Chip } from "@/componentes/FiltrosDaEstante";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useUserId } from "@/dados/useUserId";
import { useTema } from "@/design/tema";
import {
  borda,
  espaco,
  familias,
  raio,
  status as tokensDeStatus,
  tipografia,
} from "@/design/tokens";
import { chaveDeGenero } from "@/nucleo/generos";
import { interpretarTotal } from "@/nucleo/historico";
import { conferirCapa, lerTags, type Recusa } from "@/nucleo/limites";
import {
  DETALHES_VAZIOS,
  acrescentarTag,
  fraseDaBusca,
  lerDetalhes,
  pastasDaEstante,
  tagsDaEstante,
  quantosDetalhes,
  type DetalhesDaNovaObra,
} from "@/nucleo/novaObra";
import { ehPublicacao, PUB, type Publicacao } from "@/nucleo/publicacao";
import {
  NOMES_DE_TIPO,
  ORDEM_DOS_STATUS,
  STATUS,
  TIPOS,
  TIPO_PADRAO,
  type NomeDeStatus,
  type NomeDeTipo,
} from "@/nucleo/tipos";
import type { Faixa } from "@/nucleo/volumes";
import type { SugestaoComNota } from "@/nucleo/catalogo/mesclar";
import { local } from "@/dados/local";
import { indiceDaEstante } from "@/nucleo/vinculo";
import {
  chaveDoRascunho,
  lerRascunho,
  paraGuardar,
  rascunhoMudou,
  type DadosDoRascunho,
} from "@/nucleo/rascunhoObra";
import { obterRepositorio } from "@/recursos/estante/contexto";
import type { Obra } from "@/recursos/estante/repositorio";
import { MINIMO_DE_LETRAS, buscarSugestoesComAviso } from "@/recursos/catalogo/buscar";
import { completarObra } from "@/recursos/catalogo/completar";
import { ambienteDaContagem, ambienteDoCatalogo } from "@/recursos/catalogo/contexto";
import { fonteDaDescoberta } from "@/recursos/descobrir/contexto";
import { vincular } from "@/recursos/descobrir/servico";
import { criarVinculoDaEscolha } from "@/recursos/descobrir/vinculoDaEscolha";
import { clienteDeFotos } from "@/recursos/perfil/contexto";
import { enviarCapaDaObra } from "@/recursos/perfil/fotos";
import { escolherImagem, type Origem } from "@/recursos/perfil/seletor";
import { registrar } from "@/seguranca/logger";

// A web abre o formulário com o capítulo em 1, e não em 0: quem está
// cadastrando uma obra quase sempre já leu o primeiro. O porte não inventa
// uma escolha diferente.
const CAPITULO_INICIAL = "1";

const ALTURA_DO_CAMPO = 48;

// A pausa que separa "ainda digitando" de "terminei": o `ATRASO` do
// `lib/buscaCache.js` do site. "berserk" seriam sete consultas sem ela.
const ATRASO_DAS_SUGESTOES = 600;

// Só para mostrar: quem decide o que vale é o `lerTags`, na hora de salvar.
const previaDasTags = (texto: string) => [
  ...new Set(
    texto
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean)
  ),
];

export default function NovaObra() {
  const { cor } = useTema();
  const router = useRouter();
  const userId = useUserId();
  const params = useLocalSearchParams<{
    nome?: string;
    tipo?: string;
    status?: string;
    capitulo?: string;
  }>();

  const nomeInicial =
    typeof params.nome === "string" && params.nome.trim() !== "" ? params.nome.trim() : null;
  const tipoInicial =
    typeof params.tipo === "string" && (NOMES_DE_TIPO as readonly string[]).includes(params.tipo)
      ? (params.tipo as NomeDeTipo)
      : null;
  const statusInicial =
    typeof params.status === "string" &&
    (ORDEM_DOS_STATUS as readonly string[]).includes(params.status)
      ? (params.status as NomeDeStatus)
      : null;
  const capituloInicial =
    typeof params.capitulo === "string" && /^[1-9]\d{0,4}$/.test(params.capitulo.trim())
      ? params.capitulo.trim()
      : null;
  const veioPrePreenchido = useRef(
    nomeInicial !== null ||
      tipoInicial !== null ||
      statusInicial !== null ||
      capituloInicial !== null
  );

  const [tipo, setTipo] = useState<NomeDeTipo>(() => tipoInicial ?? TIPO_PADRAO);
  const [nome, setNome] = useState(() => nomeInicial ?? "");
  const [capitulo, setCapitulo] = useState(() => capituloInicial ?? CAPITULO_INICIAL);
  const [total, setTotal] = useState("");
  const [status, setStatus] = useState<NomeDeStatus>(() => statusInicial ?? "lendo");
  const [tags, setTags] = useState("");
  // As tags das outras obras, para oferecer as que já existem (Passo 16r).
  const [daEstante, setDaEstante] = useState<Obra[]>([]);
  // A capa é um dos detalhes: a sugestão do catálogo a preenche, e quem
  // tem o endereço o cola lá (Passo 16o).
  const [detalhes, setDetalhes] = useState<DetalhesDaNovaObra>(DETALHES_VAZIOS);
  const [anotacao, setAnotacao] = useState("");
  const [anotacaoPublica, setAnotacaoPublica] = useState(false);
  const [detalhesAbertos, setDetalhesAbertos] = useState(false);
  const [recusa, setRecusa] = useState<Recusa | null>(null);
  const [salvando, setSalvando] = useState(false);
  // O vínculo com o catálogo da sugestão escolhida (ADR 0031): sai na
  // frente e não é esperado.
  const [vinculo] = useState(() =>
    criarVinculoDaEscolha((sugestao, t) => vincular(fonteDaDescoberta(), sugestao, t))
  );
  const [sugestoes, setSugestoes] = useState<SugestaoComNota[] | null>(null);
  // "o catálogo não respondeu", que não é "não achei" (como no site)
  const [buscaFalhou, setBuscaFalhou] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const [completando, setCompletando] = useState(false);
  const [pubCatalogo, setPubCatalogo] = useState<Publicacao | null>(null);
  const [temporadasCatalogo, setTemporadasCatalogo] = useState<Faixa[]>([]);
  const [generosCatalogo, setGenerosCatalogo] = useState<string[]>([]);
  const [infoCatalogo, setInfoCatalogo] = useState<{
    ano: number | null;
    sinopse: string | null;
    aprox: boolean;
  }>({ ano: null, sinopse: null, aprox: false });
  const [enviandoCapa, setEnviandoCapa] = useState(false);
  const [avisoDaCapa, setAvisoDaCapa] = useState<string | null>(null);
  // Uma busca por vez, com trava por referência (ADR 0041 e 0050).
  const emBusca = useRef(false);
  const pedido = useRef(0);
  const escolhaAtual = useRef(0);
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);
  const jaEscolhido = useRef<{ nome: string; tipo: NomeDeTipo } | null>(null);
  const totalRef = useRef(total);
  // O total que a última escolha do catálogo escreveu (Passo 16ac).
  const totalDoCatalogo = useRef<string | null>(null);
  const capaRef = useRef(detalhes.capa);
  useEffect(() => {
    totalRef.current = total;
  }, [total]);
  useEffect(() => {
    capaRef.current = detalhes.capa;
  }, [detalhes.capa]);

  useEffect(() => {
    if (!userId) return;
    let vivo = true;
    void obterRepositorio()
      .then((repo) => repo.todas(userId))
      .then((obras) => {
        if (vivo) setDaEstante(obras);
      })
      .catch((erro: unknown) => registrar.aviso("as tags da estante não vieram", erro));
    return () => {
      vivo = false;
    };
  }, [userId]);
  const oferecidas = tagsDaEstante(daEstante, tags);
  const pastasOferecidas = pastasDaEstante(daEstante, detalhes.pasta);

  const escolherStatus = (novoStatus: NomeDeStatus) => {
    void Haptics.selectionAsync();
    setStatus(novoStatus);
    if (novoStatus !== "finalizado") return;
    const fim = interpretarTotal(total);
    if (!fim || fim <= 0) return;
    const atual = Number(capitulo.trim().replace(",", ".")) || 0;
    if (atual < fim) setCapitulo(String(fim));
  };

  const trocarCapa = async (origem: Origem) => {
    if (!userId || enviandoCapa) return;
    setAvisoDaCapa(null);
    setEnviandoCapa(true);
    try {
      const e = await escolherImagem(origem, [2, 3]);
      if (e.estado === "cancelada") return;
      if (e.estado === "sem-permissao") {
        setAvisoDaCapa(SEM_PERMISSAO_DA_CAMERA);
        return;
      }
      const r = await enviarCapaDaObra(clienteDeFotos(), userId, e.imagem);
      if (r.estado === "erro") setAvisoDaCapa(r.mensagem);
      else mudarDetalhe({ capa: r.url ?? "" });
    } catch (erro) {
      registrar.aviso("não deu para enviar a capa", erro);
      setAvisoDaCapa("Não foi possível enviar a capa. Tente de novo.");
    } finally {
      setEnviandoCapa(false);
    }
  };

  // ---------- o rascunho: o que se digitou não se perde ----------
  // Volta ao reabrir (gesto de voltar sem querer, app morto em segundo plano) e
  // sai quando a obra é salva ou a pessoa descarta. `concluido` impede o
  // salvamento de gravar o rascunho de novo depois de a obra já ter entrado.
  // Se a tela abriu com parâmetros explícitos (ex.: "Adicionar à estante" em
  // /assistindo), usa os parâmetros sem apagar o rascunho salvo de outra obra.
  const [rascunhoVoltou, setRascunhoVoltou] = useState(false);
  const [rascunhoLido, setRascunhoLido] = useState(false);
  const concluido = useRef(false);
  useEffect(() => {
    if (!userId || veioPrePreenchido.current) return;
    let vivo = true;
    void local
      .ler(chaveDoRascunho(userId))
      .then((bruto) => {
        if (!vivo) return;
        const r = lerRascunho(bruto);
        if (r) {
          jaEscolhido.current = { nome: r.nome, tipo: r.tipo };
          setTipo(r.tipo);
          setNome(r.nome);
          setCapitulo(r.capitulo);
          setTotal(r.total);
          setStatus(r.status);
          setTags(r.tags);
          setDetalhes(r.detalhes);
          setAnotacao(r.anotacao);
          setAnotacaoPublica(r.anotacaoPublica);
          setRascunhoVoltou(true);
        }
      })
      .catch((erro: unknown) => registrar.aviso("o rascunho da obra não foi lido", erro))
      .finally(() => {
        if (vivo) setRascunhoLido(true);
      });
    return () => {
      vivo = false;
    };
  }, [userId]);
  const dadosDoRascunho: DadosDoRascunho = {
    tipo,
    nome,
    capitulo,
    total,
    status,
    tags,
    detalhes,
    anotacao,
    anotacaoPublica,
  };
  const textoDoRascunho = JSON.stringify(dadosDoRascunho);
  // Só depois de ler o que havia: gravar o formulário vazio por cima do
  // rascunho antes de ele ser lido o apagaria.
  useEffect(() => {
    if (!userId || !rascunhoLido || concluido.current) return undefined;
    const dados = JSON.parse(textoDoRascunho) as DadosDoRascunho;
    const t = setTimeout(() => {
      if (concluido.current) return;
      const gravar = rascunhoMudou(dados)
        ? local.gravar(chaveDoRascunho(userId), paraGuardar(dados))
        : local.apagar(chaveDoRascunho(userId));
      void gravar.catch((erro: unknown) => registrar.aviso("o rascunho não foi guardado", erro));
    }, 400);
    return () => clearTimeout(t);
  }, [userId, rascunhoLido, textoDoRascunho]);
  const limparCatalogo = () => {
    escolhaAtual.current++;
    setCompletando(false);
    setPubCatalogo(null);
    setTemporadasCatalogo([]);
    setGenerosCatalogo([]);
    setInfoCatalogo({ ano: null, sinopse: null, aprox: false });
  };

  const descartarRascunho = () => {
    if (!userId) return;
    concluido.current = true;
    void local.apagar(chaveDoRascunho(userId)).catch(() => undefined);
    setTipo(TIPO_PADRAO);
    setNome("");
    setCapitulo(CAPITULO_INICIAL);
    setTotal("");
    setStatus("lendo");
    setTags("");
    setDetalhes(DETALHES_VAZIOS);
    setAnotacao("");
    setAnotacaoPublica(false);
    setRascunhoVoltou(false);
    esquecerBusca();
    limparCatalogo();
    concluido.current = false;
  };

  // ---------- a obra já está na estante? ----------
  // Mesma pergunta do catálogo (`obraDaMidia`): o nome conta junto do TIPO, que
  // são duas obras o mangá e o anime de "Vinland Saga". Não bloqueia (a pessoa
  // pode querer as duas), mas avisa antes de duplicar.
  const indice = useMemo(() => indiceDaEstante(daEstante), [daEstante]);
  const repetida = nome.trim() ? indice.obraDe({ titulo: nome, tipo }) : null;

  const unidade = TIPOS[tipo];
  const capa = detalhes.capa.trim() && !conferirCapa(detalhes.capa) ? detalhes.capa.trim() : null;
  const mudarDetalhe = (parte: Partial<DetalhesDaNovaObra>) => {
    setDetalhes((d) => ({ ...d, ...parte }));
    setRecusa(null);
  };
  const podeBuscar = nome.trim().length >= MINIMO_DE_LETRAS;

  // ---------- as sugestões chegam enquanto se digita, como no site ----------
  // Antes a busca era só um toque, e quem digitava o nome e ia direto em
  // "Adicionar" salvava a obra sem capa: a capa só vem de escolher uma
  // sugestão. O site nunca teve esse buraco porque a lista aparece sozinha
  // (`useSugestoes`, na web). As regras são as de lá: três letras, 600ms
  // parado, a resposta velha não cobre a nova, e o nome que a pessoa
  // ACABOU de escolher não pergunta de novo. O "Buscar" continua: é o
  // atalho de quem não quer esperar.
  //
  // `pedido` numera as consultas: só a última escreve na tela.
  const consultar = async (oNome: string, oTipo: NomeDeTipo) => {
    const meu = ++pedido.current;
    emBusca.current = true;
    setBuscando(true);
    setSugestoes(null);
    setBuscaFalhou(false);
    try {
      const r = await buscarSugestoesComAviso(oNome, oTipo, await ambienteDoCatalogo());
      if (meu === pedido.current) {
        setSugestoes(r.lista);
        setBuscaFalhou(r.falhou);
      }
    } catch (erro) {
      registrar.aviso("a busca no catálogo não respondeu", erro);
      if (meu === pedido.current) {
        setSugestoes([]);
        setBuscaFalhou(true);
      }
    } finally {
      if (meu === pedido.current) {
        emBusca.current = false;
        setBuscando(false);
      }
    }
  };

  // O nome ou o tipo mudou: a pergunta em curso deixou de valer.
  const esquecerBusca = () => {
    pedido.current++;
    if (relogio.current) clearTimeout(relogio.current);
    emBusca.current = false;
    setBuscando(false);
    setSugestoes(null);
  };

  useEffect(() => {
    if (nome.trim().length < MINIMO_DE_LETRAS) return undefined;
    const escolha = jaEscolhido.current;
    if (escolha && escolha.nome === nome && escolha.tipo === tipo) return undefined;
    const t = setTimeout(() => void consultar(nome, tipo), ATRASO_DAS_SUGESTOES);
    relogio.current = t;
    return () => clearTimeout(t);
  }, [nome, tipo]);

  // Uma busca por vez no botão (ADR 0050); tocar adianta a que esperava.
  const buscar = () => {
    if (emBusca.current || !podeBuscar) return;
    if (relogio.current) clearTimeout(relogio.current);
    void consultar(nome, tipo);
  };

  // Completa contagem, temporadas, situação de publicação e gêneros quando a
  // sugestão veio sem eles (caso típico do TMDB para séries/doramas/filmes e
  // de mangás em andamento no MangaDex — mesma regra do ObraForm.jsx na web).
  const completarContagem = async (titulo: string, oTipo: NomeDeTipo, minhaVez: number) => {
    if (typeof ambienteDaContagem !== "function") return;
    setCompletando(true);
    try {
      const r = await completarObra(titulo, oTipo, ambienteDaContagem());
      if (escolhaAtual.current !== minhaVez || r.estado !== "achou") return;
      const v = r.valor;
      if (v.total > 0 && totalRef.current.trim() === "") {
        const novo = String(Math.min(99999, v.total));
        setTotal(novo);
        totalDoCatalogo.current = novo;
      }
      if (v.pub && ehPublicacao(v.pub)) setPubCatalogo(v.pub);
      if (TIPOS[oTipo].temporadas && v.temporadas.length > 0) {
        setTemporadasCatalogo(v.temporadas);
      }
      if (v.generos.length > 0) {
        setGenerosCatalogo((atuais) => [...new Set([...atuais, ...v.generos])]);
      }
      if (v.capa && !capaRef.current.trim()) {
        mudarDetalhe({ capa: v.capa });
      }
      if (v.aprox) {
        setInfoCatalogo((prev) => ({ ...prev, aprox: true }));
      }
    } catch (erro) {
      registrar.aviso("não foi possível completar os detalhes da obra", erro);
    } finally {
      if (escolhaAtual.current === minhaVez) setCompletando(false);
    }
  };

  // Escolher preenche o que a fonte sabe e NÃO apaga o que a pessoa já
  // digitou: um total que ela mesma escreveu vale mais que o do catálogo.
  // Mas o total que a escolha ANTERIOR pôs não é da pessoa: trocar de
  // sugestão troca ele também, senão os 201 capítulos de uma obra ficavam
  // na seguinte (Passo 16ac). `totalDoCatalogo` guarda o que a última
  // escolha escreveu (declarado junto do `totalRef`); se o campo ainda tem
  // isso, a pessoa não mexeu.
  const escolher = (s: SugestaoComNota) => {
    void Haptics.selectionAsync();
    const minhaVez = ++escolhaAtual.current;
    // O título escolhido entra no campo, e o campo pede sugestões: sem
    // isto a mesma lista voltaria 600ms depois.
    jaEscolhido.current = { nome: s.titulo, tipo };
    setNome(s.titulo);
    if (s.capa) mudarDetalhe({ capa: s.capa });
    const doCatalogo = total.trim() === "" || total === totalDoCatalogo.current;
    if (doCatalogo) {
      const novo = s.total > 0 ? String(s.total) : "";
      setTotal(novo);
      totalDoCatalogo.current = novo || null;
    }
    const pubInicial = s.pub && ehPublicacao(s.pub) ? s.pub : null;
    const generosIniciais = Array.isArray(s.generos) ? s.generos.filter(Boolean) : [];
    setPubCatalogo(pubInicial);
    setTemporadasCatalogo([]);
    setGenerosCatalogo(generosIniciais);
    setInfoCatalogo({
      ano: typeof s.ano === "number" ? s.ano : null,
      sinopse: typeof s.sinopse === "string" && s.sinopse.trim() ? s.sinopse.trim() : null,
      aprox: false,
    });
    setSugestoes(null);
    setRecusa(null);
    void vinculo.escolher(s, tipo);

    const precisaCompletar =
      !(s.total > 0) ||
      (TIPOS[tipo].temporadas && generosIniciais.length === 0) ||
      (tipo === "filme" && generosIniciais.length === 0);
    if (precisaCompletar) {
      void completarContagem(s.titulo, tipo, minhaVez);
    }
  };

  // ---------- salvar não espera a rede ----------
  // A gravação é local e entra na fila; a tela fecha assim que o aparelho
  // confirmou. Um "salvando…" que dependesse do servidor faria a pessoa
  // esperar por algo que já aconteceu — e travaria sem rede, que é
  // justamente quando ela mais precisa anotar o capítulo.
  const salvar = async () => {
    if (!userId || salvando) return;
    setSalvando(true);
    setRecusa(null);
    const lidos = lerDetalhes(detalhes, { comTemporada: unidade.temporadas });
    if (lidos.recusa) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setDetalhesAbertos(true);
      setRecusa(lidos.recusa);
      setSalvando(false);
      return;
    }
    try {
      const repo = await obterRepositorio();
      const obra = await repo.adicionar(userId, {
        name: nome,
        tipo,
        status,
        chapter: Number(capitulo.trim().replace(",", ".")) || 0,
        lastChapter: interpretarTotal(total),
        tags: lerTags(tags),
        coverUrl: lidos.capa,
        midiaId: vinculo.midiaId,
      });
      // Os detalhes vão pela mesma porta das edições, com a obra já no
      // aparelho. Já conferidos acima: falhar aqui é o banco, e a obra
      // entrou, então a tela fecha do mesmo jeito (o resto se edita no
      // detalhe) em vez de convidar a salvar de novo e duplicar.
      const camposExtras = {
        ...lidos.campos,
        ...(pubCatalogo ? { pubStatus: pubCatalogo } : {}),
        ...(unidade.temporadas && temporadasCatalogo.length > 0
          ? { volumes: temporadasCatalogo }
          : {}),
      };
      try {
        if (Object.keys(camposExtras).length > 0) {
          await repo.mudarCampos(userId, obra.id, camposExtras);
        }
        if (anotacao.trim()) await repo.mudarNota(userId, obra.id, anotacao, anotacaoPublica);
      } catch (erro) {
        registrar.erro("a obra entrou, mas os detalhes não", erro);
      }
      concluido.current = true;
      if (!veioPrePreenchido.current) {
        void local.apagar(chaveDoRascunho(userId)).catch(() => undefined);
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } catch (erro) {
      const dele = erro as { campo?: Recusa["campo"]; message?: string };
      if (dele.campo) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        setRecusa({ campo: dele.campo, motivo: dele.message ?? "Não deu para salvar." });
      } else {
        registrar.erro("não foi possível adicionar a obra", erro);
        setRecusa({ campo: "nome", motivo: "Não deu para salvar. Tente de novo." });
      }
      setSalvando(false);
    }
  };

  return (
    <Tela
      titulo="Nova obra"
      contentContainerStyle={{ paddingBottom: espaco.bloco }}
      rodape={
        <>
          <Pressable
            onPress={() => void salvar()}
            disabled={salvando}
            accessibilityRole="button"
            accessibilityState={{ disabled: salvando }}
            style={{
              minHeight: 48,
              justifyContent: "center",
              alignItems: "center",
              borderRadius: raio.medio,
              backgroundColor: salvando ? cor.disabledBg : cor.red,
            }}
          >
            <Text
              style={{
                fontFamily: familias.corpoBold,
                fontSize: 16,
                color: salvando ? cor.muted : cor.sobreRed,
              }}
            >
              {salvando ? "Salvando…" : repetida ? "Adicionar mesmo assim" : "Adicionar à estante"}
            </Text>
          </Pressable>

          <Text
            style={{
              fontSize: tipografia.meta.tamanho,
              color: cor.muted,
              lineHeight: 18,
              textAlign: "center",
            }}
          >
            Salva no aparelho na hora. Sobe sozinho quando houver rede.
          </Text>
        </>
      }
    >
      {rascunhoVoltou ? (
        <View
          accessibilityRole="alert"
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: espaco.padrao,
            padding: espaco.padrao,
            borderWidth: borda.padrao,
            borderColor: cor.ink,
            borderRadius: raio.medio,
            backgroundColor: cor.surface,
          }}
        >
          <Text style={{ flex: 1, fontSize: tipografia.meta.tamanho, color: cor.ink }}>
            Voltei o que você tinha começado.
          </Text>
          <Pressable
            onPress={descartarRascunho}
            accessibilityRole="button"
            accessibilityLabel="Descartar o rascunho e começar do zero"
            style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: espaco.apertado }}
          >
            <Text style={{ fontFamily: familias.corpoBold, fontSize: 13, color: cor.red }}>
              Começar do zero
            </Text>
          </Pressable>
        </View>
      ) : null}

      <TituloDeSecao>O que é</TituloDeSecao>
      {/* ---------- em grade (Passo 16n, ADR 0068) ----------
          Soltos, os chips quebravam a linha onde calhava e cada fileira
          tinha uma largura. Em duas colunas, a escolha se lê de relance. */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
        {NOMES_DE_TIPO.map((nomeDoTipo) => (
          <Chip
            grade
            key={nomeDoTipo}
            rotulo={TIPOS[nomeDoTipo].label}
            icone={(tinta) => <IconeTipo tipo={nomeDoTipo} tamanho={16} cor={tinta} />}
            ativo={tipo === nomeDoTipo}
            aoTocar={() => {
              void Haptics.selectionAsync();
              if (nomeDoTipo !== tipo) {
                vinculo.esquecer();
                // a lista era do catálogo do tipo antigo
                esquecerBusca();
                limparCatalogo();
              }
              setTipo(nomeDoTipo);
            }}
          />
        ))}
      </View>

      <TituloDeSecao>Nome</TituloDeSecao>
      {/* O botão tem a altura exata do campo: lado a lado, os dois são uma
          peça só (Passo 16n). */}
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: espaco.apertado }}>
        <View style={{ flex: 1 }}>
          <Campo
            valor={nome}
            aoMudar={(t) => {
              setNome(t);
              esquecerBusca();
              if (recusa?.campo === "nome") setRecusa(null);
            }}
            rotulo="Nome da obra"
            dica="Ex.: Solo Leveling"
            erro={recusa?.campo === "nome" ? recusa.motivo : null}
            autoFocus
          />
        </View>
        <Pressable
          onPress={buscar}
          disabled={buscando || !podeBuscar}
          accessibilityRole="button"
          accessibilityLabel="Buscar no catálogo"
          accessibilityState={{ disabled: buscando || !podeBuscar, busy: buscando }}
          style={{
            height: ALTURA_DO_CAMPO,
            flexDirection: "row",
            gap: 6,
            paddingHorizontal: espaco.padrao,
            justifyContent: "center",
            alignItems: "center",
            borderWidth: borda.padrao,
            borderColor: podeBuscar ? cor.red : cor.ink,
            borderRadius: raio.medio,
            backgroundColor: podeBuscar ? cor.red : cor.disabledBg,
          }}
        >
          {buscando ? (
            <ActivityIndicator color={podeBuscar ? cor.sobreRed : cor.ink} />
          ) : (
            <>
              <IconeBusca tamanho={16} cor={podeBuscar ? cor.sobreRed : cor.muted} />
              <Text
                style={{
                  fontFamily: familias.corpoBold,
                  fontSize: 14,
                  color: podeBuscar ? cor.sobreRed : cor.muted,
                }}
              >
                Buscar
              </Text>
            </>
          )}
        </Pressable>
      </View>

      {(() => {
        const totalNum = interpretarTotal(total);
        const resumoPartes = [
          infoCatalogo.ano ? String(infoCatalogo.ano) : null,
          totalNum && totalNum > 0
            ? `${infoCatalogo.aprox ? "~" : ""}${totalNum} ${unidade.unidade}`
            : null,
          temporadasCatalogo.length > 0
            ? `${temporadasCatalogo.length} ${temporadasCatalogo.length === 1 ? "temporada" : "temporadas"}`
            : null,
          pubCatalogo ? PUB[pubCatalogo].label : null,
        ].filter(Boolean);
        const temResumo = resumoPartes.length > 0;
        if (!capa && !completando && !temResumo && !infoCatalogo.sinopse) return null;
        return (
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: espaco.padrao }}>
            {capa ? <Capa url={capa} nome={nome} largura={44} altura={62} /> : null}
            <View style={{ flex: 1, gap: 4, justifyContent: "center", minHeight: capa ? 62 : 0 }}>
              {completando ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <ActivityIndicator size="small" color={cor.muted} />
                  <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
                    Procurando episódios e detalhes…
                  </Text>
                </View>
              ) : temResumo ? (
                <Text
                  style={{
                    fontFamily: familias.corpoBold,
                    fontSize: tipografia.meta.tamanho,
                    color: cor.ink,
                  }}
                >
                  {resumoPartes.join(" · ")}
                </Text>
              ) : capa ? (
                <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
                  Capa da obra.
                </Text>
              ) : null}
              {infoCatalogo.sinopse ? (
                <Text
                  numberOfLines={2}
                  style={{
                    fontSize: tipografia.meta.tamanho,
                    lineHeight: 17,
                    color: cor.muted,
                  }}
                >
                  {infoCatalogo.sinopse}
                </Text>
              ) : null}
            </View>
            {capa ? (
              <Pressable
                onPress={() => mudarDetalhe({ capa: "" })}
                accessibilityRole="button"
                accessibilityLabel="Tirar a capa"
                style={{
                  minHeight: 44,
                  justifyContent: "center",
                  paddingHorizontal: espaco.apertado,
                }}
              >
                <Text style={{ fontFamily: familias.corpoBold, fontSize: 13, color: cor.red }}>
                  Tirar
                </Text>
              </Pressable>
            ) : null}
          </View>
        );
      })()}

      {repetida ? (
        <View
          accessibilityRole="alert"
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: espaco.padrao,
            padding: espaco.padrao,
            borderWidth: borda.padrao,
            borderColor: cor.red,
            borderRadius: raio.medio,
            backgroundColor: cor.surface,
          }}
        >
          <Text style={{ flex: 1, fontSize: tipografia.meta.tamanho, color: cor.ink }}>
            Essa obra já está na sua estante: “{repetida.name}”.
          </Text>
          <Pressable
            onPress={() => router.push({ pathname: "/obra/[id]", params: { id: repetida.id } })}
            accessibilityRole="button"
            accessibilityLabel={`Abrir ${repetida.name}`}
            style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: espaco.apertado }}
          >
            <Text style={{ fontFamily: familias.corpoBold, fontSize: 13, color: cor.red }}>
              Abrir
            </Text>
          </Pressable>
        </View>
      ) : null}

      {sugestoes !== null ? (
        <Sugestoes
          lista={sugestoes}
          tipo={tipo}
          nome={nome.trim()}
          falhou={buscaFalhou}
          aoEscolher={escolher}
        />
      ) : null}

      <TituloDeSecao>Progresso</TituloDeSecao>
      {/* Lado a lado, e não um embaixo do outro com o campo na ponta: era
          uma caixa alta para dois números (Passo 16n). */}
      <View style={{ flexDirection: "row", gap: espaco.apertado }}>
        <Linha
          rotulo={`${unidade.unidadeLonga} atual`}
          valor={capitulo}
          aoMudar={(t) => {
            setCapitulo(t);
            if (recusa?.campo === "capitulo") setRecusa(null);
          }}
          erro={recusa?.campo === "capitulo" ? recusa.motivo : null}
        />
        <Linha
          rotulo={unidade.rotuloTotal}
          valor={total}
          aoMudar={(t) => {
            setTotal(t);
            if (recusa?.campo === "capituloFinal") setRecusa(null);
          }}
          dica="—"
          erro={recusa?.campo === "capituloFinal" ? recusa.motivo : null}
        />
      </View>

      <TituloDeSecao>Status</TituloDeSecao>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
        {ORDEM_DOS_STATUS.map((nomeDoStatus) => (
          <Chip
            grade
            key={nomeDoStatus}
            rotulo={nomeDoStatus === "lendo" ? unidade.verbo : STATUS[nomeDoStatus].label}
            ativo={status === nomeDoStatus}
            corAtiva={cor[tokensDeStatus[nomeDoStatus].cor]}
            aoTocar={() => escolherStatus(nomeDoStatus)}
          />
        ))}
      </View>

      <TituloDeSecao>Tags</TituloDeSecao>
      <Campo
        valor={tags}
        aoMudar={(t) => {
          setTags(t);
          if (recusa?.campo === "tags") setRecusa(null);
        }}
        rotulo="Tags, separadas por vírgula"
        dica="ação, fantasia"
        erro={recusa?.campo === "tags" ? recusa.motivo : null}
      />
      {(() => {
        const jaTem = new Set(previaDasTags(tags).map(chaveDeGenero));
        const generosOferecidos = generosCatalogo.filter((g) => !jaTem.has(chaveDeGenero(g)));
        if (generosOferecidos.length === 0) return null;
        return (
          <View style={{ gap: espaco.respiro, marginTop: -espaco.apertado }}>
            <Text style={{ fontFamily: familias.corpoBold, fontSize: 13, color: cor.muted }}>
              Do catálogo
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {generosOferecidos.map((g) => (
                <Chip
                  key={g}
                  rotulo={`+ ${g}`}
                  ativo={false}
                  aoTocar={() => {
                    void Haptics.selectionAsync();
                    setTags((atual) => acrescentarTag(atual, g));
                    if (recusa?.campo === "tags") setRecusa(null);
                  }}
                />
              ))}
            </View>
          </View>
        );
      })()}
      {oferecidas.length > 0 ? (
        <View style={{ gap: espaco.respiro, marginTop: -espaco.apertado }}>
          <Text style={{ fontFamily: familias.corpoBold, fontSize: 13, color: cor.muted }}>
            Suas tags
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {oferecidas.map((t) => (
              <Chip
                key={t}
                rotulo={`+ ${t}`}
                ativo={false}
                aoTocar={() => {
                  void Haptics.selectionAsync();
                  setTags((atual) => acrescentarTag(atual, t));
                  if (recusa?.campo === "tags") setRecusa(null);
                }}
              />
            ))}
          </View>
        </View>
      ) : null}
      {/* A prévia: o que a vírgula separou, como vai aparecer na obra. */}
      {previaDasTags(tags).length > 0 ? (
        <View
          accessible
          accessibilityLabel={`Tags: ${previaDasTags(tags).join(", ")}`}
          style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: -espaco.apertado }}
        >
          {previaDasTags(tags).map((t) => (
            <Text
              key={t}
              style={{
                fontFamily: familias.corpoBold,
                fontSize: 12,
                color: cor.ink,
                backgroundColor: cor.surface2,
                borderRadius: raio.pequeno,
                paddingHorizontal: 10,
                paddingVertical: 4,
                overflow: "hidden",
              }}
            >
              #{t}
            </Text>
          ))}
        </View>
      ) : null}

      {/* ---------- mais detalhes (Passo 16o, ADR 0069) ----------
          O que o "Adicionar" da web também pede. Fechado por padrão: para a
          maioria, nome e capítulo bastam; aberto, nada fica para depois. */}
      <Pressable
        onPress={() => setDetalhesAbertos((a) => !a)}
        accessibilityRole="button"
        accessibilityState={{ expanded: detalhesAbertos }}
        accessibilityLabel="Mais detalhes"
        style={{
          minHeight: 48,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          marginTop: espaco.padrao,
          borderTopWidth: borda.padrao,
          borderColor: cor.linha,
          paddingTop: espaco.padrao,
        }}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: familias.corpoBold, fontSize: 16, color: cor.ink }}>
            Mais detalhes
          </Text>
          <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
            {quantosDetalhes(detalhes, anotacao) > 0
              ? `${quantosDetalhes(detalhes, anotacao)} preenchido${quantosDetalhes(detalhes, anotacao) === 1 ? "" : "s"}`
              : "Favorito, nota, pasta, link, capa, anotação"}
          </Text>
        </View>
        <Text style={{ fontFamily: familias.corpoBold, fontSize: 20, color: cor.ink }}>
          {detalhesAbertos ? "−" : "+"}
        </Text>
      </Pressable>

      {detalhesAbertos ? (
        <>
          <TituloDeSecao>Nota</TituloDeSecao>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              flexWrap: "wrap",
              gap: espaco.padrao,
            }}
          >
            <Estrelas
              nota={detalhes.nota}
              aoMudar={(nota) => {
                void Haptics.selectionAsync();
                mudarDetalhe({ nota });
              }}
            />
            <Chip
              rotulo={detalhes.favorito ? "★ Favorita" : "☆ Favoritar"}
              ativo={detalhes.favorito}
              corAtiva={cor.gold}
              tintaAtiva={cor.sobreGold}
              aoTocar={() => {
                void Haptics.selectionAsync();
                mudarDetalhe({ favorito: !detalhes.favorito });
              }}
            />
          </View>

          <TituloDeSecao>Onde fica</TituloDeSecao>
          <Campo
            valor={detalhes.pasta}
            aoMudar={(pasta) => mudarDetalhe({ pasta })}
            rotulo="Pasta"
            dica="Ex.: Universo Marvel"
            mostrarRotulo
            erro={recusa?.campo === "pasta" ? recusa.motivo : null}
          />
          {pastasOferecidas.length > 0 ? (
            <View style={{ gap: espaco.respiro, marginTop: -espaco.apertado }}>
              <Text style={{ fontFamily: familias.corpoBold, fontSize: 13, color: cor.muted }}>
                Suas pastas
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {pastasOferecidas.map((p) => (
                  <Chip
                    key={p}
                    rotulo={p}
                    ativo={false}
                    aoTocar={() => {
                      void Haptics.selectionAsync();
                      mudarDetalhe({ pasta: p });
                    }}
                  />
                ))}
              </View>
            </View>
          ) : null}
          <Campo
            valor={detalhes.link}
            aoMudar={(link) => mudarDetalhe({ link })}
            rotulo="Link de onde você acompanha"
            dica="https://…"
            mostrarRotulo
            erro={recusa?.campo === "link" ? recusa.motivo : null}
          />
          <Campo
            valor={detalhes.capa}
            aoMudar={(c) => mudarDetalhe({ capa: c })}
            rotulo="Endereço da capa"
            dica="https://…"
            mostrarRotulo
            erro={recusa?.campo === "capa" ? recusa.motivo : null}
          />
          <BotoesDeImagem
            desligado={enviandoCapa}
            rotuloDaGaleria={enviandoCapa ? "Enviando…" : "Escolher da galeria"}
            aoEscolher={(o) => void trocarCapa(o)}
          />
          <EscolherCapa
            nome={nome}
            tipo={tipo}
            atual={detalhes.capa.trim()}
            aoEscolher={(url) => mudarDetalhe({ capa: url })}
          />
          {avisoDaCapa ? (
            <Text style={{ fontSize: 13, color: cor.red }} accessibilityRole="alert">
              {avisoDaCapa}
            </Text>
          ) : null}

          <TituloDeSecao>Situação da obra</TituloDeSecao>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
            {(Object.keys(PUB) as Publicacao[]).map((p) => (
              <Chip
                key={p}
                rotulo={PUB[p].label}
                ativo={pubCatalogo === p}
                aoTocar={() => {
                  void Haptics.selectionAsync();
                  setPubCatalogo((atual) => (atual === p ? null : p));
                }}
              />
            ))}
          </View>

          <TituloDeSecao>Começo</TituloDeSecao>
          <View style={{ flexDirection: "row", gap: espaco.apertado }}>
            <Linha
              rotulo={`${unidade.unidadeLonga} inicial`}
              valor={detalhes.capituloInicial}
              aoMudar={(capituloInicial) => mudarDetalhe({ capituloInicial })}
              dica="—"
              erro={recusa?.campo === "capituloInicial" ? recusa.motivo : null}
            />
            {unidade.temporadas ? (
              <View style={{ gap: espaco.respiro }}>
                <Linha
                  rotulo="Temporada"
                  valor={detalhes.temporada}
                  aoMudar={(temporada) => mudarDetalhe({ temporada })}
                  dica="—"
                  erro={recusa?.campo === "temporada" ? recusa.motivo : null}
                />
                <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
                  Só se esta entrada for uma temporada fixa — deixe vazio para acompanhar todas
                  juntas.
                </Text>
                {temporadasCatalogo.length > 1 && detalhes.temporada.trim() ? (
                  <Text
                    accessibilityRole="alert"
                    style={{ fontSize: tipografia.meta.tamanho, color: cor.red }}
                  >
                    O catálogo trouxe {temporadasCatalogo.length} temporadas. Deixe vazio para
                    acompanhar todas juntas.
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>

          <TituloDeSecao>Anotação</TituloDeSecao>
          <TextInput
            value={anotacao}
            onChangeText={setAnotacao}
            placeholder="Só sua, a não ser que você mostre"
            placeholderTextColor={cor.muted}
            accessibilityLabel="Anotação"
            multiline
            style={{
              minHeight: 96,
              textAlignVertical: "top",
              borderWidth: borda.padrao,
              borderColor: cor.ink,
              borderRadius: raio.medio,
              backgroundColor: cor.surface,
              padding: espaco.padrao,
              fontFamily: familias.corpo,
              fontSize: tipografia.corpo.tamanho,
              color: cor.ink,
            }}
          />
          {anotacao.trim() ? (
            <Chip
              rotulo={anotacaoPublica ? "Aparece no meu perfil" : "Só eu vejo"}
              ativo={anotacaoPublica}
              aoTocar={() => setAnotacaoPublica((p) => !p)}
            />
          ) : null}
        </>
      ) : null}
    </Tela>
  );
}

// ---------- o erro fica colado no campo, e não num alerta ----------
// Um alerta some ao ser fechado e leva junto a informação de ONDE está o
// problema. A borda vermelha e a frase embaixo ficam até a pessoa corrigir.
function Campo({
  valor,
  aoMudar,
  rotulo,
  dica,
  erro,
  autoFocus,
  mostrarRotulo = false,
}: {
  valor: string;
  aoMudar: (t: string) => void;
  rotulo: string;
  dica?: string;
  erro: string | null;
  autoFocus?: boolean;
  // O rótulo à vista: sem ele, o campo preenchido não diz o que é (o
  // "Clássicos" sozinho pode ser pasta ou tag). O Nome e as Tags já têm
  // o título da seção em cima.
  mostrarRotulo?: boolean;
}) {
  const { cor } = useTema();

  return (
    <View style={{ gap: espaco.respiro }}>
      {mostrarRotulo ? (
        <Text style={{ fontFamily: familias.corpoBold, fontSize: 13, color: cor.muted }}>
          {rotulo}
        </Text>
      ) : null}
      <TextInput
        value={valor}
        onChangeText={aoMudar}
        placeholder={dica}
        placeholderTextColor={cor.muted}
        accessibilityLabel={rotulo}
        autoFocus={autoFocus}
        style={{
          height: ALTURA_DO_CAMPO,
          borderWidth: erro ? borda.enfase : borda.padrao,
          borderColor: erro ? cor.red : cor.ink,
          borderRadius: raio.medio,
          backgroundColor: cor.surface,
          paddingHorizontal: espaco.padrao,
          fontFamily: familias.corpo,
          fontSize: tipografia.corpo.tamanho,
          color: cor.ink,
        }}
      />
      {erro ? (
        <Text
          accessibilityRole="alert"
          style={{ fontSize: tipografia.meta.tamanho, color: cor.red }}
        >
          {erro}
        </Text>
      ) : null}
    </View>
  );
}

function Linha({
  rotulo,
  valor,
  aoMudar,
  dica,
  erro,
}: {
  rotulo: string;
  valor: string;
  aoMudar: (t: string) => void;
  dica?: string;
  erro: string | null;
}) {
  const { cor } = useTema();

  return (
    <View style={{ flex: 1, gap: 6 }}>
      <Text
        numberOfLines={1}
        style={{ fontFamily: familias.corpoBold, fontSize: 13, color: cor.muted }}
      >
        {rotulo}
      </Text>
      <TextInput
        value={valor}
        onChangeText={aoMudar}
        keyboardType="numeric"
        placeholder={dica}
        placeholderTextColor={cor.muted}
        accessibilityLabel={rotulo}
        style={{
          height: ALTURA_DO_CAMPO,
          textAlign: "center",
          borderWidth: erro ? borda.enfase : borda.padrao,
          borderColor: erro ? cor.red : cor.ink,
          borderRadius: raio.medio,
          backgroundColor: cor.surface,
          fontFamily: familias.contador,
          fontSize: 16,
          color: cor.ink,
        }}
      />
      {erro ? (
        <Text
          accessibilityRole="alert"
          style={{ fontSize: tipografia.meta.tamanho, color: cor.red }}
        >
          {erro}
        </Text>
      ) : null}
    </View>
  );
}

// A frase da lista vazia mora no `fraseDaBusca` (nucleo/novaObra).
function Sugestoes({
  lista,
  tipo,
  nome,
  falhou,
  aoEscolher,
}: {
  lista: SugestaoComNota[];
  tipo: NomeDeTipo;
  nome: string;
  falhou: boolean;
  aoEscolher: (s: SugestaoComNota) => void;
}) {
  const { cor } = useTema();

  if (lista.length === 0) {
    return (
      <Text
        accessibilityLiveRegion="polite"
        style={{ fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 }}
      >
        {fraseDaBusca(tipo, nome, falhou)}
      </Text>
    );
  }

  return (
    <View style={{ gap: espaco.apertado }}>
      {lista.map((s) => {
        const meta = [
          s.ano,
          s.total > 0 ? `${s.total} ${TIPOS[tipo].unidade}` : null,
          s.pub && ehPublicacao(s.pub) ? PUB[s.pub].label : null,
          ...(Array.isArray(s.generos) ? s.generos.slice(0, 2) : []),
        ]
          .filter(Boolean)
          .join(" · ");
        return (
          <Cartao key={s.id}>
            <Pressable
              onPress={() => aoEscolher(s)}
              accessibilityRole="button"
              accessibilityLabel={`Usar ${s.titulo}${s.ano ? `, de ${s.ano}` : ""}`}
              style={{
                flexDirection: "row",
                alignItems: "flex-start",
                gap: espaco.padrao,
                padding: espaco.apertado,
              }}
            >
              <Capa url={s.capa} nome={s.titulo} largura={40} altura={56} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text
                  numberOfLines={2}
                  style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink }}
                >
                  {s.titulo}
                </Text>
                <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
                  {meta || "sem detalhes"}
                </Text>
                {s.sinopse ? (
                  <Text
                    numberOfLines={2}
                    style={{ fontSize: 13, lineHeight: 18, color: cor.muted }}
                  >
                    {s.sinopse}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          </Cartao>
        );
      })}
    </View>
  );
}
