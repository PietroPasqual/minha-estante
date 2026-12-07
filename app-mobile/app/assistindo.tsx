import { Stack } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Pressable, Text, TextInput, View } from "react-native";

import { AvisoComDesfazer } from "@/componentes/AvisoComDesfazer";
import { Cartao } from "@/componentes/Cartao";
import { BotaoDeAcao } from "@/componentes/Formulario";
import { IconeTV } from "@/componentes/Icones";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { local } from "@/dados/local";
import { useUserId } from "@/dados/useUserId";
import { useTema } from "@/design/tema";
import { tom } from "@/design/tom";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import {
  interpretar,
  NOME_DO_STREAMING,
  relogio,
  rotuloDoEpisodio,
  type Assistindo,
  type Estado,
  type SessaoBruta,
  type Streaming,
} from "@/nucleo/assistindo";
import {
  candidatosDoEpisodio,
  casarComEstante,
  chaveDoEpisodio,
  episodioSemSerie,
  gravacaoDe,
  resolverEpisodio,
  type Casamento,
  type Certeza,
  type EpisodioSemSerie,
  type EstadoDaProcura,
  type Gravacao,
  type OQueTocou,
  type Resolucao,
} from "@/nucleo/casarComEstante";
import { normalizar } from "@/nucleo/tipos";
import {
  acompanhar,
  contagemDe,
  LIMITES_PADRAO,
  type Acompanhamento,
  type Contagem,
  type EpisodioVisto,
} from "@/nucleo/episodioAssistido";
import {
  abrirAjustesDeAcesso,
  disponivel,
  lerSessoes,
  observarSessoes,
  temAcesso,
} from "@/recursos/assistindo/nativo";
import { fonteDeEpisodios } from "@/recursos/assistindo/contexto";
import { lembrar, lerLembradas, procurarPeloEpisodio } from "@/recursos/assistindo/peloEpisodio";
import { avisoDoAvanco } from "@/recursos/estante/avisoDoAvanco";
import { ouvirEstante } from "@/recursos/estante/avisos";
import { obterRepositorio } from "@/recursos/estante/contexto";
import type { Obra, Volta } from "@/recursos/estante/repositorio";
import { registrar } from "@/seguranca/logger";

