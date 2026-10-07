import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { IconeTipo } from "@/componentes/Icones";

import { entradaDaFolha, useMovimentoReduzido } from "@/design/acessibilidade";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { NOTAS_MINIMAS, ORDENS, type Criterios, type ModoTag } from "@/nucleo/filtros";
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
          <View style={[StyleSheet.absoluteFill, { backgroundColor: cor.ink, opacity: 0.4 }]} />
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
            paddingBottom: insercoes.bottom + espaco.padrao,
          }}
        >
          <ScrollView contentContainerStyle={{ padding: espaco.folgado, gap: espaco.padrao }}>
            <Text
              accessibilityRole="header"
              style={{ fontFamily: familias.display, fontSize: 22, color: cor.ink }}
            >
              FILTROS DA ESTANTE
            </Text>

            <Secao titulo="Ordenar">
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
            style={{
              flexDirection: "row",
              gap: espaco.padrao,
              paddingHorizontal: espaco.folgado,
              paddingTop: espaco.apertado,
            }}
          >
            <Botao rotulo="Limpar" aoTocar={aoLimpar} />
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

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  const { cor } = useTema();
  return (
    <View style={{ gap: espaco.apertado }}>
      <Text
        accessibilityRole="header"
        style={{
          fontFamily: familias.corpoExtrabold,
          fontSize: tipografia.rotulo.tamanho,
          letterSpacing: tipografia.rotulo.espacamento,
          color: cor.muted,
          textTransform: "uppercase",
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
export function Chip({
  rotulo,
  rotuloAcessivel,
  ativo,
  aoTocar,
  icone,
}: {
  rotulo: string;
  rotuloAcessivel?: string;
  ativo: boolean;
  aoTocar: () => void;
  icone?: (tinta: string) => React.ReactNode;
}) {
  const { cor } = useTema();
  const tinta = ativo ? cor.paper : cor.ink;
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
        gap: 6,
        borderWidth: borda.padrao,
        borderColor: cor.ink,
        borderRadius: raio.pilula,
        paddingHorizontal: espaco.padrao,
        backgroundColor: ativo ? cor.ink : cor.surface,
      }}
    >
      {icone ? icone(tinta) : null}
      <Text style={{ fontFamily: familias.corpoExtrabold, fontSize: 13, color: tinta }}>
        {rotulo}
      </Text>
    </Pressable>
  );
}

function Botao({
  rotulo,
  aoTocar,
  principal = false,
}: {
  rotulo: string;
  aoTocar: () => void;
  principal?: boolean;
}) {
  const { cor } = useTema();
  return (
    <Pressable
      onPress={aoTocar}
      accessibilityRole="button"
      style={{
        flex: principal ? 2 : 1,
        minHeight: 48,
        justifyContent: "center",
        alignItems: "center",
        borderWidth: borda.padrao,
        borderColor: cor.ink,
        borderRadius: raio.pilula,
        backgroundColor: principal ? cor.red : cor.surface,
      }}
    >
      <Text
        style={{
          fontFamily: familias.corpoExtrabold,
          fontSize: 15,
          color: principal ? cor.sobreRed : cor.ink,
        }}
      >
        {rotulo}
      </Text>
    </Pressable>
  );
}
