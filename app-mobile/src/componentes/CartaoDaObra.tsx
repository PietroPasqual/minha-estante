import { Pressable, Text, View } from "react-native";

import { BotaoFavorito } from "@/componentes/BotaoFavorito";
import { BotaoReler } from "@/componentes/FimDaLeitura";
import { Capa } from "@/componentes/Capa";
import { Sombra } from "@/componentes/Sombra";
import { useTema } from "@/design/tema";
import {
  borda,
  espaco,
  familias,
  raio,
  status as tokensDeStatus,
  tipografia,
} from "@/design/tokens";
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

// O selo pequeno ao lado do status: a vez da releitura e o volume.
function SeloMiudo({ texto }: { texto: string }) {
  const { cor } = useTema();
  return (
    <Text style={{ fontFamily: familias.corpoExtrabold, fontSize: 10, color: cor.muted }}>
      {texto}
    </Text>
  );
}

function SeloDeStatus({ obra }: { obra: Obra }) {
  const { cor } = useTema();
  return (
    <View
      style={{
        alignSelf: "flex-start",
        backgroundColor: cor[tokensDeStatus[obra.status].cor],
        borderRadius: 4,
        paddingHorizontal: 6,
        paddingVertical: 1,
      }}
    >
      <Text
        style={{
          fontFamily: familias.corpoExtrabold,
          fontSize: 9,
          letterSpacing: 0.5,
          textTransform: "uppercase",
          color: cor.sobreStatus,
        }}
      >
        {tokensDeStatus[obra.status].rotulo}
      </Text>
    </View>
  );
}

// ---------- o card da lista: três alvos lado a lado, e não um dentro do outro ----------
// O card antigo era UM botão ("Abrir X") com o +1 dentro dele. No iOS o
// VoiceOver lê o botão de fora como um elemento só, e o +1 de dentro fica
// inalcançável para quem não enxerga. Aqui abrir, favoritar e avançar são
// irmãos: cada um é um alvo de 44 pt com o próprio nome.
//
// Segurar o alvo de abrir começa a seleção múltipla (Passo 9d), o gesto da
// web no celular. Segurar a estrela ou o +1 não seleciona: são outros
// alvos, como lá.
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

  return (
    <Sombra>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          padding: espaco.padrao,
          gap: espaco.apertado,
        }}
      >
        <Pressable
          onPress={aoAbrir}
          onLongPress={aoSegurar}
          accessibilityRole="button"
          accessibilityLabel={`Abrir ${obra.name}, ${tokensDeStatus[obra.status].rotulo}, ${progresso(obra)}${novosPorExtenso}`}
          style={{ flex: 1, flexDirection: "row", gap: espaco.padrao }}
        >
          <Capa url={obra.coverUrl} nome={obra.name} largura={44} altura={60} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text
              numberOfLines={2}
              style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }}
            >
              {obra.name}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.respiro }}>
              <SeloDeStatus obra={obra} />
              {releitura ? <SeloMiudo texto={releitura} /> : null}
              {volume ? <SeloMiudo texto={volume} /> : null}
              {seloDeNovos ? (
                <Text style={{ fontFamily: familias.corpoExtrabold, fontSize: 10, color: cor.red }}>
                  {seloDeNovos}
                </Text>
              ) : null}
            </View>
            <Text
              style={{
                fontFamily: familias.contador,
                fontSize: tipografia.meta.tamanho,
                color: cor.muted,
              }}
            >
              {progresso(obra)}
            </Text>
          </View>
        </Pressable>
        <BotaoFavorito nome={obra.name} favorita={obra.favorite} aoAlternar={aoFavoritar} />
        {/* Finalizada não mexe no capítulo: no lugar do +1, o Reler. */}
        {capTravado(obra) ? (
          <BotaoReler obra={obra} aoReler={aoReler} />
        ) : (
          <Pressable
            onPress={aoAvancar}
            accessibilityRole="button"
            accessibilityLabel={`Avançar um ${tipo.unidadeLonga.toLowerCase()} de ${obra.name}`}
            style={{
              borderWidth: borda.padrao,
              borderColor: cor.ink,
              borderRadius: raio.pequeno,
              backgroundColor: cor.red,
              paddingHorizontal: espaco.padrao,
              paddingVertical: espaco.apertado,
              minWidth: 48,
              minHeight: 44,
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Text style={{ fontFamily: familias.corpoExtrabold, color: cor.sobreRed }}>+1</Text>
          </Pressable>
        )}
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
