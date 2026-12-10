import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { IconeTipo } from "@/componentes/Icones";

import { entradaDaFolha, useMovimentoReduzido } from "@/design/acessibilidade";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import {
  contarFiltros,
  NOTAS_MINIMAS,
  ORDENS,
  type Criterios,
  type ModoTag,
} from "@/nucleo/filtros";
import { TIPOS } from "@/nucleo/tipos";

// ---------- os filtros da estante, numa folha que sobe de baixo ----------
// O mesmo conteúdo da camada de filtros da web (FiltrosCamada.jsx), na
// mesma ordem: ordenar, tipo, tags (com "todas"/"qualquer" só quando há
// mais de uma marcada), nota mínima — mais o "ver arquivadas", que na web
// mora no menu da barra. A folha é o `Modal` do próprio React Native: sem
// dependência nova, e o "voltar" do Android a fecha (`onRequestClose`).
//
// Ela não guarda estado: mostra os critérios que recebe e devolve cada
// mudança. Quem filtra é a tela, com `filtrarObras` — o mesmo número que o
// botão do rodapé promete é o que a lista vai mostrar.
export type MudancaDeFiltro = Partial<
  Pick<Criterios, "ordem" | "tipo" | "tags" | "modoTag" | "notaMin" | "mostrarArquivadas">
>;

