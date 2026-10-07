import { Pressable, Text, View } from "react-native";

import { BotaoFavorito } from "@/componentes/BotaoFavorito";
import { BotaoReler } from "@/componentes/FimDaLeitura";
import { Capa } from "@/componentes/Capa";
import { Tracejado } from "@/componentes/Pontilhado";
import { Sombra } from "@/componentes/Sombra";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, status as tokensDeStatus } from "@/design/tokens";
import { capTravado, seloDeReleitura } from "@/nucleo/releitura";
import { fmtChap, tipoDe } from "@/nucleo/tipos";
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

// ---------- os selos (Passo 16b, ADR 0057) ----------
// Os `.badge` do card da web: pílulas de 22 de altura, em caixa alta. A
// cor diz a família: o tipo em tinta cheia, o que falta em vermelho, o em
// dia em verde, e o resto (releitura, volume) no fundo neutro.
function Selo({ texto, fundo, tinta }: { texto: string; fundo?: string; tinta?: string }) {
  const { cor } = useTema();
  return (
    <View
      style={{
        height: 22,
        justifyContent: "center",
        paddingHorizontal: 8,
        borderRadius: raio.pilula,
        backgroundColor: fundo ?? cor.surface2,
      }}
    >
      <Text
        numberOfLines={1}
        style={{
          fontFamily: familias.corpoExtrabold,
          fontSize: 10.5,
          letterSpacing: 0.3,
          textTransform: "uppercase",
          color: tinta ?? cor.ink,
        }}
      >
        {texto}
      </Text>
    </View>
  );
}

function SeloDeStatus({ obra }: { obra: Obra }) {
  const { cor } = useTema();
  return (
    <View
      style={{
        alignSelf: "flex-start",
        backgroundColor: cor[tokensDeStatus[obra.status].cor],
        borderWidth: borda.padrao,
        borderColor: cor.ink,
        borderRadius: raio.medio,
        paddingHorizontal: 9,
        paddingVertical: 4,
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
        {tokensDeStatus[obra.status].rotulo}
      </Text>
    </View>
  );
}

// A barra do `.progress` da web: a parte lida na cor de destaque, e verde
// quando acaba.
function BarraDeProgresso({ obra }: { obra: Obra }) {
  const { cor } = useTema();
  if (!obra.lastChapter) return null;
  const parte = Math.max(0, Math.min(1, obra.chapter / obra.lastChapter));
  const acabou = parte >= 1;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        height: 11,
        borderWidth: borda.padrao,
        borderColor: cor.ink,
        borderRadius: raio.medio,
        backgroundColor: cor.surface,
        overflow: "hidden",
      }}
    >
      <View
        testID="progresso-da-obra"
        style={{
          width: `${Math.round(parte * 100)}%`,
          height: "100%",
          backgroundColor: acabou ? cor.green : cor.red,
          borderRightWidth: acabou || parte === 0 ? 0 : borda.padrao,
          borderRightColor: cor.ink,
        }}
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
// O desenho é o `.card` da web (Passo 16b, ADR 0057): a faixa do status na
// borda esquerda, o selo do status e a estrela no alto, a capa com sombra,
// o nome na letra de cartaz, os selos, e no rodapé tracejado o capítulo em
// número grande, com a barra do quanto falta.
export function CartaoDaObra({
  obra,
  aoAbrir,
  aoAvancar,
  aoReler,
  aoFavoritar,
  aoSegurar,
  novos,
}: {
  obra: Obra;
  aoAbrir: () => void;
  aoAvancar: () => void;
  aoReler: () => void;
  aoFavoritar: () => void;
  aoSegurar?: () => void;
  // capítulos que a conferida achou e ainda não foram vistos (ADR 0032)
  novos?: number;
}) {
  const { cor } = useTema();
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

  return (
    <Sombra>
      <View style={{ flexDirection: "row" }}>
        <View
          testID="faixa-do-status"
          style={{
            width: 9,
            backgroundColor: cor[tokensDeStatus[obra.status].cor],
            borderRightWidth: borda.padrao,
            borderRightColor: cor.ink,
            borderTopLeftRadius: raio.medio - borda.padrao,
            borderBottomLeftRadius: raio.medio - borda.padrao,
          }}
        />
        <View style={{ flex: 1, padding: espaco.padrao, gap: espaco.apertado }}>
          <View
            style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}
          >
            <SeloDeStatus obra={obra} />
            <View style={{ marginVertical: -espaco.apertado, marginRight: -espaco.apertado }}>
              <BotaoFavorito nome={obra.name} favorita={obra.favorite} aoAlternar={aoFavoritar} />
            </View>
          </View>
          <Pressable
            onPress={aoAbrir}
            onLongPress={aoSegurar}
            accessibilityRole="button"
            accessibilityLabel={`Abrir ${obra.name}, ${tokensDeStatus[obra.status].rotulo}, ${progresso(obra)}${novosPorExtenso}`}
            style={{ flexDirection: "row", gap: espaco.padrao }}
          >
            <Capa url={obra.coverUrl} nome={obra.name} largura={58} altura={84} comSombra />
            <View style={{ flex: 1, gap: espaco.apertado }}>
              <Text
                numberOfLines={3}
                style={{
                  fontFamily: familias.display,
                  fontSize: 21,
                  lineHeight: 24,
                  textTransform: "uppercase",
                  color: cor.ink,
                }}
              >
                {obra.name}
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {obra.tipo && obra.tipo !== "manga" ? (
                  <Selo
                    texto={`${tipo.label}${obra.temporada && tipo.temporadas ? ` · T${obra.temporada}` : ""}`}
                    fundo={cor.ink}
                    tinta={cor.paper}
                  />
                ) : null}
                {faltam !== null && faltam > 0 ? (
                  <Selo texto={`Faltam ${fmtChap(faltam)}`} fundo={cor.red} tinta={cor.sobreRed} />
                ) : null}
                {faltam !== null && faltam <= 0 ? (
                  <Selo texto="Em dia ✓" fundo={cor.green} tinta={cor.sobreStatus} />
                ) : null}
                {releitura ? <Selo texto={`↺ ${releitura}`} /> : null}
                {volume ? <Selo texto={volume} /> : null}
                {seloDeNovos ? (
                  <Selo texto={seloDeNovos} fundo={cor.green} tinta={cor.sobreStatus} />
                ) : null}
              </View>
            </View>
          </Pressable>
          <Tracejado cor={cor.ink} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}>
            <Text
              style={{
                fontFamily: familias.corpoExtrabold,
                fontSize: 11,
                letterSpacing: 1,
                color: cor.muted,
              }}
            >
              {`${daTemporada}${tipo.unidade}`.toUpperCase()}
            </Text>
            <Text
              style={{
                fontFamily: familias.display,
                fontSize: 27,
                lineHeight: 32,
                color: cor.ink,
                borderBottomWidth: capTravado(obra) ? 0 : 3,
                borderBottomColor: cor.red,
                minWidth: 30,
                textAlign: "center",
              }}
            >
              {fmtChap(obra.chapter)}
            </Text>
            {obra.lastChapter ? (
              <Text style={{ fontFamily: familias.corpoBold, fontSize: 13.5, color: cor.muted }}>
                / {fmtChap(obra.lastChapter)}
              </Text>
            ) : null}
            <View style={{ flex: 1 }} />
            {/* Finalizada não mexe no capítulo: no lugar do +1, o Reler. */}
            {capTravado(obra) ? (
              <BotaoReler obra={obra} aoReler={aoReler} />
            ) : (
              <Pressable
                onPress={aoAvancar}
                accessibilityRole="button"
                accessibilityLabel={`Avançar um ${tipo.unidadeLonga.toLowerCase()} de ${obra.name}`}
                style={({ pressed }) => ({
                  borderWidth: borda.padrao,
                  borderColor: cor.ink,
                  borderRadius: raio.medio,
                  backgroundColor: cor.red,
                  paddingHorizontal: espaco.padrao,
                  minWidth: 56,
                  minHeight: 44,
                  justifyContent: "center",
                  alignItems: "center",
                  transform: pressed ? [{ translateX: 1 }, { translateY: 1 }] : undefined,
                })}
              >
                <Text
                  style={{ fontFamily: familias.corpoExtrabold, fontSize: 16, color: cor.sobreRed }}
                >
                  +1
                </Text>
              </Pressable>
            )}
          </View>
          <BarraDeProgresso obra={obra} />
        </View>
      </View>
    </Sombra>
  );
}