// ---------- O que está passando (ADR 0076) ----------
// Um cartão por streaming tocando: o episódio, onde ele está e quanto falta
// para contar como assistido. Os dados crus do app ficam atrás de um toque,
// para conferir o que cada streaming publica. Nada vai para a estante sem
// um toque: quando o que toca casa com uma obra, o cartão oferece "Marcar",
// que grava pelo mesmo caminho do + (ou leva o filme a Finalizado), e o
// aviso que sai dali tem "Desfazer".
export default function AssistindoAgora() {
  const { cor } = useTema();
  const [acesso, setAcesso] = useState(temAcesso);
  // A primeira leitura já no estado inicial; depois, só por evento.
  const [sessoes, setSessoes] = useState<SessaoBruta[]>(() => (temAcesso() ? lerSessoes() : []));
  const acompanhamentoAtual = useRef<Acompanhamento>({});
  const [acompanhamento, setAcompanhamento] = useState<Acompanhamento>({});
  const [vistos, setVistos] = useState<EpisodioVisto[]>([]);

  // A estante: o casamento diz em que obra o que está tocando cai.
  const userId = useUserId();
  const [obras, setObras] = useState<Obra[]>([]);
  const lerEstante = useCallback(() => {
    if (!userId) return;
    obterRepositorio()
      .then((repo) => repo.todas(userId))
      .then(setObras)
      .catch((erro: unknown) => registrar.erro("não foi possível ler a estante", erro));
  }, [userId]);
  useEffect(() => {
    if (!userId) return;
    lerEstante();
    return ouvirEstante((dono) => {
      if (dono === userId) lerEstante();
    });
  }, [userId, lerEstante]);

  // ---------- o episódio sem a série (Netflix, Crunchyroll) ----------
  // O app não diz a série: a procura confere o título do episódio no
  // catálogo, contra as séries que a pessoa está vendo. Nada achado, o
  // cartão pergunta, e a resposta fica guardada para o app (ADR 0076).
  const [lembradas, setLembradas] = useState<Partial<Record<Streaming, string[]>> | null>(null);
  const [procuras, setProcuras] = useState<Record<string, EstadoDaProcura>>({});
  const [escolhas, setEscolhas] = useState<Record<string, string>>({});
  const procuradas = useRef(new Set<string>());
  useEffect(() => {
    if (!userId) return;
    let vivo = true;
    const streamings = Object.keys(NOME_DO_STREAMING) as Streaming[];
    void Promise.all(streamings.map((s) => lerLembradas(local, userId, s))).then((listas) => {
      if (vivo) setLembradas(Object.fromEntries(streamings.map((s, i) => [s, listas[i]])));
    });
    return () => {
      vivo = false;
    };
  }, [userId]);

  const procurar = useCallback(
    (a: OQueTocou) => {
      const chave = chaveDoEpisodio(a);
      const procurado = episodioSemSerie(a);
      if (!chave || !procurado || procuradas.current.has(chave)) return;
      if (lembradas === null || obras.length === 0) return;
      if (casarComEstante(a, obras).situacao !== "sem-nome") return;
      procuradas.current.add(chave);
      const candidatos = candidatosDoEpisodio(procurado, obras, lembradas[a.streaming] ?? []);
      // Sem resposta ainda é "procurando" (o `resolverEpisodio` lê assim):
      // só a resposta entra no estado.
      procurarPeloEpisodio(procurado, candidatos, fonteDeEpisodios())
        .then((r) =>
          r.tipo === "achou"
            ? {
                tipo: "achou" as const,
                obraId: r.obra.id,
                temporada: r.temporada,
                episodio: r.episodio,
              }
            : r
        )
        .catch((erro: unknown): EstadoDaProcura => {
          registrar.aviso("não deu para procurar o episódio no catálogo", erro);
          return { tipo: "nenhuma", refutadas: [] };
        })
        .then((estado) => setProcuras((p) => ({ ...p, [chave]: estado })));
    },
    [lembradas, obras]
  );

  const resolver = (a: OQueTocou): Resolucao<Obra> => {
    const chave = chaveDoEpisodio(a);
    return resolverEpisodio(a, obras, {
      procura: chave ? procuras[chave] : undefined,
      escolhida: chave ? escolhas[chave] : undefined,
      lembradas: lembradas?.[a.streaming],
    });
  };

  const escolher = (a: OQueTocou, obraId: string) => {
    const chave = chaveDoEpisodio(a);
    if (!chave || !userId) return;
    setEscolhas((e) => ({ ...e, [chave]: obraId }));
    lembrar(local, userId, a.streaming, obraId)
      .then((lista) => setLembradas((l) => ({ ...l, [a.streaming]: lista })))
      .catch((erro: unknown) => registrar.aviso("não deu para guardar a escolha", erro));
  };

  // ---------- marcar na estante (passo 2) ----------
  // O episódio anda pelo `avancar` do + — as mesmas regras de fim, e a
  // leitura entra na meta da semana. Desfazer anda de volta pelo mesmo
  // caminho (o − desconta da semana). Se o avanço finalizou a obra, ou se
  // foi um filme, desfazer volta a obra EXATAMENTE ao que era antes.
  const [aviso, setAviso] = useState<{ texto: string; desfazer?: () => Promise<void> } | null>(
    null
  );
  const [gravando, setGravando] = useState(false);

  const marcar = async (g: Gravacao) => {
    const obra = obras.find((o) => o.id === g.obraId);
    if (!userId || !obra || gravando) return;
    const antes: Volta = {
      status: obra.status,
      chapter: obra.chapter,
      finalizacoes: obra.finalizacoes,
    };
    setGravando(true);
    try {
      const repo = await obterRepositorio();
      if (g.tipo === "finalizar") {
        await repo.mudarCampos(userId, obra.id, { status: "finalizado" });
        setAviso({
          texto: `"${obra.name}" ficou como visto.`,
          desfazer: () => repo.desfazer(userId, obra.id, antes),
        });
      } else {
        const r = await repo.avancar(userId, obra.id, g.quanto);
        const andou = r.capitulo - obra.chapter;
        if (!r.mudou) {
          setAviso({ texto: avisoDoAvanco(obra, r)?.texto ?? "Nada mudou na estante." });
        } else if (r.fim) {
          setAviso({
            texto: `🏁 "${obra.name}" chegou ao fim no ep. ${r.capitulo}.`,
            desfazer: () => repo.desfazer(userId, obra.id, antes),
          });
        } else {
          setAviso({
            texto: `"${obra.name}" foi para o ep. ${r.capitulo}.`,
            desfazer: async () => {
              await repo.avancar(userId, obra.id, -andou);
            },
          });
        }
      }
    } catch (erro) {
      registrar.erro("não foi possível marcar na estante", erro);
      const motivo = erro instanceof Error && "campo" in erro ? erro.message : null;
      setAviso({ texto: motivo ?? "Não foi possível marcar na estante. Tente de novo." });
    } finally {
      setGravando(false);
      lerEstante();
    }
  };

  const desfazer = async () => {
    if (!aviso?.desfazer) return;
    try {
      await aviso.desfazer();
      setAviso(null);
    } catch (erro) {
      registrar.erro("não foi possível desfazer", erro);
      setAviso({ texto: "Não foi possível desfazer. Tente de novo." });
    } finally {
      lerEstante();
    }
  };

  const reler = useCallback(() => {
    const ok = temAcesso();
    const lidas = ok ? lerSessoes() : [];
    setAcesso(ok);
    setSessoes(lidas);
    const leituras = lidas.map(interpretar).filter((a) => a !== null);
    const r = acompanhar(acompanhamentoAtual.current, leituras, Date.now());
    acompanhamentoAtual.current = r.acompanhamento;
    setAcompanhamento(r.acompanhamento);
    if (r.vistos.length > 0) setVistos((v) => [...r.vistos, ...v]);
  }, []);

  // Relê ao voltar dos Ajustes (onde o acesso é concedido) e a cada mudança
  // que o sistema avisa. Com algo tocando, relê a cada segundo para a
  // posição andar na tela.
  useEffect(() => {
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
    if (!tocando) return;
    const id = setInterval(reler, 1000);
    return () => clearInterval(id);
  }, [tocando, reler]);

  const fraco = {
    fontFamily: familias.corpo,
    fontSize: tipografia.meta.tamanho,
    lineHeight: tipografia.meta.entrelinha,
    color: cor.muted,
  };
  const forte = {
    fontFamily: familias.corpo,
    fontSize: tipografia.corpo.tamanho,
    lineHeight: tipografia.corpo.entrelinha,
    color: cor.ink,
  };

  const lidas = sessoes
    .map((s) => ({ bruta: s, a: interpretar(s) }))
    .filter((x): x is { bruta: SessaoBruta; a: Assistindo } => x.a !== null);

  // Uma procura por episódio: a chave só muda quando muda o episódio, e não
  // a cada segundo de posição.
  const chaves = [...lidas.map((x) => x.a), ...vistos].map(chaveDoEpisodio).join("\n");
  useEffect(() => {
    for (const a of [...lidas.map((x) => x.a), ...vistos]) procurar(a);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `chaves` resume `lidas` e `vistos`
  }, [chaves, procurar]);

  return (
    <Tela titulo="Assistindo agora" contentContainerStyle={{ paddingBottom: espaco.bloco }}>
      <Stack.Screen options={{ title: "Assistindo agora" }} />

      {!disponivel ? (
        <Text style={fraco}>
          Este aparelho não lê o que os streamings estão tocando. Só funciona no Android, num build
          com o módulo de sessões de mídia.
        </Text>
      ) : !acesso ? (
        <View style={{ gap: espaco.padrao }}>
          <Text style={forte}>
            Para ver o que está passando na Netflix, no HBO Max, no Disney+ e no Crunchyroll, o
            Android pede o acesso a notificações.
          </Text>
          <Text style={fraco}>
            O Estanty não lê as suas notificações: o acesso é a porta que o Android usa para
            entregar o que os players estão tocando. Só os quatro streamings são lidos; música,
            podcast e outros apps ficam de fora. Dá para tirar o acesso nos Ajustes a qualquer hora.
          </Text>
          <BotaoDeAcao rotulo="Abrir os Ajustes" aoTocar={abrirAjustesDeAcesso} />
        </View>
      ) : (
        <View style={{ gap: espaco.folgado }}>
          {aviso ? (
            <AvisoComDesfazer
              texto={aviso.texto}
              aoDesfazer={aviso.desfazer ? () => void desfazer() : undefined}
              aoFechar={() => setAviso(null)}
            />
          ) : null}
          {lidas.length === 0 ? (
            <Vazio />
          ) : (
            lidas.map(({ bruta, a }) => (
              <CartaoDoStreaming
                key={bruta.pacote}
                a={a}
                bruta={bruta}
                contagem={contagemDe(a, acompanhamento)}
                resolucao={resolver(a)}
                obras={obras}
                gravando={gravando}
                aoMarcar={(g) => void marcar(g)}
                aoEscolher={(obraId) => escolher(a, obraId)}
              />
            ))
          )}

          {vistos.length > 0 && (
            <View style={{ gap: espaco.apertado }}>
              <TituloDeSecao>Contados agora</TituloDeSecao>
              {vistos.map((v, i) => (
                <Visto
                  key={i}
                  v={v}
                  gravacao={gravacaoDe(resolver(v).casamento)}
                  gravando={gravando}
                  aoMarcar={(g) => void marcar(g)}
                />
              ))}
            </View>
          )}

          <Text style={fraco}>
            {`Um episódio ou filme conta quando passa de ${Math.round(LIMITES_PADRAO.fracao * 100)}% e pelo menos ${Math.round(LIMITES_PADRAO.assistidoMinimo * 100)}% dele foi assistido de verdade. Avançar a barra não conta. Nada vai para a estante sem o seu toque em "Marcar".`}
          </Text>
        </View>
      )}
    </Tela>
  );
}