export function FiltrosDaEstante({
  visivel,
  criterios,
  tags,
  total,
  aoMudar,
  aoLimpar,
  aoFechar,
}: {
  visivel: boolean;
  criterios: Criterios;
  tags: readonly string[];
  total: number;
  aoMudar: (mudanca: MudancaDeFiltro) => void;
  aoLimpar: () => void;
  aoFechar: () => void;
}) {
  const { cor } = useTema();
  const movimentoReduzido = useMovimentoReduzido();
  const insercoes = useSafeAreaInsets();
  const ordem = criterios.ordem ?? "recent";
  const tipo = criterios.tipo ?? "";
  const ativas = criterios.tags ?? [];
  const notaMin = criterios.notaMin ?? 0;
  const arquivadas = criterios.mostrarArquivadas ?? false;
  const filtrosAtivos = contarFiltros({ ...criterios, busca: "" });
  const nadaParaLimpar = contarFiltros(criterios) === 0;

  const alternarTag = (tag: string) =>
    aoMudar({ tags: ativas.includes(tag) ? ativas.filter((t) => t !== tag) : [...ativas, tag] });

  return (
    <Modal
      visible={visivel}
      transparent
      animationType={entradaDaFolha(movimentoReduzido)}
      onRequestClose={aoFechar}
    >
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable
          onPress={aoFechar}
          accessibilityRole="button"
          accessibilityLabel="Fechar os filtros"
          style={StyleSheet.absoluteFill}
        >
          <View style={[StyleSheet.absoluteFill, { backgroundColor: cor.veu }]} />
        </Pressable>
        <View
          accessibilityViewIsModal
          style={{
            maxHeight: "85%",
            backgroundColor: cor.paper,
            borderTopWidth: borda.enfase,
            borderColor: cor.ink,
            borderTopLeftRadius: raio.grande,
            borderTopRightRadius: raio.grande,
            overflow: "hidden",
          }}
        >
          <ScrollView contentContainerStyle={{ padding: espaco.folgado, gap: espaco.padrao }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: espaco.apertado,
              }}
            >
              <Text
                accessibilityRole="header"
                style={{
                  flexShrink: 1,
                  fontFamily: familias.display,
                  fontSize: 22,
                  color: cor.ink,
                }}
              >
                FILTROS DA ESTANTE
              </Text>
              {filtrosAtivos > 0 ? (
                <View
                  testID="selo-de-ativos"
                  accessible
                  accessibilityLabel={`${filtrosAtivos} ${filtrosAtivos === 1 ? "filtro ativo" : "filtros ativos"}`}
                  style={{
                    backgroundColor: cor.red,
                    borderRadius: raio.pequeno,
                    paddingHorizontal: espaco.apertado,
                    paddingVertical: 3,
                  }}
                >
                  <Text
                    style={{ fontFamily: familias.corpoBold, fontSize: 12, color: cor.sobreRed }}
                  >
                    {filtrosAtivos === 1 ? "1 ativo" : `${filtrosAtivos} ativos`}
                  </Text>
                </View>
              ) : null}
            </View>

            <Secao titulo="Ordenar" semDivisor>
              {ORDENS.map((o) => (
                <Chip
                  key={o.id}
                  rotulo={o.rotulo}
                  ativo={ordem === o.id}
                  aoTocar={() => aoMudar({ ordem: o.id })}
                />
              ))}
            </Secao>

            <Secao titulo="Tipo">
              {/* "Todos" é um chip como os outros: desfazer o filtro não
                  depende de lembrar que ele é a ausência de escolha. */}
              <Chip rotulo="Todos" ativo={tipo === ""} aoTocar={() => aoMudar({ tipo: "" })} />
              {Object.entries(TIPOS).map(([id, t]) => (
                <Chip
                  key={id}
                  rotulo={t.label}
                  icone={(tinta) => <IconeTipo tipo={id} tamanho={16} cor={tinta} />}
                  ativo={tipo === id}
                  aoTocar={() => aoMudar({ tipo: tipo === id ? "" : id })}
                />
              ))}
            </Secao>

            {tags.length > 0 ? (
              <Secao titulo="Tags">
                {tags.map((t) => (
                  <Chip
                    key={t}
                    rotulo={`#${t}`}
                    ativo={ativas.includes(t)}
                    aoTocar={() => alternarTag(t)}
                  />
                ))}
              </Secao>
            ) : null}
            {/* Com uma tag só, "todas" e "qualquer uma" dão o mesmo
                resultado; um controle que não muda nada é ruído. */}
            {ativas.length > 1 ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
                {(
                  [
                    ["e", "Todas as tags"],
                    ["ou", "Qualquer tag"],
                  ] as const satisfies readonly (readonly [ModoTag, string])[]
                ).map(([id, rotulo]) => (
                  <Chip
                    key={id}
                    rotulo={rotulo}
                    ativo={(criterios.modoTag ?? "e") === id}
                    aoTocar={() => aoMudar({ modoTag: id })}
                  />
                ))}
              </View>
            ) : null}

            <Secao titulo="Nota mínima">
              <Chip
                rotulo="Qualquer nota"
                ativo={notaMin === 0}
                aoTocar={() => aoMudar({ notaMin: 0 })}
              />
              {NOTAS_MINIMAS.map((n) => (
                <Chip
                  key={n}
                  rotulo={`★ ${n}+`}
                  rotuloAcessivel={`Nota ${n} ou mais`}
                  ativo={notaMin === n}
                  aoTocar={() => aoMudar({ notaMin: n })}
                />
              ))}
            </Secao>

            <Secao titulo="Arquivo">
              <Chip
                rotulo="Ver só as arquivadas"
                ativo={arquivadas}
                aoTocar={() => aoMudar({ mostrarArquivadas: !arquivadas })}
              />
            </Secao>
          </ScrollView>

          <View
            testID="rodape-dos-filtros"
            style={{
              flexDirection: "row",
              gap: espaco.padrao,
              paddingHorizontal: espaco.folgado,
              paddingTop: espaco.padrao,
              paddingBottom: insercoes.bottom + espaco.padrao,
              borderTopWidth: borda.fina,
              borderTopColor: cor.linha,
              backgroundColor: cor.paper,
            }}
          >
            <Botao rotulo="Limpar" aoTocar={aoLimpar} discreto={nadaParaLimpar} />
            <Botao
              rotulo={total === 1 ? "Ver 1 obra" : `Ver ${total} obras`}
              aoTocar={aoFechar}
              principal
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Secao({
  titulo,
  semDivisor = false,
  children,
}: {
  titulo: string;
  semDivisor?: boolean;
  children: React.ReactNode;
}) {
  const { cor } = useTema();
  return (
    <View
      testID={`secao-${titulo}`}
      style={{
        gap: espaco.apertado,
        paddingTop: semDivisor ? 0 : espaco.padrao,
        borderTopWidth: semDivisor ? 0 : borda.fina,
        borderTopColor: cor.linha,
      }}
    >
      <Text
        accessibilityRole="header"
        style={{
          fontFamily: familias.corpoBold,
          fontSize: tipografia.meta.tamanho,
          color: cor.muted,
        }}
      >
        {titulo}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
        {children}
      </View>
    </View>
  );
}