// ---------- a grade: a capa manda ----------
// O terceiro modo da web (`VIEWS = lista, grade, compacto`; aqui o terceiro
// é a lombada, a assinatura do Passo 2). Capa em 2:3, nome em duas linhas
// e o progresso; a estrela fica no canto da capa, irmã do botão de abrir.
export function CartaoDeGrade({
  obra,
  largura,
  aoAbrir,
  aoFavoritar,
  aoSegurar,
}: {
  obra: Obra;
  largura: number;
  aoAbrir: () => void;
  aoFavoritar: () => void;
  aoSegurar?: () => void;
}) {
  const { cor } = useTema();
  return (
    <View style={{ width: largura }}>
      <Pressable
        onPress={aoAbrir}
        onLongPress={aoSegurar}
        accessibilityRole="button"
        accessibilityLabel={`Abrir ${obra.name}, ${tokensDeStatus[obra.status].rotulo}, ${progresso(obra)}`}
        style={{ gap: espaco.respiro }}
      >
        <Capa
          url={obra.coverUrl}
          nome={obra.name}
          largura={largura}
          altura={Math.round(largura * 1.5)}
        />
        <View
          style={{
            height: 4,
            borderRadius: 2,
            backgroundColor: cor[tokensDeStatus[obra.status].cor],
          }}
        />
        <Text
          numberOfLines={2}
          style={{ fontFamily: familias.corpoBold, fontSize: 13, color: cor.ink, minHeight: 34 }}
        >
          {obra.name}
        </Text>
        <Text
          numberOfLines={1}
          style={{ fontFamily: familias.contador, fontSize: 12, color: cor.muted }}
        >
          {progresso(obra)}
        </Text>
      </Pressable>
      <View style={{ position: "absolute", top: 0, right: 0 }}>
        <View
          style={{
            backgroundColor: cor.paper,
            borderBottomLeftRadius: raio.medio,
            borderTopRightRadius: 4,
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
    </View>
  );
}
