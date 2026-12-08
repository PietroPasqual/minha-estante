import { Pressable, ScrollView, Text, View, type ViewStyle } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AvatarDoTopo } from "@/componentes/AvatarDoTopo";
import { IconeCasa, IconeVoltar } from "@/componentes/Icones";
import { Marca } from "@/componentes/Marca";
import {
  ControleDeAtualizar,
  PUXAR_LIGADO,
  usePuxarParaAtualizar,
} from "@/componentes/PuxarParaAtualizar";
import { useTema } from "@/design/tema";
import { ALVO_MINIMO, borda, espaco, familias, raio, tipografia } from "@/design/tokens";

type Props = {
  titulo?: string;
  naAba?: boolean;
  comMarca?: boolean;
  ativa?: boolean;
  rodape?: React.ReactNode;
  children?: React.ReactNode;
  contentContainerStyle?: ViewStyle;
  // Com ela, a tela ganha o "puxar para atualizar".
  aoAtualizar?: () => Promise<void>;
};

// ---------- o topo muda com o lugar da tela (Passo 16a, ADR 0056) ----------
// Nas quatro abas, o topo é o nome do lugar e a porta do Perfil. Numa tela
// aberta POR CIMA (a Conta, o Perfil, uma obra), é o "voltar" e o "início":
// a porta da Conta ali empilhava uma Conta nova sobre a outra, e o
// "voltar" do aparelho passava a desfilar o histórico inteiro.
//
// O "início" desempilha tudo e para na Pilha — de qualquer profundidade,
// com um toque.
//
// ---------- o topo é o próprio papel (ADR 0062) ----------
// Como no Steely: nada de faixa escura com textura. A aba abre com o título
// grande à esquerda (a Pilha, que é início, com a marca) e o avatar à
// direita; a tela de cima, com os dois botões quadrados e o título no meio.
//
// ---------- com a borda vermelha do site embaixo (Passo 16y, ADR 0074) ----------
// O `.masthead` do site termina numa borda de 5 na cor de destaque. É a
// assinatura do topo do Estanty, e no app ela também separa o topo fixo
// do que rola por baixo dele, que antes passava sem linha nenhuma. Aqui
// são 4: no celular, 5 pesava. O fundo segue o papel, sem a textura.
// Vale para os dois topos, o da aba e o da tela aberta por cima: o topo é
// o mesmo lugar em todo o app.
const BORDA_DO_TOPO = 4;

export function Masthead({
  titulo,
  naAba = false,
  comMarca = false,
  ativa = true,
}: {
  titulo?: string;
  naAba?: boolean;
  comMarca?: boolean;
  ativa?: boolean;
}) {
  const { cor } = useTema();
  const router = useRouter();
  const inserções = useSafeAreaInsets();

  const irAoInicio = () => router.dismissTo("/");
  // Aberta por um link de fora, a tela não tem para onde voltar: o
  // "voltar" leva ao início, em vez de não fazer nada.
  const voltar = () => (router.canGoBack() ? router.back() : irAoInicio());

  if (naAba) {
    return (
      <View
        testID="topo-da-tela"
        style={{
          paddingTop: inserções.top + espaco.padrao,
          paddingBottom: espaco.apertado,
          paddingHorizontal: espaco.margem,
          flexDirection: "row",
          alignItems: "center",
          gap: espaco.padrao,
          backgroundColor: cor.paper,
          borderBottomWidth: BORDA_DO_TOPO,
          borderBottomColor: cor.red,
        }}
      >
        {comMarca || !titulo ? (
          <Marca tamanho={24} />
        ) : (
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            // O título da aba na Anton, a letra da marca e dos títulos do
            // site (Passo 16j): é onde o app lembra o Estanty da web logo de
            // cara. As telas abertas por cima seguem na Space Grotesk.
            style={{
              flexShrink: 1,
              fontFamily: familias.marca,
              fontSize: 30,
              lineHeight: 38,
              letterSpacing: 0.6,
              textTransform: "uppercase",
              color: cor.ink,
            }}
          >
            {titulo}
          </Text>
        )}
        <View style={{ flex: 1 }} />
        {/* A pessoa do topo abre o Perfil, como no site; as Configurações
            são a outra aba dele (Passo 16e, ADR 0060). */}
        <Pressable
          onPress={() => router.push("/perfil")}
          accessibilityRole="button"
          accessibilityLabel="Perfil"
          style={{
            width: ALVO_MINIMO.android,
            height: ALVO_MINIMO.android,
            alignItems: "center",
            justifyContent: "center",
            marginRight: -4,
          }}
        >
          {({ pressed }) => (
            // A foto quadrada da conta, com a moldura do site (ADR 0067).
            <View style={{ opacity: pressed ? 0.7 : 1 }}>
              <AvatarDoTopo tamanho={40} ativa={ativa} />
            </View>
          )}
        </Pressable>
      </View>
    );
  }

  return (
    <View
      testID="topo-da-tela"
      style={{
        paddingTop: inserções.top + espaco.apertado,
        paddingBottom: espaco.apertado,
        paddingHorizontal: espaco.margem - 4,
        flexDirection: "row",
        alignItems: "center",
        gap: espaco.respiro,
        backgroundColor: cor.paper,
        borderBottomWidth: BORDA_DO_TOPO,
        borderBottomColor: cor.red,
      }}
    >
      <BotaoDoTopo rotulo="Voltar" aoTocar={voltar}>
        <IconeVoltar tamanho={20} cor={cor.ink} />
      </BotaoDoTopo>
      <Text
        accessibilityRole="header"
        numberOfLines={1}
        style={{
          flex: 1,
          textAlign: "center",
          fontFamily: familias.display,
          fontSize: 18,
          lineHeight: 24,
          color: cor.ink,
        }}
      >
        {titulo}
      </Text>
      <BotaoDoTopo rotulo="Início" aoTocar={irAoInicio}>
        <IconeCasa tamanho={20} cor={cor.ink} />
      </BotaoDoTopo>
    </View>
  );
}

