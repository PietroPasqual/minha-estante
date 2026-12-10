import { memo, useEffect, useRef } from "react";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { BotaoFavorito } from "@/componentes/BotaoFavorito";
import { BotaoMaisUm } from "@/componentes/BotaoMaisUm";
import { BotaoReler } from "@/componentes/FimDaLeitura";
import { CaixaDeMarcar } from "@/componentes/CaixaDeMarcar";
import { Capa } from "@/componentes/Capa";
import { IconeTipo } from "@/componentes/Icones";
import { Cartao } from "@/componentes/Cartao";
import { useMovimentoReduzido } from "@/design/acessibilidade";
import { useTema } from "@/design/tema";
import { tom } from "@/design/tom";
import {
  borda,
  espaco,
  familias,
  movimento,
  raio,
  status as tokensDeStatus,
  tipografia,
} from "@/design/tokens";
import { capTravado, seloDeReleitura } from "@/nucleo/releitura";
import { fmtChap, rotuloDoStatus, tipoDe } from "@/nucleo/tipos";
import { prefixoDaTemporada, seloDoVolume } from "@/nucleo/volumes";
import type { Obra } from "@/recursos/estante/repositorio";

// A temporada entra na frente só em quem tem temporada (ADR 0030).
const progresso = (obra: Obra) => {
  const tipo = tipoDe(obra);
  const parte = prefixoDaTemporada(obra);
  return obra.lastChapter
    ? `${parte}${fmtChap(obra.chapter)} de ${fmtChap(obra.lastChapter)} ${tipo.unidade}`
    : `${parte}${fmtChap(obra.chapter)} ${tipo.unidade}`;
};

// ---------- os selos (Passo 16b, ADR 0057; ADR 0062) ----------
// As pílulas do Steely, sem caixa alta. O tipo e o resto (releitura,
// volume) vão no fundo neutro; o que falta e o em dia levam o ponto na cor
// da família — o vermelho e o verde como TEXTO sobre o próprio tom
// reprovariam no claro (3,9:1), e o ponto é desenho, que pede só 3:1.
function Selo({ texto, ponto, tipo }: { texto: string; ponto?: string; tipo?: string }) {
  const { cor } = useTema();
  return (
    <View
      style={{
        height: 24,
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        paddingHorizontal: 9,
        borderRadius: raio.pequeno,
        backgroundColor: ponto ? tom(ponto, 0.14) : cor.surface2,
      }}
    >
      {/* O selo do tipo leva o ícone dele, como o `.badge` do cartão do
          site (Passo 16d, ADR 0059). */}
      {tipo ? <IconeTipo tipo={tipo} tamanho={13} cor={cor.ink} /> : null}
      {ponto ? (
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: ponto }} />
      ) : null}
      <Text
        numberOfLines={1}
        style={{ fontFamily: familias.corpoSemibold, fontSize: 12, color: cor.ink }}
      >
        {texto}
      </Text>
    </View>
  );
}

// O status é o `.status-static` do site (Passo 16x, ADR 0073): a pílula
// cheia na cor dele, com a borda na tinta e o nome em caixa alta. A caixa
// alta é só desenho — o texto continua "Em pausa", e é ele que o leitor de
// tela e os testes leem.
function SeloDeStatus({ obra }: { obra: Obra }) {
  const { cor } = useTema();
  return (
    <View
      style={{
        alignSelf: "flex-start",
        height: 24,
        justifyContent: "center",
        backgroundColor: cor[tokensDeStatus[obra.status].cor],
        borderWidth: borda.padrao,
        borderColor: cor.ink,
        borderRadius: raio.pequeno,
        paddingHorizontal: 8,
      }}
    >
      <Text
        style={{
          fontFamily: familias.corpoExtrabold,
          fontSize: 11,
          letterSpacing: 0.6,
          textTransform: "uppercase",
          color: cor.sobreStatus,
        }}
      >
        {rotuloDoStatus(obra)}
      </Text>
    </View>
  );
}