// O chip é um botão com estado: `selected` é o que o leitor de tela
// anuncia, e a cor invertida é o que os olhos veem. 44 pt de altura mínima.
// O ícone (o do tipo, como no site) vem antes do texto, na mesma tinta
// dele (Passo 16d, ADR 0059). Para o leitor de tela, só o nome.
//
// As cores são as do `.chip` e do `.tagchip` do site (ADR 0075): a borda
// e a letra na tinta; escolhido, ele se enche da tinta com a letra no
// papel (`.chip.on`, `.tagchip.on`). A letra não foi para a caixa alta do
// `.chip`: o filtro do site usa o `.tagchip`, que não tem, e as tags são
// texto da pessoa. O vermelho só entra onde o
// site também o põe — o "Mapa | Colunas" das Estatísticas
// (`.chart-vista.on`) —, e a cor do status, no status (`.chip.on.c-lendo`
// e os outros): os dois chegam por `corAtiva`. A Nova obra usa este mesmo
// chip; antes havia uma cópia lá, com o vermelho de fundo.
export function Chip({
  rotulo,
  rotuloAcessivel,
  ativo,
  aoTocar,
  icone,
  corAtiva,
  tintaAtiva,
  grade = false,
}: {
  rotulo: string;
  rotuloAcessivel?: string;
  ativo: boolean;
  aoTocar: () => void;
  icone?: (tinta: string) => React.ReactNode;
  /** O fundo do chip escolhido, quando ele quer dizer algo (status, vermelho). */
  corAtiva?: string;
  /** A letra sobre `corAtiva`; o padrão é a `sobreStatus`. O dourado pede a `sobreGold`. */
  tintaAtiva?: string;
  /** Duas colunas, com o texto no meio (a Nova obra). */
  grade?: boolean;
}) {
  const { cor } = useTema();
  const fundo = ativo ? (corAtiva ?? cor.ink) : cor.surface;
  const tinta = ativo ? (corAtiva ? (tintaAtiva ?? cor.sobreStatus) : cor.paper) : cor.ink;
  return (
    <Pressable
      onPress={aoTocar}
      accessibilityRole="button"
      accessibilityLabel={rotuloAcessivel ?? rotulo}
      accessibilityState={{ selected: ativo }}
      style={{
        minHeight: 44,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: grade ? "center" : undefined,
        flexBasis: grade ? "47%" : undefined,
        flexGrow: grade ? 1 : undefined,
        gap: 6,
        borderWidth: borda.padrao,
        borderColor: cor.ink,
        borderRadius: raio.pequeno,
        paddingHorizontal: 14,
        backgroundColor: fundo,
      }}
    >
      {icone ? icone(tinta) : null}
      <Text style={{ fontFamily: familias.corpoBold, fontSize: 13, color: tinta }}>{rotulo}</Text>
    </Pressable>
  );
}

function Botao({
  rotulo,
  aoTocar,
  principal = false,
  discreto = false,
}: {
  rotulo: string;
  aoTocar: () => void;
  principal?: boolean;
  discreto?: boolean;
}) {
  const { cor } = useTema();
  return (
    <Pressable
      onPress={aoTocar}
      accessibilityRole="button"
      style={{
        flex: principal ? 2 : 1,
        minHeight: 48,
        borderWidth: borda.padrao,
        borderColor: discreto ? cor.contorno : cor.ink,
        borderRadius: raio.medio,
        overflow: "hidden",
      }}
    >
      {({ pressed }) => (
        <View
          testID={`fundo-${rotulo}`}
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
            backgroundColor: principal ? cor.red : pressed ? cor.surface2 : cor.surface,
            opacity: principal && pressed ? 0.85 : 1,
          }}
        >
          <Text
            style={{
              fontFamily: familias.corpoBold,
              fontSize: 15,
              color: principal ? cor.sobreRed : discreto ? cor.muted : cor.ink,
            }}
          >
            {rotulo}
          </Text>
        </View>
      )}
    </Pressable>
  );
}
