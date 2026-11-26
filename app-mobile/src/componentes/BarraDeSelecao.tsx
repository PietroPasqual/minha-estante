import { Pressable, ScrollView, Text, View } from "react-native";

import { ESCALA_MAXIMA_DO_SIMBOLO } from "@/design/acessibilidade";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { ORDEM_DOS_STATUS, STATUS, type NomeDeStatus } from "@/nucleo/tipos";

// ---------- a seleção múltipla (Passo 9d, ADR 0030) ----------
// A `BarraSelecao` da web: quantas estão marcadas, mover para um status,
// favoritar, arquivar, e sair. O "Cancelar" não exclui nada — na web ele
// era um ✕ vermelho sem rótulo, e o dono o leu como exclusão em lote. Aqui
// ele diz o que faz, e não tem a cor de destruir. Exclusão em lote não
// existe, lá nem aqui.
function Acao({
  rotulo,
  rotuloAcessivel,
  desligada,
  aoTocar,
}: {
  rotulo: string;
  rotuloAcessivel: string;
  desligada: boolean;
  aoTocar: () => void;
}) {
  const { cor } = useTema();
  return (
    <Pressable
      onPress={aoTocar}
      disabled={desligada}
      accessibilityRole="button"
      accessibilityLabel={rotuloAcessivel}
      accessibilityState={{ disabled: desligada }}
      style={{
        minHeight: 44,
        justifyContent: "center",
        paddingHorizontal: espaco.padrao,
        borderWidth: borda.padrao,
        borderColor: desligada ? cor.linha : cor.ink,
        borderRadius: raio.pilula,
        backgroundColor: desligada ? cor.disabledBg : cor.surface,
      }}
    >
      <Text
        style={{
          fontFamily: familias.corpoExtrabold,
          fontSize: 13,
          color: desligada ? cor.muted : cor.ink,
        }}
      >
        {rotulo}
      </Text>
    </Pressable>
  );
}

export function BarraDeSelecao({
  marcadas,
  aoMudarStatus,
  aoFavoritar,
  aoArquivar,
  aoCancelar,
}: {
  marcadas: number;
  aoMudarStatus: (status: NomeDeStatus) => void;
  aoFavoritar: () => void;
  aoArquivar: () => void;
  aoCancelar: () => void;
}) {
  const { cor } = useTema();
  const nada = marcadas === 0;
  return (
    <View
      style={{
        borderTopWidth: borda.padrao,
        borderTopColor: cor.ink,
        backgroundColor: cor.surface,
        paddingTop: espaco.apertado,
        paddingBottom: espaco.apertado,
        gap: espaco.apertado,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: espaco.folgado,
          gap: espaco.apertado,
        }}
      >
        <Text
          accessibilityLiveRegion="polite"
          style={{ flex: 1, fontSize: tipografia.corpo.tamanho, color: cor.ink }}
        >
          {nada ? (
            "Toque nas obras para marcar"
          ) : (
            <>
              <Text style={{ fontFamily: familias.contador }}>{marcadas}</Text>
              {marcadas === 1 ? " obra marcada" : " obras marcadas"}
            </>
          )}
        </Text>
        <Acao
          rotulo="✕ Cancelar"
          rotuloAcessivel="Sair da seleção"
          desligada={false}
          aoTocar={aoCancelar}
        />
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: espaco.folgado, gap: espaco.respiro }}
      >
        {ORDEM_DOS_STATUS.map((status) => (
          <Acao
            key={status}
            rotulo={STATUS[status].label}
            rotuloAcessivel={`Mover para ${STATUS[status].label}`}
            desligada={nada}
            aoTocar={() => aoMudarStatus(status)}
          />
        ))}
        <Acao rotulo="★" rotuloAcessivel="Favoritar" desligada={nada} aoTocar={aoFavoritar} />
        <Acao rotulo="Arquivar" rotuloAcessivel="Arquivar" desligada={nada} aoTocar={aoArquivar} />
      </ScrollView>
    </View>
  );
}

// ---------- o card, enquanto se seleciona ----------
// No modo de seleção o toque não chega aos botões de dentro (abrir, ★, +1):
// vira marcar e desmarcar, como na web. Aqui o card inteiro passa a ser UM
// alvo, uma caixa de marcar com o nome da obra, e o de dentro sai do leitor
// de tela — senão ele leria sete botões que não respondem.
export function Marcavel({
  nome,
  marcada,
  aoAlternar,
  children,
}: {
  nome: string;
  marcada: boolean;
  aoAlternar: () => void;
  children: React.ReactNode;
}) {
  const { cor } = useTema();
  return (
    <Pressable
      onPress={aoAlternar}
      accessibilityRole="checkbox"
      accessibilityLabel={nome}
      accessibilityState={{ checked: marcada }}
    >
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ opacity: marcada ? 1 : 0.75 }}
      >
        {children}
      </View>
      {marcada ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: -3,
            left: -3,
            right: -3,
            bottom: -3,
            borderWidth: 3,
            borderColor: cor.red,
            borderRadius: raio.medio,
          }}
        />
      ) : null}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: 4,
          left: 4,
          width: 22,
          height: 22,
          borderRadius: 11,
          borderWidth: borda.padrao,
          borderColor: cor.ink,
          backgroundColor: marcada ? cor.red : cor.surface,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {marcada ? (
          <Text
            maxFontSizeMultiplier={ESCALA_MAXIMA_DO_SIMBOLO}
            style={{ fontFamily: familias.corpoExtrabold, fontSize: 12, color: cor.sobreRed }}
          >
            ✓
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