// A barra do Steely: o trilho um tom acima, a parte lida na cor de
// destaque, e verde quando acaba. Sem borda: o trilho já desenha o limite.
function BarraDeProgresso({ obra }: { obra: Obra }) {
  const { cor } = useTema();
  const reduzido = useMovimentoReduzido();
  const parte = obra.lastChapter ? Math.max(0, Math.min(1, obra.chapter / obra.lastChapter)) : 0;
  const progressoSV = useSharedValue(parte);

  useEffect(() => {
    progressoSV.value = reduzido ? parte : withTiming(parte, { duration: movimento.curta });
  }, [parte, reduzido, progressoSV]);

  const estiloBarra = useAnimatedStyle(() => ({
    width: `${Math.round(progressoSV.value * 100)}%`,
  }));

  if (!obra.lastChapter) return null;
  const acabou = parte >= 1;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        height: 8,
        borderRadius: raio.pequeno,
        backgroundColor: cor.surface2,
        overflow: "hidden",
      }}
    >
      <Animated.View
        testID="progresso-da-obra"
        style={[
          {
            height: "100%",
            borderRadius: raio.pequeno,
            backgroundColor: acabou ? cor.green : cor.red,
          },
          estiloBarra,
        ]}
      />
    </View>
  );
}

// ---------- o card da lista: o desenho do site, três alvos irmãos ----------
// O card antigo era UM botão ("Abrir X") com o +1 dentro dele. No iOS o
// VoiceOver lê o botão de fora como um elemento só, e o +1 de dentro fica
// inalcançável para quem não enxerga. Aqui abrir, favoritar e avançar são
// irmãos: cada um é um alvo de 44 pt com o próprio nome.
//
// Segurar o alvo de abrir começa a seleção múltipla (Passo 9d), o gesto da
// web no celular. Segurar a estrela ou o +1 não seleciona: são outros
// alvos, como lá.
//
// O desenho veio do `.card` da web (Passo 16b, ADR 0057), passou pelo
// cartão do Steely (ADR 0062) e voltou ao site (Passo 16x, ADR 0073): a
// faixa do status na borda esquerda, a capa, o nome em Anton e caixa alta
// (o `.card-title display`), os selos, o capítulo em Anton (o `.cap-num`)
// e a barra do quanto falta. A faixa tinha saído porque brigava com o canto
// redondo do Steely; com o canto curto (ADR 0065) ela cabe, como no site,
// e numa lista longa o olho acha o status pela borda antes de ler o selo.
//
// A sombra dura do `.card` do site NÃO veio: no app ela é a marca do que
// registra leitura (o +1 e o "+", ADR 0064), e no cartão inteiro deixaria
// de dizer "aperte aqui".
export const CartaoDaObra = memo(function CartaoDaObra({
  obra,
  aoAbrir,
  aoAvancar,
  aoReler,
  aoFavoritar,
  aoSegurar,
  novos,
  acaoAcessivel,
  ocultarStatus = false,
  marcacao,
}: {
  obra: Obra;
  aoAbrir: () => void;
  aoAvancar: () => void;
  aoReler: () => void;
  aoFavoritar: () => void;
  aoSegurar?: () => void;
  // capítulos que a conferida achou e ainda não foram vistos (ADR 0032)
  novos?: number;
  // O deslize para a esquerda, para quem não arrasta (ADR 0072): o
  // VoiceOver e o TalkBack a oferecem nas ações do cartão.
  acaoAcessivel?: { rotulo: string; aoAcionar: () => void };
  // Quando já estamos numa aba de status específico, oculta a pílula
  // repetida (a faixa lateral de 8px continua presente).
  ocultarStatus?: boolean;
  marcacao?: boolean;
}) {
  const { cor } = useTema();
  const { width } = useWindowDimensions();
  const emSelecao = marcacao !== undefined;
  const estreito = width < 360;
  const reduzido = useMovimentoReduzido();
  const pulsoCap = useSharedValue(1);
  const capAnterior = useRef(obra.chapter);

  useEffect(() => {
    if (obra.chapter > capAnterior.current && !reduzido) {
      pulsoCap.value = withSequence(
        withTiming(1.08, { duration: movimento.curta }),
        withTiming(1, { duration: movimento.curta })
      );
    }
    capAnterior.current = obra.chapter;
  }, [obra.chapter, reduzido, pulsoCap]);

  const estiloCap = useAnimatedStyle(() => ({
    transform: [{ scale: pulsoCap.value }],
  }));

  const tipo = tipoDe(obra);
  const releitura = seloDeReleitura(obra);
  const volume = seloDoVolume(obra);
  // O texto do card da web: "🆕 3 novos". No rótulo do botão vai por
  // extenso, porque o rótulo substitui o texto de dentro para o leitor de tela.
  const temNovos = (novos ?? 0) > 0;
  const seloDeNovos = temNovos ? `🆕 ${fmtChap(novos)} novo${(novos ?? 0) > 1 ? "s" : ""}` : null;
  const novosPorExtenso = temNovos
    ? `, ${fmtChap(novos)} ${tipo.unidadeLonga.toLowerCase()}${(novos ?? 0) > 1 ? "s" : ""} novo${(novos ?? 0) > 1 ? "s" : ""}`
    : "";
  const faltam = obra.lastChapter ? obra.lastChapter - obra.chapter : null;
  const daTemporada = obra.tipo && obra.tipo !== "manga" ? prefixoDaTemporada(obra) : "";

  const selos: { key: string; texto: string; ponto?: string; tipo?: string }[] = [];
  if (seloDeNovos) selos.push({ key: "novos", texto: seloDeNovos, ponto: cor.green });
  if (faltam !== null && faltam > 0) {
    selos.push({ key: "faltam", texto: `Faltam ${fmtChap(faltam)}`, ponto: cor.red });
  } else if (faltam !== null && faltam <= 0) {
    selos.push({ key: "emdia", texto: "Em dia ✓", ponto: cor.green });
  }
  if (obra.tipo && obra.tipo !== "manga") {
    selos.push({
      key: "tipo",
      texto: `${tipo.label}${obra.temporada && tipo.temporadas ? ` · T${obra.temporada}` : ""}`,
      tipo: obra.tipo,
    });
  }
  if (releitura) selos.push({ key: "releitura", texto: `↺ ${releitura}` });
  if (volume) selos.push({ key: "volume", texto: volume });
  const selosVisiveis = selos.slice(0, ocultarStatus ? 3 : 2);

  return (
    <Cartao arredondamento={raio.grande} cor={marcacao ? cor.red : undefined}>
      <View style={{ flexDirection: "row" }}>
        {/* O `.card::before` do site: 8 de cor, com a tinta separando a
            faixa do cartão. É desenho; o status já está no selo e no nome
            do botão de abrir. */}
        <View
          testID="faixa-do-status"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            width: 8,
            backgroundColor: cor[tokensDeStatus[obra.status].cor],
            borderRightWidth: borda.padrao,
            borderRightColor: cor.ink,
          }}
        />
        <View
          style={{
            flex: 1,
            flexDirection: "row",
            padding: estreito ? espaco.apertado : espaco.padrao,
            gap: estreito ? espaco.apertado : espaco.padrao,
          }}
        >
          <Pressable
            testID="capa-do-cartao"
            onPress={aoAbrir}
            onLongPress={aoSegurar}
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ alignSelf: "flex-start" }}
          >
            <Capa
              url={obra.coverUrl}
              nome={obra.name}
              largura={estreito ? 60 : 80}
              altura={estreito ? 88 : 118}
            />
          </Pressable>
          <View style={{ flex: 1, gap: espaco.apertado }}>
            <View>
              <Pressable
                onPress={aoAbrir}
                onLongPress={aoSegurar}
                accessibilityRole="button"
                accessibilityLabel={`Abrir ${obra.name}, ${rotuloDoStatus(obra)}, ${progresso(obra)}${novosPorExtenso}`}
                accessibilityActions={
                  acaoAcessivel ? [{ name: "mover", label: acaoAcessivel.rotulo }] : undefined
                }
                onAccessibilityAction={(e) => {
                  if (e.nativeEvent.actionName === "mover") acaoAcessivel?.aoAcionar();
                }}
                style={{ minHeight: 44, gap: espaco.apertado }}
              >
                {/* Duas linhas, como no site: o Anton é estreito, e cabem
                    bem mais letras que no Space Grotesk na mesma largura. O
                    nome inteiro está no rótulo do botão e na tela da obra. */}
                <Text
                  numberOfLines={2}
                  style={{
                    fontFamily: familias.marca,
                    fontSize: 20,
                    lineHeight: 24,
                    letterSpacing: 0.5,
                    textTransform: "uppercase",
                    color: cor.ink,
                    paddingRight: 40,
                  }}
                >
                  {obra.name}
                </Text>
                {ocultarStatus && selosVisiveis.length === 0 ? null : (
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                    {ocultarStatus ? null : <SeloDeStatus obra={obra} />}
                    {selosVisiveis.map((s) => (
                      <Selo key={s.key} texto={s.texto} ponto={s.ponto} tipo={s.tipo} />
                    ))}
                  </View>
                )}
              </Pressable>
              {emSelecao ? (
                <View style={{ position: "absolute", top: 0, right: 0, zIndex: 1 }}>
                  <CaixaDeMarcar marcada={marcacao} />
                </View>
              ) : (
                <View
                  style={{
                    position: "absolute",
                    top: -espaco.apertado,
                    right: -espaco.apertado,
                    zIndex: 1,
                  }}
                >
                  <BotaoFavorito
                    nome={obra.name}
                    favorita={obra.favorite}
                    aoAlternar={aoFavoritar}
                  />
                </View>
              )}
            </View>
            <View
              style={{
                flexDirection: "row",
                flexWrap: estreito ? "wrap" : "nowrap",
                alignItems: "center",
                gap: estreito ? 6 : espaco.apertado,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: estreito ? 6 : espaco.apertado,
                }}
              >
                <Text
                  style={{
                    fontFamily: familias.corpoBold,
                    fontSize: tipografia.meta.tamanho,
                    color: cor.muted,
                  }}
                >
                  {`${daTemporada}${tipo.unidade}`}
                </Text>
                <Animated.View style={estiloCap}>
                  <Text
                    style={{
                      fontFamily: familias.marca,
                      fontSize: 24,
                      lineHeight: 30,
                      letterSpacing: 0.5,
                      color: cor.ink,
                      borderBottomWidth: capTravado(obra) ? 0 : 3,
                      borderBottomColor: cor.red,
                      minWidth: 26,
                      textAlign: "center",
                    }}
                  >
                    {fmtChap(obra.chapter)}
                  </Text>
                </Animated.View>
                {obra.lastChapter ? (
                  <Text
                    style={{ fontFamily: familias.corpoBold, fontSize: 13.5, color: cor.muted }}
                  >
                    / {fmtChap(obra.lastChapter)}
                  </Text>
                ) : null}
              </View>
              {/* Finalizada não mexe no capítulo: no lugar do +1, o Reler. */}
              <View
                testID="acao-do-cartao"
                pointerEvents={emSelecao ? "none" : "auto"}
                style={{ marginLeft: "auto", opacity: emSelecao ? 0 : 1 }}
              >
                {capTravado(obra) ? (
                  <BotaoReler obra={obra} aoReler={aoReler} />
                ) : (
                  <BotaoMaisUm
                    rotulo={`Avançar um ${tipo.unidadeLonga.toLowerCase()} de ${obra.name}`}
                    aoTocar={aoAvancar}
                  />
                )}
              </View>
            </View>
            <BarraDeProgresso obra={obra} />
          </View>
        </View>
      </View>
      {marcacao ? (
        <View
          testID="borda-da-marcacao"
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            borderWidth: borda.enfase - borda.padrao,
            borderColor: cor.red,
            borderRadius: raio.grande - borda.padrao,
          }}
        />
      ) : null}
    </Cartao>
  );
});