function Vazio() {
  const { cor } = useTema();
  return (
    <View
      style={{
        alignItems: "center",
        gap: espaco.apertado,
        paddingVertical: espaco.bloco,
      }}
    >
      <IconeTV tamanho={32} cor={cor.muted} />
      <Text
        style={{
          fontFamily: familias.corpoBold,
          fontSize: tipografia.corpo.tamanho,
          color: cor.ink,
        }}
      >
        Nada tocando agora
      </Text>
      <Text
        style={{
          fontFamily: familias.corpo,
          fontSize: tipografia.meta.tamanho,
          color: cor.muted,
          textAlign: "center",
        }}
      >
        Dê play na Netflix, no HBO Max, no Disney+ ou no Crunchyroll e o episódio aparece aqui.
      </Text>
    </View>
  );
}

// O Crunchyroll publica filme e episódio do mesmo jeito: lá o tipo fica
// em aberto até casar com o catálogo.
const ROTULO_DO_TIPO = { episodio: "Episódio", filme: "Filme", aberto: "Filme ou episódio" };

const ROTULO_DO_ESTADO: Record<Estado, string> = {
  tocando: "Tocando",
  pausado: "Pausado",
  parado: "Parado",
  carregando: "Carregando",
  outro: "—",
};

function CartaoDoStreaming({
  a,
  bruta,
  contagem,
  resolucao,
  obras,
  gravando,
  aoMarcar,
  aoEscolher,
}: {
  a: Assistindo;
  bruta: SessaoBruta;
  contagem: Contagem;
  resolucao: Resolucao<Obra>;
  obras: readonly Obra[];
  gravando: boolean;
  aoMarcar: (g: Gravacao) => void;
  aoEscolher: (obraId: string) => void;
}) {
  const { cor } = useTema();
  const [abertos, setAbertos] = useState(false);
  // "Não é esta": a pergunta volta, mesmo com a obra achada ou lembrada.
  // "Agora não": a pergunta some para este episódio.
  const [trocando, setTrocando] = useState(false);
  const [dispensada, setDispensada] = useState<string | null>(null);
  const chave = chaveDoEpisodio(a);
  const { casamento, procurado } = resolucao;
  const perguntar =
    procurado !== null && (trocando || (resolucao.etapa === "perguntar" && dispensada !== chave));

  // O que o app disse, do mais forte ao mais fraco: a série manda; sem
  // ela, o título do episódio sobe para o lugar dela.
  const episodio = rotuloDoEpisodio(a);
  const titulo = a.filme ?? a.serie ?? a.tituloDoEpisodio ?? (episodio || "Sem nome");
  const detalhe = a.serie
    ? [episodio, a.tituloDoEpisodio].filter(Boolean).join(" · ")
    : a.tituloDoEpisodio && episodio
      ? episodio
      : "";

  const contado = contagem.situacao === "contado";
  const destaque = contado ? cor.green : a.estado === "tocando" ? cor.red : cor.linha;

  return (
    <Cartao cor={destaque}>
      <View style={{ padding: espaco.folgado, gap: espaco.padrao }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}>
          <Text
            style={{
              flex: 1,
              fontFamily: familias.corpoExtrabold,
              fontSize: tipografia.rotulo.tamanho,
              letterSpacing: tipografia.rotulo.espacamento,
              textTransform: "uppercase",
              color: cor.muted,
            }}
          >
            {[NOME_DO_STREAMING[a.streaming], ROTULO_DO_TIPO[a.tipo ?? "aberto"]].join(" · ")}
          </Text>
          <SeloDoEstado estado={a.estado} />
        </View>

        <View style={{ gap: espaco.respiro }}>
          <Text
            numberOfLines={2}
            style={{
              fontFamily: familias.display,
              fontSize: tipografia.secao.tamanho,
              lineHeight: tipografia.secao.entrelinha,
              color: cor.ink,
            }}
          >
            {titulo}
          </Text>
          {detalhe ? (
            <Text
              numberOfLines={1}
              style={{
                fontFamily: familias.corpo,
                fontSize: tipografia.corpo.tamanho,
                color: cor.muted,
              }}
            >
              {detalhe}
            </Text>
          ) : null}
        </View>

        <Linha a={a} contagem={contagem} />
        <Situacao contagem={contagem} />
        {perguntar && procurado ? (
          <PerguntaDaObra
            a={a}
            procurado={procurado}
            obras={obras}
            aoEscolher={(id) => {
              setTrocando(false);
              aoEscolher(id);
            }}
            aoDispensar={() => {
              setTrocando(false);
              setDispensada(chave);
            }}
          />
        ) : (
          <>
            <NaEstante casamento={casamento} procurando={resolucao.etapa === "procurando"} />
            {procurado && casamento.situacao === "casou" ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setTrocando(true)}
                hitSlop={8}
                style={{ alignSelf: "flex-start", minHeight: 32, justifyContent: "center" }}
              >
                <Text
                  style={{
                    fontFamily: familias.corpoSemibold,
                    fontSize: tipografia.meta.tamanho,
                    color: cor.muted,
                    textDecorationLine: "underline",
                  }}
                >
                  Não é esta obra?
                </Text>
              </Pressable>
            ) : null}
            <Marcar
              gravacao={gravacaoDe(casamento)}
              contado={contado}
              gravando={gravando}
              aoMarcar={aoMarcar}
            />
          </>
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: abertos }}
          onPress={() => setAbertos((v) => !v)}
          hitSlop={8}
          style={{ alignSelf: "flex-start", minHeight: 32, justifyContent: "center" }}
        >
          <Text
            style={{
              fontFamily: familias.corpoSemibold,
              fontSize: tipografia.meta.tamanho,
              color: cor.muted,
              textDecorationLine: "underline",
            }}
          >
            {abertos ? "Esconder o que o app publicou" : "Ver o que o app publicou"}
          </Text>
        </Pressable>
        {abertos ? (
          <Text
            selectable
            style={{
              fontFamily: "monospace",
              fontSize: 12,
              lineHeight: 18,
              color: cor.muted,
              backgroundColor: cor.surface2,
              borderRadius: raio.pequeno,
              padding: espaco.apertado,
            }}
          >
            {Object.entries(bruta.metadata)
              .filter(([, v]) => String(v).trim() !== "")
              .map(([k, v]) => `${k.replace("android.media.metadata.", "")} = ${String(v)}`)
              .join("\n") || "(nada publicado)"}
          </Text>
        ) : null}
      </View>
    </Cartao>
  );
}

