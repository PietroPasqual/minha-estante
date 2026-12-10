import { Stack, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { AvisoComDesfazer } from "@/componentes/AvisoComDesfazer";
import { Cartao } from "@/componentes/Cartao";
import { BotaoDeAcao } from "@/componentes/Formulario";
import { IconeTV } from "@/componentes/Icones";
import { Interruptor } from "@/componentes/Interruptor";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { entradaDaFolha, useMovimentoReduzido } from "@/design/acessibilidade";
import { useTema } from "@/design/tema";
import { tom } from "@/design/tom";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import {
  NOME_DO_STREAMING,
  relogio,
  rotuloDoEpisodio,
  type Assistindo,
  type Estado,
  type SessaoBruta,
} from "@/nucleo/assistindo";
import {
  avancoDe,
  gravacaoDe,
  temporadaFixaDe,
  type Casamento,
  type Gravacao,
  type OQueTocou,
} from "@/nucleo/casarComEstante";
import {
  chaveDoEpisodio,
  contagemDe,
  fracaoLimiteDe,
  LIMITES_PADRAO,
  type Contagem,
} from "@/nucleo/episodioAssistido";
import { agruparMarcados, type GrupoDeMarcados } from "@/nucleo/contados";
import { filtrarObras } from "@/nucleo/filtros";
import { useUserId } from "@/dados/useUserId";
import { fmtChap, rotuloDoStatus, TIPOS, type NomeDeTipo } from "@/nucleo/tipos";
import { useAssistindo } from "@/recursos/assistindo/contexto";
import { abrirAjustesDeAcesso, disponivel } from "@/recursos/assistindo/nativo";
import type { VistoPersistido } from "@/recursos/assistindo/repositorio";
import { completarObra } from "@/recursos/catalogo/completar";
import { ambienteDaContagem, ambienteDoCatalogo } from "@/recursos/catalogo/contexto";
import { obterRepositorio } from "@/recursos/estante/contexto";
import type { Obra } from "@/recursos/estante/repositorio";
import { registrar } from "@/seguranca/logger";

const TIPOS_DE_STREAMING: readonly NomeDeTipo[] = ["serie", "anime", "dorama", "filme"];

// ---------- O que está passando (ADR 0076) ----------
// Um cartão por streaming tocando: o episódio, onde ele está e quanto falta
// para contar como assistido. Os dados crus do app ficam atrás de um toque,
// para conferir o que cada streaming publica. Por padrão, quando um episódio
// ou filme termina e casa com uma obra da estante, o progresso é atualizado
// automaticamente (com opção de "Desfazer"); dá para desligar o modo
// automático nesta tela e voltar à confirmação de 1 toque.
export default function AssistindoAgora() {
  const { cor } = useTema();
  const router = useRouter();
  const userId = useUserId();
  const {
    acesso,
    segundoPlano,
    marcarAutomatico,
    sessoes,
    lidas,
    acompanhamento,
    vistos,
    obras,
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
  } = useAssistindo();

  const [alvoParaVincular, setAlvoParaVincular] = useState<OQueTocou | null>(null);

  // O que ainda pede um toque fica em cartão; o que já foi para a estante
  // vira uma linha por obra, num bloco só, que dá para limpar.
  const pendentes = useMemo(() => vistos.filter((v) => v.status !== "marcado"), [vistos]);
  const gruposMarcados = useMemo(() => {
    const nomes = new Map(obras.map((o) => [o.id, o.name]));
    return agruparMarcados(
      vistos.filter((v) => v.status === "marcado"),
      (id) => nomes.get(id) ?? null
    );
  }, [vistos, obras]);
  const [corrigindoObraId, setCorrigindoObraId] = useState<string | null>(null);
  const [avisoLocal, setAvisoLocal] = useState<string | null>(null);

  // Com a tela aberta e algo tocando, relê a cada segundo para a barra andar.
  const tocando = sessoes.some((s) => s.estado === 3);
  useEffect(() => {
    if (!acesso || !tocando) return undefined;
    const id = setInterval(reler, 1000);
    return () => clearInterval(id);
  }, [acesso, tocando, reler]);

  const abrirNovaObra = (nome: string, tipo: NomeDeTipo, filmeContado: boolean) => {
    router.push({
      pathname: "/obra/nova",
      params: {
        nome,
        tipo,
        ...(tipo === "filme" && filmeContado ? { status: "finalizado" } : {}),
      },
    });
  };

  const abrirEditarObra = (obraId: string) => {
    router.push({ pathname: "/obra/editar", params: { id: obraId } });
  };

  const corrigirTemporadas = async (obra: Obra, limparTemporada: boolean) => {
    if (!userId || corrigindoObraId) return;
    setCorrigindoObraId(obra.id);
    setAvisoLocal(null);
    try {
      const ambiente = { ...(await ambienteDoCatalogo()), ...ambienteDaContagem() };
      const r = await completarObra(obra.name, obra.tipo, ambiente);
      const temporadas = r.estado === "achou" ? r.valor.temporadas : [];
      const total = r.estado === "achou" ? r.valor.total : 0;
      const campos: {
        temporada?: number | null;
        volumes?: Obra["volumes"];
        lastChapter?: number | null;
      } = {};
      if (limparTemporada && obra.temporada !== null) campos.temporada = null;
      if (temporadas.length > 0) campos.volumes = temporadas;
      if (total > 0 && (obra.lastChapter === null || total > obra.lastChapter)) {
        campos.lastChapter = Math.min(999_999, total);
      }
      if (Object.keys(campos).length > 0) {
        await (await obterRepositorio()).mudarCampos(userId, obra.id, campos);
      }
      if (limparTemporada && temporadas.length > 0) {
        setAvisoLocal(
          `${obra.name}: agora acompanhando a série inteira (${temporadas.length} temporadas).`
        );
      } else if (limparTemporada) {
        setAvisoLocal(
          `${obra.name}: temporada fixa removida. Se precisar, complete o mapa em Editar obra.`
        );
      } else if (temporadas.length > 0) {
        setAvisoLocal(`${obra.name}: mapa preenchido com ${temporadas.length} temporadas.`);
      } else {
        setAvisoLocal(
          `Não encontrei o mapa de temporadas de "${obra.name}" — toque em Editar obra para preencher.`
        );
      }
    } catch (erro) {
      registrar.aviso("não foi possível completar as temporadas da obra", erro);
      setAvisoLocal("Não foi possível atualizar as temporadas agora. Tente de novo.");
    } finally {
      setCorrigindoObraId(null);
    }
  };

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

  return (
    <Tela titulo="Assistindo agora" contentContainerStyle={{ paddingBottom: espaco.bloco }}>
      <Stack.Screen options={{ title: "Assistindo agora" }} />

      {!disponivel ? (
        <Text style={fraco}>
          Este aparelho não lê o que os streamings estão tocando. Só funciona no Android, num build
          com o módulo de sessões de mídia.
        </Text>
      ) : !acesso ? (
        <Cartao>
          <View testID="cartao-do-acesso" style={{ flexDirection: "row" }}>
            <View
              testID="faixa-do-acesso"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{ width: 4, backgroundColor: cor.red }}
            />
            <View style={{ flex: 1, gap: espaco.padrao, padding: espaco.folgado }}>
              <View
                style={{ flexDirection: "row", alignItems: "flex-start", gap: espaco.apertado }}
              >
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={{ paddingTop: 1 }}
                >
                  <IconeTV tamanho={22} cor={cor.red} />
                </View>
                <Text style={[forte, { flex: 1 }]}>
                  Para ver o que está passando na Netflix, no HBO Max, no Disney+ e no Crunchyroll,
                  o Android pede o acesso a notificações.
                </Text>
              </View>
              <View
                testID="nota-de-privacidade"
                style={{
                  backgroundColor: cor.surface2,
                  borderRadius: raio.pequeno,
                  padding: espaco.padrao,
                }}
              >
                <Text style={fraco}>
                  O Estanty não lê as suas notificações: o acesso é a porta que o Android usa para
                  entregar o que os players estão tocando. Dos quatro streamings, só o aviso do
                  próprio player é aberto (título e texto), para achar o nome da série; música,
                  podcast, mensagens e outros apps ficam de fora. Dá para tirar o acesso nos Ajustes
                  a qualquer hora.
                </Text>
              </View>
              <BotaoDeAcao rotulo="Abrir os Ajustes" aoTocar={abrirAjustesDeAcesso} />
            </View>
          </View>
        </Cartao>
      ) : (
        <View style={{ gap: espaco.folgado }}>
          {aviso ? (
            <AvisoComDesfazer
              texto={aviso.texto}
              aoDesfazer={aviso.desfazer ? () => void desfazer() : undefined}
              aoFechar={fecharAviso}
            />
          ) : null}
          {avisoLocal ? (
            <AvisoComDesfazer texto={avisoLocal} aoFechar={() => setAvisoLocal(null)} />
          ) : null}
          {lidas.length === 0 ? (
            <Vazio />
          ) : (
            lidas.map(({ bruta, a }) => {
              const chave = chaveDoEpisodio(a);
              const casamento = casar(a);
              const corrigindo =
                casamento.situacao === "casou" && corrigindoObraId === casamento.obra.id;
              return (
                <CartaoDoStreaming
                  key={bruta.pacote}
                  a={a}
                  bruta={bruta}
                  contagem={contagemDe(a, acompanhamento)}
                  casamento={casamento}
                  buscandoNoCatalogo={Boolean(chave && buscandoCatalogo.has(chave))}
                  gravando={gravando}
                  corrigindo={corrigindo}
                  aoMarcar={(g) => void marcar(g, { origem: a })}
                  aoAdicionar={(nome, tipo, filmeContado) =>
                    abrirNovaObra(nome, tipo, filmeContado)
                  }
                  aoVincular={() => setAlvoParaVincular(a)}
                  aoCorrigirTemporadas={(obra, limpar) => void corrigirTemporadas(obra, limpar)}
                  aoEditarObra={abrirEditarObra}
                />
              );
            })
          )}

          {pendentes.length > 0 && (
            <View style={{ gap: espaco.apertado }}>
              <TituloDeSecao>Esperando você</TituloDeSecao>
              {pendentes.map((v) => (
                <Visto
                  key={v.id}
                  v={v}
                  casamento={casar(v)}
                  gravando={gravando}
                  aoMarcar={(g) => void marcar(g, { vistoId: v.id, origem: v })}
                  aoDispensar={() => void dispensar(v.id)}
                  aoAdicionar={(nome, tipo) => abrirNovaObra(nome, tipo, true)}
                  aoVincular={() => setAlvoParaVincular(v)}
                />
              ))}
            </View>
          )}

          {gruposMarcados.length > 0 && (
            <JaNaEstante
              grupos={gruposMarcados}
              aoTirar={(ids) => void tirarDaLista(ids)}
              aoLimpar={() => void limparMarcados()}
            />
          )}

          <Cartao>
            <View style={{ padding: espaco.padrao, gap: espaco.padrao }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.padrao }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text
                    style={{
                      fontFamily: familias.corpoBold,
                      fontSize: tipografia.corpo.tamanho,
                      color: cor.ink,
                    }}
                  >
                    Marcar automaticamente na estante
                  </Text>
                  <Text style={fraco}>
                    Quando um episódio ou filme terminar, atualiza o progresso na estante sozinho
                    (com opção de desfazer).
                  </Text>
                </View>
                <Interruptor
                  value={marcarAutomatico}
                  onValueChange={mudarMarcarAutomatico}
                  accessibilityLabel="Marcar automaticamente na estante"
                />
              </View>
              <View style={{ height: 1, backgroundColor: cor.linha }} />
              <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.padrao }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text
                    style={{
                      fontFamily: familias.corpoBold,
                      fontSize: tipografia.corpo.tamanho,
                      color: cor.ink,
                    }}
                  >
                    Acompanhar em segundo plano
                  </Text>
                  <Text style={fraco}>
                    Detecta episódios e filmes concluídos mesmo com o Estanty fechado e atualiza a
                    estante ao abrir o app.
                  </Text>
                </View>
                <Interruptor
                  value={segundoPlano}
                  onValueChange={mudarSegundoPlano}
                  accessibilityLabel="Acompanhar em segundo plano"
                />
              </View>
              <Text style={fraco}>
                O acesso a notificações é usado exclusivamente para consultar as sessões de mídia
                ativas (MediaSessionManager) dos streamings suportados e, deles, o aviso do player
                (título e texto), onde costuma estar o nome da série. Nenhuma outra notificação é
                lida, armazenada ou compartilhada; música, podcast e outros apps ficam de fora.
              </Text>
            </View>
          </Cartao>

          <Text style={fraco}>
            {`Um episódio conta quando passa de ${Math.round(LIMITES_PADRAO.fracao * 100)}% (filmes, ${Math.round((LIMITES_PADRAO.fracaoFilme ?? 0.88) * 100)}%) e pelo menos ${Math.round(LIMITES_PADRAO.assistidoMinimo * 100)}% dele foi assistido de verdade. Avançar a barra não conta. ${
              marcarAutomatico
                ? "Quando o episódio casa com uma obra da sua estante, o progresso é atualizado automaticamente (com opção de desfazer)."
                : 'Nada vai para a estante sem o seu toque em "Marcar".'
            }`}
          </Text>
        </View>
      )}

      <SeletorDeVinculo
        visivel={alvoParaVincular !== null}
        obras={obras}
        aoFechar={() => setAlvoParaVincular(null)}
        aoEscolher={(obra) => {
          const alvo = alvoParaVincular;
          setAlvoParaVincular(null);
          if (alvo) void vincularManualmente(alvo, obra);
        }}
      />
    </Tela>
  );
}

