import { Stack } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Pressable, Text, View } from "react-native";

import { AvisoComDesfazer } from "@/componentes/AvisoComDesfazer";
import { Cartao } from "@/componentes/Cartao";
import { BotaoDeAcao } from "@/componentes/Formulario";
import { IconeTV } from "@/componentes/Icones";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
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
} from "@/nucleo/assistindo";
import {
  casarComEstante,
  gravacaoDe,
  type Casamento,
  type Gravacao,
  type OQueTocou,
} from "@/nucleo/casarComEstante";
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
import { ligar, SEM_VINCULOS, type Vinculos } from "@/nucleo/vinculos";
import { gravarNaConta, lerDaConta } from "@/recursos/assistindo/vinculos";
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

  // ---------- a marca do anime (ADR 0077) ----------
  // O Crunchyroll não nomeia o anime: a pessoa liga o episódio a um anime da
  // estante uma vez, e a marca fica no aparelho. O estado só muda depois que
  // a gravação confirmou — o que a tela diz que ficou, ficou.
  const [vinculos, setVinculos] = useState<Vinculos>(SEM_VINCULOS);
  const vinculosAtuais = useRef<Vinculos>(SEM_VINCULOS);
  useEffect(() => {
    if (!userId) return;
    let vivo = true;
    void lerDaConta(userId).then((v) => {
      if (!vivo) return;
      vinculosAtuais.current = v;
      setVinculos(v);
    });
    return () => {
      vivo = false;
    };
  }, [userId]);

  const guardarVinculo = async (prox: Vinculos): Promise<boolean> => {
    if (!userId) return false;
    try {
      await gravarNaConta(userId, prox);
      vinculosAtuais.current = prox;
      setVinculos(prox);
      return true;
    } catch (erro) {
      registrar.erro("não foi possível guardar a marca do anime", erro);
      return false;
    }
  };

  const ligarAoAnime = async (a: OQueTocou, obra: Obra) => {
    const antes = vinculosAtuais.current;
    const ok = await guardarVinculo(ligar(antes, a, obra.id));
    if (!ok) {
      setAviso({ texto: "Não foi possível guardar a marca. Tente de novo." });
      return;
    }
    setAviso({
      texto: `Marcado: isto é "${obra.name}". Os próximos episódios daqui são oferecidos para ele.`,
      desfazer: async () => {
        if (!(await guardarVinculo(antes))) throw new Error("não guardou");
      },
    });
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

  const marcar = async (g: Gravacao, referencia?: OQueTocou) => {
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
      // Marcou o que a marca ou o palpite achou: este episódio vira a
      // referência do palpite do seguinte. Falhar aqui não desfaz o que já
      // foi marcado na estante; só deixa de adiantar o próximo palpite.
      if (referencia) await guardarVinculo(ligar(vinculosAtuais.current, referencia, obra.id));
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

  const gravacoesDosVistos = useMemo(
    () => vistos.map((v) => gravacaoDe(casarComEstante(v, obras, vinculos))),
    [vistos, obras, vinculos]
  );

  const lidas = sessoes
    .map((s) => ({ bruta: s, a: interpretar(s) }))
    .filter((x): x is { bruta: SessaoBruta; a: Assistindo } => x.a !== null);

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
                vinculos={vinculos}
                obras={obras}
                gravando={gravando}
                aoMarcar={(g, referencia) => void marcar(g, referencia)}
                aoLigar={(obra) => void ligarAoAnime(a, obra)}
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
                  gravacao={gravacoesDosVistos[i] ?? null}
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

// A tela relê a cada segundo para a posição andar, mas o casamento só
// depende de QUEM toca, não de onde: refazê-lo todo segundo varria a estante
// inteira (normalizando cada nome) por cartão. Só muda com a identidade, a
// estante ou as marcas.
function useCasamento(a: Assistindo, obras: Obra[], vinculos: Vinculos): Casamento<Obra> {
  const quem = [
    a.streaming,
    a.tipo,
    a.filme,
    a.serie,
    a.temporada,
    a.episodio,
    a.tituloDoEpisodio,
    a.idNoStreaming,
  ].join("\u0001");
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `quem` resume `a`, sem a posição
  return useMemo(() => casarComEstante(a, obras, vinculos), [quem, obras, vinculos]);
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
  vinculos,
  obras,
  gravando,
  aoMarcar,
  aoLigar,
}: {
  a: Assistindo;
  bruta: SessaoBruta;
  contagem: Contagem;
  vinculos: Vinculos;
  obras: Obra[];
  gravando: boolean;
  aoMarcar: (g: Gravacao, referencia?: OQueTocou) => void;
  aoLigar: (obra: Obra) => void;
}) {
  const { cor } = useTema();
  const casamento = useCasamento(a, obras, vinculos);
  const [abertos, setAbertos] = useState(false);
  const [escolhendo, setEscolhendo] = useState(false);
  const daMarca =
    casamento.situacao === "casou" &&
    (casamento.certeza === "marca" || casamento.certeza === "palpite");
  // Só o Crunchyroll deixa o anime sem nome; os outros nomeiam a série.
  const podeLigar =
    a.tipo !== "filme" &&
    a.streaming === "crunchyroll" &&
    (casamento.situacao === "sem-nome" || daMarca);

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
        <NaEstante casamento={casamento} />
        {podeLigar ? (
          <LigarAoAnime
            obras={obras}
            aberto={escolhendo}
            jaLigado={daMarca}
            aoAlternar={() => setEscolhendo((v) => !v)}
            aoEscolher={(obra) => {
              setEscolhendo(false);
              aoLigar(obra);
            }}
          />
        ) : null}
        <Marcar
          gravacao={gravacaoDe(casamento)}
          contado={contado}
          gravando={gravando}
          aoMarcar={(g) => aoMarcar(g, daMarca ? a : undefined)}
        />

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

// Em que obra da estante isto cairia, e o que mudaria nela. Só leitura.
function NaEstante({ casamento }: { casamento: Casamento<Obra> }) {
  const { cor } = useTema();
  let titulo: string;
  let detalhe: string;
  switch (casamento.situacao) {
    case "casou": {
      const { obra, avanco } = casamento;
      titulo =
        casamento.certeza === "palpite"
          ? `Provavelmente: ${obra.name}`
          : `Na sua estante: ${obra.name}`;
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
      if (casamento.certeza === "titulo-do-crunchyroll") detalhe += " (pelo título)";
      if (casamento.certeza === "marca") detalhe += " (você ligou este episódio)";
      if (casamento.certeza === "palpite")
        detalhe += " (palpite: o episódio seguinte ao último ligado)";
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

// Ligar o episódio a um anime da estante: o Crunchyroll não diz de qual é.
// Os que estão em andamento vêm primeiro. Quem errou o palpite escolhe outro.
const QUANTOS_ANIMES = 8;

function LigarAoAnime({
  obras,
  aberto,
  jaLigado,
  aoAlternar,
  aoEscolher,
}: {
  obras: Obra[];
  aberto: boolean;
  jaLigado: boolean;
  aoAlternar: () => void;
  aoEscolher: (obra: Obra) => void;
}) {
  const { cor } = useTema();
  const animes = obras
    .filter((o) => o.tipo === "anime")
    .sort(
      (x, y) =>
        Number(y.status === "lendo") - Number(x.status === "lendo") ||
        y.atualizadaEm - x.atualizadaEm
    );
  const mostrados = animes.slice(0, QUANTOS_ANIMES);
  return (
    <View style={{ gap: espaco.apertado }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: aberto }}
        onPress={aoAlternar}
        hitSlop={8}
        style={{ alignSelf: "flex-start", minHeight: 32, justifyContent: "center" }}
      >
        <Text
          style={{
            fontFamily: familias.corpoSemibold,
            fontSize: tipografia.meta.tamanho,
            color: cor.ink,
            textDecorationLine: "underline",
          }}
        >
          {aberto
            ? "Fechar a lista"
            : jaLigado
              ? "Não é esse anime: escolher outro"
              : "Ligar a um anime da estante"}
        </Text>
      </Pressable>
      {aberto ? (
        animes.length === 0 ? (
          <Text style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.muted }}>
            Nenhum anime na sua estante ainda. Adicione o anime em Nova obra e volte aqui.
          </Text>
        ) : (
          <View style={{ gap: espaco.respiro }}>
            {mostrados.map((o) => (
              <Pressable
                key={o.id}
                accessibilityRole="button"
                accessibilityLabel={`Ligar a ${o.name}`}
                onPress={() => aoEscolher(o)}
                style={{
                  minHeight: 44,
                  justifyContent: "center",
                  paddingHorizontal: espaco.padrao,
                  borderRadius: raio.medio,
                  borderWidth: 1,
                  borderColor: cor.linha,
                }}
              >
                <Text
                  numberOfLines={1}
                  style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }}
                >
                  {o.name}
                </Text>
                <Text style={{ fontFamily: familias.corpo, fontSize: 12, color: cor.muted }}>
                  {`Está no ep. ${o.chapter}`}
                </Text>
              </Pressable>
            ))}
            {animes.length > mostrados.length ? (
              <Text style={{ fontFamily: familias.corpo, fontSize: 12, color: cor.muted }}>
                {`Mostrando ${mostrados.length} de ${animes.length}: os em andamento e os mexidos há pouco.`}
              </Text>
            ) : null}
          </View>
        )
      ) : null}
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