// ---------- a grade: a capa manda ----------
// O terceiro modo da web (`VIEWS = lista, grade, compacto`; aqui o terceiro
// é a lombada, a assinatura do Passo 2). Capa em 2:3, nome em duas linhas
// e o progresso; a estrela fica no canto da capa, irmã do botão de abrir.
export const CartaoDeGrade = memo(function CartaoDeGrade({
  obra,
  largura,
  aoAbrir,
  aoFavoritar,
  aoSegurar,
  marcacao,
}: {
  obra: Obra;
  largura: number;
  aoAbrir: () => void;
  aoFavoritar: () => void;
  aoSegurar?: () => void;
  marcacao?: boolean;
}) {
  const { cor } = useTema();
  const parte = obra.lastChapter ? Math.max(0, Math.min(1, obra.chapter / obra.lastChapter)) : null;
  return (
    <View style={{ width: largura }}>
      <Pressable
        onPress={aoAbrir}
        onLongPress={aoSegurar}
        accessibilityRole="button"
        accessibilityLabel={`Abrir ${obra.name}, ${rotuloDoStatus(obra)}, ${progresso(obra)}`}
        style={{ gap: espaco.respiro }}
      >
        <View style={{ position: "relative" }}>
          <Capa
            url={obra.coverUrl}
            nome={obra.name}
            largura={largura}
            altura={Math.round(largura * 1.5)}
          />
          {marcacao ? (
            <View
              testID="borda-da-marcacao"
              pointerEvents="none"
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                borderWidth: borda.enfase,
                borderColor: cor.red,
                borderRadius: raio.pequeno,
              }}
            />
          ) : null}
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{
              position: "absolute",
              left: 0,
              bottom: parte !== null ? 4 : 0,
              minWidth: 24,
              paddingHorizontal: 5,
              paddingVertical: 1,
              backgroundColor: cor.red,
              borderTopRightRadius: raio.pequeno,
              borderBottomLeftRadius: parte !== null ? 0 : raio.pequeno,
              alignItems: "center",
            }}
          >
            <Text
              style={{ fontFamily: familias.corpoExtrabold, fontSize: 12, color: cor.sobreRed }}
            >
              {fmtChap(obra.chapter)}
            </Text>
          </View>
          {parte !== null ? (
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{
                position: "absolute",
                left: borda.padrao,
                right: borda.padrao,
                bottom: borda.padrao,
                height: 4,
                backgroundColor: cor.veu,
                overflow: "hidden",
              }}
            >
              <View
                style={{
                  width: `${Math.round(parte * 100)}%`,
                  height: "100%",
                  backgroundColor: parte >= 1 ? cor.green : cor.red,
                }}
              />
            </View>
          ) : null}
        </View>
        <View
          style={{
            height: 4,
            borderRadius: 2,
            backgroundColor: cor[tokensDeStatus[obra.status].cor],
          }}
        />
        <Text
          numberOfLines={2}
          style={{
            fontFamily: familias.corpoBold,
            fontSize: 13,
            lineHeight: 17,
            color: cor.ink,
            minHeight: 34,
          }}
        >
          {obra.name}
        </Text>
        <Text
          numberOfLines={1}
          style={{
            fontFamily: familias.corpo,
            fontSize: tipografia.meta.tamanho,
            color: cor.muted,
          }}
        >
          {progresso(obra)}
        </Text>
      </Pressable>
      {marcacao !== undefined ? (
        <View style={{ position: "absolute", top: espaco.respiro, right: espaco.respiro }}>
          <CaixaDeMarcar marcada={marcacao} />
        </View>
      ) : (
        <View style={{ position: "absolute", top: 0, right: 0 }}>
          {/* O `.fav` do Steely: o círculo escuro translúcido no canto da capa. */}
          <View
            style={{
              margin: 2,
              borderRadius: raio.redondo,
              backgroundColor: cor.veu,
            }}
          >
            <BotaoFavorito
              nome={obra.name}
              favorita={obra.favorite}
              aoAlternar={aoFavoritar}
              tamanho={20}
            />
          </View>
        </View>
      )}
    </View>
  );
});