const STREAMINGS = ["Netflix", "HBO Max", "Disney+", "Crunchyroll"] as const;

function Vazio() {
  const { cor } = useTema();
  return (
    <View
      testID="vazio-do-assistindo"
      accessible
      accessibilityLabel="Nada tocando agora. Dê play na Netflix, no HBO Max, no Disney+ ou no Crunchyroll e o episódio aparece aqui."
      style={{
        alignItems: "center",
        gap: espaco.apertado,
        borderWidth: borda.padrao,
        borderStyle: "dashed",
        borderColor: tom(cor.ink, 0.4),
        borderRadius: raio.grande,
        paddingVertical: espaco.secao,
        paddingHorizontal: espaco.folgado,
      }}
    >
      <IconeTV tamanho={32} cor={cor.muted} />
      <Text
        style={{
          fontFamily: familias.corpoBold,
          fontSize: tipografia.corpo.tamanho,
          lineHeight: tipografia.corpo.entrelinha,
          color: cor.ink,
        }}
      >
        Nada tocando agora
      </Text>
      <Text
        style={{
          fontFamily: familias.corpo,
          fontSize: tipografia.meta.tamanho,
          lineHeight: tipografia.meta.entrelinha,
          color: cor.muted,
          textAlign: "center",
        }}
      >
        Dê play num destes e o episódio aparece aqui.
      </Text>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: espaco.apertado,
          marginTop: espaco.respiro,
        }}
      >
        {STREAMINGS.map((nome) => (
          <View
            key={nome}
            testID={`selo-do-streaming-${nome}`}
            style={{
              borderWidth: borda.fina,
              borderColor: cor.linha,
              borderRadius: raio.pequeno,
              backgroundColor: cor.surface2,
              paddingHorizontal: espaco.apertado,
              paddingVertical: espaco.respiro,
            }}
          >
            <Text style={{ fontFamily: familias.corpoSemibold, fontSize: 12, color: cor.ink }}>
              {nome}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const ROTULO_DO_TIPO = { episodio: "Episódio", filme: "Filme", aberto: "Filme ou episódio" };

const ROTULO_DO_ESTADO: Record<Estado, string> = {
  tocando: "Tocando",
  buscando: "Buscando",
  pausado: "Pausado",
  parado: "Parado",
  carregando: "Carregando",
  outro: "—",
};

function CartaoDoStreaming({
  a,
  bruta,
  contagem,
  casamento,
  buscandoNoCatalogo,
  gravando,
  corrigindo,
  aoMarcar,
  aoAdicionar,
  aoVincular,
  aoCorrigirTemporadas,
  aoEditarObra,
}: {
  a: Assistindo;
  bruta: SessaoBruta;
  contagem: Contagem;
  casamento: Casamento<Obra>;
  buscandoNoCatalogo: boolean;
  gravando: boolean;
  corrigindo: boolean;
  aoMarcar: (g: Gravacao) => void;
  aoAdicionar: (nome: string, tipo: NomeDeTipo, filmeContado: boolean) => void;
  aoVincular: () => void;
  aoCorrigirTemporadas: (obra: Obra, limparTemporada: boolean) => void;
  aoEditarObra: (obraId: string) => void;
}) {
  const { cor } = useTema();
  const [abertos, setAbertos] = useState(false);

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
              fontFamily: familias.corpoBold,
              fontSize: tipografia.meta.tamanho,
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
        <NaEstante
          alvo={a}
          casamento={casamento}
          buscandoNoCatalogo={buscandoNoCatalogo}
          contado={contado}
          gravando={gravando}
          corrigindo={corrigindo}
          aoMarcar={aoMarcar}
          aoAdicionar={(nome, tipo) => aoAdicionar(nome, tipo, contado)}
          aoVincular={aoVincular}
          aoCorrigirTemporadas={aoCorrigirTemporadas}
          aoEditarObra={aoEditarObra}
        />
        <Marcar
          gravacao={gravacaoDe(casamento)}
          contado={contado}
          gravando={gravando}
          aoMarcar={aoMarcar}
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
              fontSize: 13,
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
      <Text style={{ fontFamily: familias.corpoSemibold, fontSize: 13, color: cor.ink }}>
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
  const limite = fracaoLimiteDe(a);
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
            left: `${limite * 100}%`,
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

function sufixoDeCerteza(
  certeza: Extract<Casamento<Obra>, { situacao: "casou" }>["certeza"],
  motivoCatalogo?: string
): string {
  switch (certeza) {
    case "nome":
    case "catalogo-exato":
      return "";
    case "catalogo-provavel":
      return motivoCatalogo ? ` (${motivoCatalogo})` : " (sugestão pelo catálogo)";
    case "titulo-do-crunchyroll":
      return " (pelo título)";
    case "vinculo":
    case "vinculo-salvo":
      return " (vínculo salvo)";
    case "sessao-anterior":
      return " (pelo episódio anterior)";
    default:
      return "";
  }
}

// Em que obra da estante isto cai, e as saídas para quando há ambiguidade,
// falta o nome da série ou a obra ainda não está na estante.
function NaEstante({
  alvo,
  casamento,
  buscandoNoCatalogo = false,
  contado,
  gravando,
  corrigindo = false,
  aoMarcar,
  aoAdicionar,
  aoVincular,
  aoCorrigirTemporadas,
  aoEditarObra,
}: {
  alvo: OQueTocou;
  casamento: Casamento<Obra>;
  buscandoNoCatalogo?: boolean;
  contado: boolean;
  gravando: boolean;
  corrigindo?: boolean;
  aoMarcar: (g: Gravacao) => void;
  aoAdicionar: (nome: string, tipo: NomeDeTipo) => void;
  aoVincular: () => void;
  aoCorrigirTemporadas?: (obra: Obra, limparTemporada: boolean) => void;
  aoEditarObra?: (obraId: string) => void;
}) {
  const { cor } = useTema();
  let titulo: string;
  let detalhe: string;
  switch (casamento.situacao) {
    case "casou": {
      const { obra, avanco } = casamento;
      titulo = `Na sua estante: ${obra.name}`;
      const fixa = temporadaFixaDe(obra);
      const temporada = fixa !== null ? `T${fixa} · ` : "";
      switch (avanco.tipo) {
        case "episodio":
          detalhe = `${temporada}está no ep. ${avanco.de}; este é o ep. ${avanco.para}`;
          break;
        case "ja-esta":
          detalhe = `${temporada}já está no ep. ${avanco.em}: nada muda`;
          break;
        case "travada":
          detalhe = `${temporada}já está finalizada (ep. ${avanco.em})`;
          break;
        case "filme":
          detalhe = avanco.jaVisto ? "Já está como visto" : "Ainda não está como visto";
          break;
        case "sem-numero":
          detalhe = buscandoNoCatalogo
            ? "Procurando o episódio no catálogo…"
            : `Não dá para dizer o episódio: ${avanco.motivo}`;
          break;
      }
      detalhe += sufixoDeCerteza(casamento.certeza, casamento.motivoCatalogo);
      break;
    }
    case "varias":
      titulo = `${casamento.obras.length} obras com esse nome na estante`;
      detalhe = "Escolha em qual delas marcar:";
      break;
    case "fora-da-estante":
      titulo = "Não está na sua estante";
      detalhe = `Nada com o nome "${casamento.nome}".`;
      break;
    case "sem-nome":
      titulo = buscandoNoCatalogo
        ? "Procurando o episódio no catálogo…"
        : "Ainda não dá para achar na estante";
      detalhe = buscandoNoCatalogo
        ? "Consultando os episódios das obras que você está assistindo."
        : `${casamento.motivo.charAt(0).toUpperCase()}${casamento.motivo.slice(1)}.`;
      break;
  }

  return (
    <View
      style={{
        gap: espaco.apertado,
        padding: espaco.padrao,
        borderRadius: raio.medio,
        borderWidth: 1,
        borderColor: cor.linha,
      }}
    >
      <View style={{ gap: 2 }}>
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
        <Text style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.muted }}>
          {detalhe}
        </Text>
      </View>

      {casamento.situacao === "varias" ? (
        <View style={{ gap: espaco.apertado }}>
          {casamento.obras.map((obra) => {
            const avanco = avancoDe(alvo, obra);
            const gravacao = gravacaoDe({
              situacao: "casou",
              obra,
              certeza: "nome",
              avanco,
            });
            const meta = [
              TIPOS[obra.tipo].label,
              obra.temporada !== null ? `T${obra.temporada}` : null,
              `ep. ${fmtChap(obra.chapter)}`,
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <View
                key={obra.id}
                style={{
                  gap: 6,
                  padding: espaco.apertado,
                  borderRadius: raio.pequeno,
                  backgroundColor: cor.surface2,
                }}
              >
                <View>
                  <Text
                    numberOfLines={1}
                    style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink }}
                  >
                    {obra.name}
                  </Text>
                  <Text style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.muted }}>
                    {meta}
                  </Text>
                </View>
                {gravacao ? (
                  <BotaoDeAcao
                    rotulo={contado ? gravacao.rotulo : `Já vi: ${gravacao.rotulo.toLowerCase()}`}
                    aoTocar={() => aoMarcar(gravacao)}
                    ocupado={gravando}
                    discreto={!contado}
                  />
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {casamento.situacao === "casou" &&
      casamento.avanco.tipo === "sem-numero" &&
      !buscandoNoCatalogo &&
      (casamento.avanco.razao === "temporada-fixa" || casamento.avanco.razao === "sem-mapa")
        ? (() => {
            const limpar = casamento.avanco.razao === "temporada-fixa";
            const obraAlvo = casamento.obra;
            return (
              <View style={{ gap: espaco.apertado }}>
                {aoCorrigirTemporadas ? (
                  <BotaoDeAcao
                    rotulo={limpar ? "Acompanhar série inteira" : "Completar temporadas"}
                    aoTocar={() => aoCorrigirTemporadas(obraAlvo, limpar)}
                    ocupado={corrigindo}
                    discreto
                  />
                ) : null}
                {aoEditarObra ? (
                  <BotaoDeAcao
                    rotulo="Editar obra"
                    aoTocar={() => aoEditarObra(obraAlvo.id)}
                    discreto
                  />
                ) : null}
              </View>
            );
          })()
        : null}

      {casamento.situacao === "fora-da-estante" ? (
        <BotaoDeAcao
          rotulo="Adicionar à estante"
          aoTocar={() => aoAdicionar(casamento.nome, casamento.tipos[0] ?? "serie")}
          discreto
        />
      ) : null}

      {casamento.situacao === "sem-nome" ? (
        <BotaoDeAcao rotulo="Vincular a uma obra da estante" aoTocar={aoVincular} discreto />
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
  casamento,
  gravando,
  aoMarcar,
  aoDispensar,
  aoAdicionar,
  aoVincular,
}: {
  v: VistoPersistido;
  casamento: Casamento<Obra>;
  gravando: boolean;
  aoMarcar: (g: Gravacao) => void;
  aoDispensar: () => void;
  aoAdicionar: (nome: string, tipo: NomeDeTipo) => void;
  aoVincular: () => void;
}) {
  const { cor } = useTema();
  const episodio = rotuloDoEpisodio(v);
  const nome =
    (casamento.situacao === "casou" ? casamento.obra.name : null) ??
    v.filme ??
    v.serie ??
    v.tituloDoEpisodio ??
    (episodio || "Sem nome");
  const detalhe = [
    NOME_DO_STREAMING[v.streaming],
    v.tipo === "filme" ? "Filme" : null,
    episodio,
    v.tituloDoEpisodio && v.tituloDoEpisodio !== nome ? v.tituloDoEpisodio : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const gravacao = gravacaoDe(casamento);
  const marcado = v.status === "marcado";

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

      {marcado ? (
        <View
          style={{
            alignSelf: "flex-start",
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: raio.pequeno,
            backgroundColor: tom(cor.green, 0.16),
          }}
        >
          <Text style={{ fontFamily: familias.corpoBold, fontSize: 13, color: cor.green }}>
            Marcado na estante ✓
          </Text>
        </View>
      ) : (
        <View style={{ gap: espaco.apertado }}>
          {gravacao ? (
            <BotaoDeAcao
              rotulo={gravacao.rotulo}
              aoTocar={() => aoMarcar(gravacao)}
              ocupado={gravando}
            />
          ) : casamento.situacao === "varias" ? (
            casamento.obras.map((obra) => {
              const g = gravacaoDe({
                situacao: "casou",
                obra,
                certeza: "nome",
                avanco: avancoDe(v, obra),
              });
              if (!g) return null;
              return (
                <BotaoDeAcao
                  key={obra.id}
                  rotulo={`${obra.name} (${TIPOS[obra.tipo].label}): ${g.rotulo.toLowerCase()}`}
                  aoTocar={() => aoMarcar(g)}
                  ocupado={gravando}
                />
              );
            })
          ) : casamento.situacao === "fora-da-estante" ? (
            <BotaoDeAcao
              rotulo="Adicionar à estante"
              aoTocar={() => aoAdicionar(casamento.nome, casamento.tipos[0] ?? "serie")}
              discreto
            />
          ) : casamento.situacao === "sem-nome" ? (
            <BotaoDeAcao rotulo="Vincular a uma obra da estante" aoTocar={aoVincular} discreto />
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Dispensar ${nome}`}
            onPress={aoDispensar}
            style={{
              minHeight: 40,
              alignSelf: "flex-start",
              justifyContent: "center",
              paddingHorizontal: 4,
            }}
          >
            <Text
              style={{
                fontFamily: familias.corpoSemibold,
                fontSize: tipografia.meta.tamanho,
                color: cor.muted,
                textDecorationLine: "underline",
              }}
            >
              Dispensar
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

// Quantas obras aparecem antes do "Mostrar mais".
const GRUPOS_VISIVEIS = 3;

function JaNaEstante({
  grupos,
  aoTirar,
  aoLimpar,
}: {
  grupos: GrupoDeMarcados[];
  aoTirar: (ids: string[]) => void;
  aoLimpar: () => void;
}) {
  const { cor } = useTema();
  const [aberto, setAberto] = useState(false);
  const visiveis = aberto ? grupos : grupos.slice(0, GRUPOS_VISIVEIS);
  const escondidos = grupos.length - visiveis.length;
  const episodios = grupos.reduce((n, g) => n + g.ids.length, 0);

  const link = {
    fontFamily: familias.corpoSemibold,
    fontSize: tipografia.meta.tamanho,
    color: cor.muted,
    textDecorationLine: "underline" as const,
  };

  return (
    <View style={{ gap: espaco.apertado }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.padrao }}>
        <View style={{ flex: 1 }}>
          <TituloDeSecao>Já na estante</TituloDeSecao>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Limpar a lista do que já está na estante"
          onPress={aoLimpar}
          hitSlop={8}
          style={{ minHeight: 40, justifyContent: "center", paddingHorizontal: 4 }}
        >
          <Text style={link}>Limpar</Text>
        </Pressable>
      </View>

      <Cartao>
        <View style={{ paddingVertical: espaco.apertado }}>
          {visiveis.map((g, i) => (
            <View
              key={g.chave}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: espaco.padrao,
                paddingLeft: espaco.padrao,
                paddingVertical: espaco.apertado,
                borderTopWidth: i === 0 ? 0 : 1,
                borderTopColor: cor.linha,
              }}
            >
              <View
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: 10,
                  backgroundColor: tom(cor.green, 0.16),
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text
                  style={{ color: cor.green, fontFamily: familias.corpoExtrabold, fontSize: 12 }}
                >
                  ✓
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={1}
                  style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }}
                >
                  {g.nome}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.muted }}
                >
                  {g.detalhe}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Tirar ${g.nome} da lista`}
                onPress={() => aoTirar(g.ids)}
                hitSlop={4}
                style={{
                  width: 44,
                  height: 44,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ fontFamily: familias.corpoBold, fontSize: 18, color: cor.muted }}>
                  ×
                </Text>
              </Pressable>
            </View>
          ))}
        </View>
      </Cartao>

      <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.padrao }}>
        <Text style={{ flex: 1, fontFamily: familias.corpo, fontSize: 13, color: cor.muted }}>
          {`${episodios} ${episodios === 1 ? "marcado" : "marcados"}. Tirar da lista não muda nada na estante.`}
        </Text>
        {grupos.length > GRUPOS_VISIVEIS ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setAberto((v) => !v)}
            hitSlop={8}
            style={{ minHeight: 40, justifyContent: "center", paddingHorizontal: 4 }}
          >
            <Text style={link}>{aberto ? "Mostrar menos" : `Mostrar mais ${escondidos}`}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function SeletorDeVinculo({
  visivel,
  obras,
  aoFechar,
  aoEscolher,
}: {
  visivel: boolean;
  obras: readonly Obra[];
  aoFechar: () => void;
  aoEscolher: (obra: Obra) => void;
}) {
  const { cor } = useTema();
  const movimentoReduzido = useMovimentoReduzido();
  const [busca, setBusca] = useState("");

  const candidatas = useMemo(() => {
    const filtradas = filtrarObras(obras, { busca }).filter((o) =>
      TIPOS_DE_STREAMING.includes(o.tipo)
    );
    return [...filtradas].sort((a, b) => {
      const aLendo = a.status === "lendo" ? 0 : 1;
      const bLendo = b.status === "lendo" ? 0 : 1;
      if (aLendo !== bLendo) return aLendo - bLendo;
      return b.atualizadaEm - a.atualizadaEm;
    });
  }, [obras, busca]);

  if (!visivel) return null;

  return (
    <Modal
      visible={visivel}
      transparent
      animationType={entradaDaFolha(movimentoReduzido)}
      onRequestClose={aoFechar}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: "rgba(0, 0, 0, 0.55)",
          justifyContent: "flex-end",
        }}
      >
        <View
          style={{
            maxHeight: "75%",
            backgroundColor: cor.paper,
            borderTopLeftRadius: raio.grande,
            borderTopRightRadius: raio.grande,
            borderTopWidth: borda.padrao,
            borderColor: cor.ink,
            padding: espaco.folgado,
            gap: espaco.padrao,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.padrao }}>
            <Text
              style={{
                flex: 1,
                fontFamily: familias.display,
                fontSize: tipografia.secao.tamanho,
                color: cor.ink,
              }}
            >
              Vincular a uma obra
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fechar seletor de obra"
              onPress={() => {
                setBusca("");
                aoFechar();
              }}
              style={{
                minHeight: 44,
                minWidth: 44,
                alignItems: "flex-end",
                justifyContent: "center",
              }}
            >
              <Text style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.red }}>
                Fechar
              </Text>
            </Pressable>
          </View>

          <TextInput
            value={busca}
            onChangeText={setBusca}
            placeholder="Filtrar séries, animes, doramas ou filmes…"
            placeholderTextColor={cor.muted}
            accessibilityLabel="Filtrar obras para vincular"
            style={{
              minHeight: 44,
              borderWidth: borda.padrao,
              borderColor: cor.ink,
              borderRadius: raio.medio,
              paddingHorizontal: espaco.padrao,
              backgroundColor: cor.surface,
              fontFamily: familias.corpo,
              fontSize: 15,
              color: cor.ink,
            }}
          />

          <ScrollView
            contentContainerStyle={{ gap: espaco.apertado, paddingBottom: espaco.padrao }}
          >
            {candidatas.length === 0 ? (
              <Text style={{ fontFamily: familias.corpo, fontSize: 14, color: cor.muted }}>
                Nenhuma série, anime, dorama ou filme encontrado na estante.
              </Text>
            ) : (
              candidatas.map((obra) => {
                const info = [
                  TIPOS[obra.tipo].label,
                  rotuloDoStatus(obra),
                  obra.temporada !== null ? `T${obra.temporada}` : null,
                  obra.tipo === "filme" ? null : `ep. ${fmtChap(obra.chapter)}`,
                ]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <Pressable
                    key={obra.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Vincular a ${obra.name}`}
                    onPress={() => {
                      setBusca("");
                      aoEscolher(obra);
                    }}
                    style={({ pressed }) => ({
                      minHeight: 52,
                      padding: espaco.padrao,
                      borderRadius: raio.medio,
                      borderWidth: borda.padrao,
                      borderColor: obra.status === "lendo" ? cor.ink : cor.linha,
                      backgroundColor: pressed ? cor.surface2 : cor.surface,
                      justifyContent: "center",
                      gap: 2,
                    })}
                  >
                    <Text
                      numberOfLines={1}
                      style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }}
                    >
                      {obra.name}
                    </Text>
                    <Text style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.muted }}>
                      {info}
                    </Text>
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