function SeloDoEstado({ estado }: { estado: Estado }) {
  const { cor } = useTema();
  const ativo = estado === "tocando";
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        height: 24,
        paddingHorizontal: 8,
        borderRadius: raio.pequeno,
        backgroundColor: ativo ? tom(cor.red, 0.14) : cor.surface2,
      }}
    >
      <View
        style={{
          width: 7,
          height: 7,
          borderRadius: 4,
          backgroundColor: ativo ? cor.red : cor.contorno,
        }}
      />
      <Text style={{ fontFamily: familias.corpoSemibold, fontSize: 12, color: cor.ink }}>
        {ROTULO_DO_ESTADO[estado]}
      </Text>
    </View>
  );
}

// A posição no episódio, com a marca do limite em cima do trilho.
function Linha({ a, contagem }: { a: Assistindo; contagem: Contagem }) {
  const { cor } = useTema();
  if (a.duracaoMs === null || a.posicaoMs === null) {
    return a.posicaoMs === null ? null : (
      <Text style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.muted }}>
        {relogio(a.posicaoMs)}
      </Text>
    );
  }
  const parte = Math.max(0, Math.min(1, a.fracao ?? 0));
  const contado = contagem.situacao === "contado";
  return (
    <View style={{ gap: 6 }}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ height: 10, justifyContent: "center" }}
      >
        <View
          style={{
            height: 8,
            borderRadius: raio.pequeno,
            backgroundColor: cor.surface2,
            overflow: "hidden",
          }}
        >
          <View
            style={{
              width: `${parte * 100}%`,
              height: "100%",
              backgroundColor: contado ? cor.green : cor.red,
            }}
          />
        </View>
        <View
          style={{
            position: "absolute",
            left: `${LIMITES_PADRAO.fracao * 100}%`,
            top: -2,
            bottom: -2,
            width: borda.padrao,
            marginLeft: -1,
            backgroundColor: cor.ink,
          }}
        />
      </View>
      <View style={{ flexDirection: "row" }}>
        <Text style={{ flex: 1, fontFamily: familias.contador, fontSize: 13, color: cor.ink }}>
          {`${relogio(a.posicaoMs)} / ${relogio(a.duracaoMs)}`}
        </Text>
        <Text style={{ fontFamily: familias.contador, fontSize: 13, color: cor.muted }}>
          {`${Math.round(parte * 100)}%`}
        </Text>
      </View>
    </View>
  );
}