// O botão quadrado do Steely: canto médio (ADR 0065), borda fina, a superfície de
// fundo. O alvo do toque é de 48; o quadrado desenhado, de 40.
function BotaoDoTopo({
  rotulo,
  aoTocar,
  children,
}: {
  rotulo: string;
  aoTocar: () => void;
  children: React.ReactNode;
}) {
  const { cor } = useTema();
  return (
    <Pressable
      onPress={aoTocar}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      style={{
        width: ALVO_MINIMO.android,
        height: ALVO_MINIMO.android,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {({ pressed }) => (
        <View
          style={{
            width: 40,
            height: 40,
            alignItems: "center",
            justifyContent: "center",
            borderWidth: borda.padrao,
            borderColor: cor.ink,
            borderRadius: raio.medio,
            backgroundColor: pressed ? cor.surface2 : cor.surface,
          }}
        >
          {children}
        </View>
      )}
    </Pressable>
  );
}

// ---------- o fim da rolagem fica acima da barra do sistema ----------
// O app desenha atrás da barra de navegação do Android (e do indicador do
// iPhone). Nas abas, a barra de abas já reserva esse espaço; numa tela
// aberta por cima, nada reservava — e o último botão ficava embaixo do
// "voltar" do sistema, que levava o toque (o defeito do Perfil, no
// primeiro APK). A folga pedida pela tela soma com a do sistema.
// ---------- a ação principal fica presa embaixo (ADR 0062) ----------
// O `.footer` do Steely: num formulário comprido, o "Adicionar" e o
// "Salvar" moravam no fim da rolagem, e quem preenchia o nome e o status
// tinha de descer a tela inteira para achá-los. O rodapé fica fixo, acima
// da barra do sistema, com a linha fina em cima.
const semAcao = async () => {};

export function Tela({
  titulo,
  naAba = false,
  comMarca = false,
  ativa = true,
  rodape,
  children,
  contentContainerStyle,
  aoAtualizar,
}: Props) {
  const { cor } = useTema();
  const puxar = usePuxarParaAtualizar(aoAtualizar ?? semAcao);
  const inserções = useSafeAreaInsets();
  const { paddingBottom: pedida, ...resto } = contentContainerStyle ?? {};
  const folga = typeof pedida === "number" ? pedida : espaco.secao;

  return (
    <View style={{ flex: 1, backgroundColor: cor.paper }}>
      <Masthead titulo={titulo} naAba={naAba} comMarca={comMarca} ativa={ativa} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        refreshControl={
          PUXAR_LIGADO && aoAtualizar ? <ControleDeAtualizar {...puxar} /> : undefined
        }
        contentContainerStyle={{
          paddingHorizontal: espaco.margem,
          paddingTop: espaco.apertado,
          gap: espaco.folgado,
          ...resto,
          paddingBottom: folga + (naAba || rodape ? 0 : inserções.bottom),
        }}
      >
        {children}
      </ScrollView>
      {rodape ? (
        <View
          testID="rodape-da-tela"
          style={{
            paddingTop: 14,
            paddingHorizontal: espaco.margem,
            paddingBottom: Math.max(inserções.bottom, espaco.folgado),
            gap: espaco.apertado,
            borderTopWidth: borda.padrao,
            borderTopColor: cor.linha,
            backgroundColor: cor.paper,
          }}
        >
          {rodape}
        </View>
      ) : null}
    </View>
  );
}

// ---------- a seção respira antes do título (Passo 16c, ADR 0058) ----------
// Sem folga em cima, o título encostava no cartão de cima e as seções
// pareciam uma lista só. O título é o `h2` do Steely — Space Grotesk, sem
// caixa alta nem o risco vermelho de antes — e pode trazer à direita a
// ação da seção ("Ver tudo"), na cor de destaque.
export function TituloDeSecao({
  children,
  acao,
}: {
  children: string;
  acao?: { rotulo: string; rotuloAcessivel?: string; aoTocar: () => void };
}) {
  const { cor } = useTema();

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: espaco.padrao,
        marginTop: espaco.apertado,
      }}
    >
      <Text
        accessibilityRole="header"
        style={{
          flex: 1,
          fontFamily: tipografia.secao.familia,
          fontSize: tipografia.secao.tamanho,
          lineHeight: tipografia.secao.entrelinha,
          color: cor.ink,
        }}
      >
        {children}
      </Text>
      {acao ? (
        <Pressable
          onPress={acao.aoTocar}
          accessibilityRole="link"
          accessibilityLabel={acao.rotuloAcessivel ?? acao.rotulo}
          hitSlop={12}
          style={{ minHeight: 32, justifyContent: "center" }}
        >
          <Text
            style={{
              fontFamily: familias.corpoSemibold,
              fontSize: 15,
              lineHeight: 20,
              color: cor.red,
            }}
          >
            {acao.rotulo}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