// Como a obra foi achada, quando não foi pelo nome.
const COMO_CASOU: Record<Certeza, string> = {
  nome: "",
  "titulo-do-crunchyroll": " (pelo título)",
  "titulo-do-episodio": " (pelo título do episódio)",
  escolhida: " (você escolheu)",
  lembrada: " (você escolheu antes, neste app)",
};

// ---------- "o que é?" ----------
// A pergunta quando o catálogo não achou: as séries, animes e doramas da
// estante, os que você está vendo primeiro, e uma busca por nome. A
// resposta vale para os próximos episódios do mesmo app.
const DE_EPISODIO = new Set(["serie", "anime", "dorama"]);
const MOSTRADAS = 6;

function PerguntaDaObra({
  a,
  procurado,
  obras,
  aoEscolher,
  aoDispensar,
}: {
  a: Assistindo;
  procurado: EpisodioSemSerie;
  obras: readonly Obra[];
  aoEscolher: (obraId: string) => void;
  aoDispensar: () => void;
}) {
  const { cor } = useTema();
  const [busca, setBusca] = useState("");
  const termo = normalizar(busca);
  const lista = obras
    .filter((o) => DE_EPISODIO.has(o.tipo))
    .filter((o) => !termo || normalizar(o.name).includes(termo))
    .sort(
      (x, y) =>
        Number(y.status === "lendo") - Number(x.status === "lendo") ||
        y.atualizadaEm - x.atualizadaEm
    )
    .slice(0, MOSTRADAS);
  const episodio = rotuloDoEpisodio(procurado);
  const pergunta = `Na ${NOME_DO_STREAMING[a.streaming]}: "${procurado.titulo}"${episodio ? `, ${episodio}` : ""} — o que é?`;

  return (
    <View
      style={{
        gap: espaco.padrao,
        padding: espaco.padrao,
        borderRadius: raio.medio,
        borderWidth: borda.padrao,
        borderColor: cor.gold,
        backgroundColor: tom(cor.gold, 0.08),
      }}
    >
      <View style={{ gap: 2 }}>
        <Text
          style={{
            fontFamily: familias.corpoBold,
            fontSize: tipografia.corpo.tamanho,
            lineHeight: tipografia.corpo.entrelinha,
            color: cor.ink,
          }}
        >
          {pergunta}
        </Text>
        <Text style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.muted }}>
          {`A ${NOME_DO_STREAMING[a.streaming]} não diz a série. Escolha uma vez e os próximos episódios daqui casam sozinhos.`}
        </Text>
      </View>
      <TextInput
        value={busca}
        onChangeText={setBusca}
        placeholder="Buscar na estante"
        placeholderTextColor={cor.muted}
        accessibilityLabel="Buscar na estante"
        autoCorrect={false}
        style={{
          minHeight: 44,
          borderWidth: borda.padrao,
          borderColor: cor.ink,
          borderRadius: raio.medio,
          backgroundColor: cor.surface,
          paddingHorizontal: espaco.padrao,
          fontFamily: familias.corpo,
          fontSize: tipografia.corpo.tamanho,
          color: cor.ink,
        }}
      />
      {lista.length === 0 ? (
        <Text style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.muted }}>
          {termo
            ? "Nada com esse nome entre as séries, animes e doramas da estante."
            : "Nenhuma série, anime ou dorama na estante ainda."}
        </Text>
      ) : (
        <View style={{ gap: espaco.apertado }}>
          {lista.map((o) => (
            <Pressable
              key={o.id}
              accessibilityRole="button"
              accessibilityLabel={`É ${o.name}`}
              onPress={() => aoEscolher(o.id)}
              style={({ pressed }) => ({
                minHeight: 48,
                justifyContent: "center",
                paddingHorizontal: espaco.padrao,
                paddingVertical: espaco.apertado,
                borderRadius: raio.medio,
                borderWidth: 1,
                borderColor: cor.linha,
                backgroundColor: pressed ? cor.surface2 : cor.surface,
              })}
            >
              <Text
                numberOfLines={1}
                style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }}
              >
                {o.name}
              </Text>
              <Text
                numberOfLines={1}
                style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.muted }}
              >
                {[
                  o.status === "lendo" ? "Vendo" : null,
                  o.temporada !== null ? `T${o.temporada}` : null,
                  `ep. ${o.chapter}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        onPress={aoDispensar}
        hitSlop={8}
        style={{ alignSelf: "flex-start", minHeight: 32, justifyContent: "center" }}
      >
        <Text
          style={{
            fontFamily: familias.corpoSemibold,
            fontSize: tipografia.meta.tamanho,
            color: cor.muted,
            textDecorationLine: "underline",
          }}
        >
          Agora não
        </Text>
      </Pressable>
    </View>
  );
}

// Em que obra da estante isto cairia, e o que mudaria nela. Só leitura.
function NaEstante({
  casamento,
  procurando = false,
}: {
  casamento: Casamento<Obra>;
  procurando?: boolean;
}) {
  const { cor } = useTema();
  let titulo: string;
  let detalhe: string;
  switch (casamento.situacao) {
    case "casou": {
      const { obra, avanco } = casamento;
      titulo = `Na sua estante: ${obra.name}`;
      const temporada = obra.temporada !== null ? `T${obra.temporada} · ` : "";
      switch (avanco.tipo) {
        case "episodio":
          detalhe = `${temporada}está no ep. ${avanco.de}; este é o ep. ${avanco.para}`;
          break;
        case "ja-esta":
          detalhe = `${temporada}já está no ep. ${avanco.em}: nada muda`;
          break;
        case "filme":
          detalhe = avanco.jaVisto ? "Já está como visto" : "Ainda não está como visto";
          break;
        case "sem-numero":
          detalhe = `Não dá para dizer o episódio: ${avanco.motivo}`;
          break;
      }
      detalhe += COMO_CASOU[casamento.certeza];
      break;
    }
    case "varias":
      titulo = `${casamento.obras.length} obras com esse nome na estante`;
      detalhe = "Vai ser preciso escolher qual.";
      break;
    case "fora-da-estante":
      titulo = "Não está na sua estante";
      detalhe = `Nada com o nome "${casamento.nome}".`;
      break;
    case "sem-nome":
      if (procurando) {
        titulo = "Procurando na sua estante…";
        detalhe = "Conferindo o título do episódio nas séries que você está vendo.";
        break;
      }
      titulo = "Ainda não dá para achar na estante";
      detalhe = `${casamento.motivo.charAt(0).toUpperCase()}${casamento.motivo.slice(1)}.`;
      break;
  }
  return (
    <View
      style={{
        gap: 2,
        padding: espaco.padrao,
        borderRadius: raio.medio,
        borderWidth: 1,
        borderColor: cor.linha,
      }}
    >
      <Text
        numberOfLines={2}
        style={{
          fontFamily: familias.corpoBold,
          fontSize: tipografia.meta.tamanho + 1,
          color: cor.ink,
        }}
      >
        {titulo}
      </Text>
      <Text style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.muted }}>{detalhe}</Text>
    </View>
  );
}

// O botão que grava. Forte quando o episódio já contou; antes disso,
// discreto — para quem viu em outro lugar, ou não vai até o fim aqui.
function Marcar({
  gravacao,
  contado,
  gravando,
  aoMarcar,
}: {
  gravacao: Gravacao | null;
  contado: boolean;
  gravando: boolean;
  aoMarcar: (g: Gravacao) => void;
}) {
  if (!gravacao) return null;
  return (
    <BotaoDeAcao
      rotulo={contado ? gravacao.rotulo : `Já vi: ${gravacao.rotulo.toLowerCase()}`}
      aoTocar={() => aoMarcar(gravacao)}
      ocupado={gravando}
      discreto={!contado}
    />
  );
}

// O que importa: conta ou não, e quanto falta.
function Situacao({ contagem }: { contagem: Contagem }) {
  const { cor } = useTema();
  let principal: string;
  let secundario: string | null = null;
  let corDoTom: string = cor.contorno;

  switch (contagem.situacao) {
    case "sem-duracao":
      principal = "Não dá para contar";
      secundario = "O app não informou a duração.";
      break;
    case "sem-identificacao":
      principal = "Não dá para contar";
      secundario = "O app não informou o que está tocando.";
      break;
    case "contado":
      principal = "Conta como assistido";
      secundario = `${relogio(contagem.assistidoMs)} assistidos de verdade`;
      corDoTom = cor.green;
      break;
    case "nao-alcanca":
      principal = "Não vai contar desta vez";
      secundario = `Começou perto do fim: o que resta não chega aos ${relogio(contagem.necessarioMs)} assistidos de verdade.`;
      break;
    case "falta":
      principal =
        contagem.faltaMs < 60_000
          ? "Conta em menos de 1 min"
          : `Conta em ${Math.ceil(contagem.faltaMs / 60_000)} min`;
      secundario = `Assistido de verdade: ${relogio(contagem.assistidoMs)} de ${relogio(contagem.necessarioMs)}`;
      corDoTom = cor.gold;
      break;
  }

  return (
    <View
      style={{
        flexDirection: "row",
        gap: espaco.padrao,
        alignItems: "center",
        padding: espaco.padrao,
        borderRadius: raio.medio,
        backgroundColor: tom(corDoTom, 0.14),
      }}
    >
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: corDoTom }} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text
          style={{
            fontFamily: familias.corpoBold,
            fontSize: tipografia.corpo.tamanho,
            color: cor.ink,
          }}
        >
          {principal}
        </Text>
        {secundario ? (
          <Text style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.muted }}>
            {secundario}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function Visto({
  v,
  gravacao,
  gravando,
  aoMarcar,
}: {
  v: EpisodioVisto;
  gravacao: Gravacao | null;
  gravando: boolean;
  aoMarcar: (g: Gravacao) => void;
}) {
  const { cor } = useTema();
  const episodio = rotuloDoEpisodio(v);
  const nome = v.filme ?? v.serie ?? v.tituloDoEpisodio ?? (episodio || "Sem nome");
  const detalhe = [
    NOME_DO_STREAMING[v.streaming],
    v.tipo === "filme" ? "Filme" : null,
    v.serie ? [episodio, v.tituloDoEpisodio].filter(Boolean).join(" · ") : episodio,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <View
      style={{
        gap: espaco.padrao,
        padding: espaco.padrao,
        borderRadius: raio.medio,
        borderWidth: borda.padrao,
        borderColor: cor.green,
        backgroundColor: cor.surface,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.padrao }}>
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: 12,
            backgroundColor: cor.green,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: cor.paper, fontFamily: familias.corpoExtrabold, fontSize: 14 }}>
            ✓
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text
            numberOfLines={1}
            style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }}
          >
            {nome}
          </Text>
          <Text
            numberOfLines={1}
            style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.muted }}
          >
            {`${detalhe} · ${relogio(v.assistidoMs)} de ${relogio(v.duracaoMs)}`}
          </Text>
        </View>
      </View>
      {gravacao ? (
        <BotaoDeAcao
          rotulo={gravacao.rotulo}
          aoTocar={() => aoMarcar(gravacao)}
          ocupado={gravando}
        />
      ) : null}
    </View>
  );
}
