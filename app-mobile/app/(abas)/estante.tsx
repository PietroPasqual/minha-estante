import * as Haptics from "expo-haptics";
import { useFocusEffect, useNavigation, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, Pressable, Text, TextInput, View, useWindowDimensions } from "react-native";

import { AvisoComDesfazer } from "@/componentes/AvisoComDesfazer";
import { CartaoDaObra, CartaoDeGrade } from "@/componentes/CartaoDaObra";
import { Chip, FiltrosDaEstante, type MudancaDeFiltro } from "@/componentes/FiltrosDaEstante";
import { Lombada } from "@/componentes/Lombada";
import { Masthead } from "@/componentes/Tela";
import { useUserId } from "@/dados/useUserId";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import {
  chaveDoContexto,
  contarFiltros,
  criarOrdemEstavel,
  filtrarObras,
  tagsVisiveis,
  type Criterios,
} from "@/nucleo/filtros";
import { ABAS, TIPOS, type NomeDeAba, type NomeDeTipo } from "@/nucleo/tipos";
import { avisoDoAvanco, avisoDoReler, type Aviso } from "@/recursos/estante/avisoDoAvanco";
import { ouvirEstante } from "@/recursos/estante/avisos";
import { obterRepositorio } from "@/recursos/estante/contexto";
import type { Obra, Volta } from "@/recursos/estante/repositorio";
import { mensagemDeVazio } from "@/recursos/estante/vazio";
import { registrar } from "@/seguranca/logger";

// ---------- a Estante (Passo 9a, ADR 0027) ----------
// Lê a estante INTEIRA do SQLite uma vez e filtra na memória com
// `filtrarObras`, a regra da web portada e conferida por vetor. Digitar na
// busca não volta ao banco; marcar um capítulo relê e a lista se refaz.
//
// A lista é a própria rolagem da tela (`FlatList`), e não uma lista dentro
// de um `ScrollView`: antes, todo card era montado de uma vez, e a maior
// estante de produção tem 736 obras.
type Modo = "lista" | "grade" | "lombada";

const MODOS: readonly { id: Modo; rotulo: string }[] = [
  { id: "lista", rotulo: "Lista" },
  { id: "grade", rotulo: "Grade" },
  { id: "lombada", rotulo: "Lombadas" },
];

const LARGURA_DA_LOMBADA = 36;

export default function Estante() {
  const { cor } = useTema();
  const router = useRouter();
  const navegacao = useNavigation();
  const userId = useUserId();
  const { width } = useWindowDimensions();
  const [todas, setTodas] = useState<Obra[]>([]);
  const [lida, setLida] = useState(false);
  const [criterios, setCriterios] = useState<Criterios>({});
  const [modo, setModo] = useState<Modo>("lista");
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  // O aviso lembra de QUAL obra ele fala: o desfazer volta aquela, e não a
  // que estiver no topo da lista agora.
  const [aviso, setAviso] = useState<(Aviso & { obraId?: string }) | null>(null);
  const [ordemEstavel] = useState(criarOrdemEstavel);

  // Sem conta não há o que ler: "carregando" é derivado, e não um estado
  // que um efeito desliga.
  const carregando = Boolean(userId) && !lida;

  const recarregar = useCallback(async () => {
    if (!userId) return;
    try {
      const repo = await obterRepositorio();
      setTodas(await repo.todas(userId));
    } catch (erro) {
      registrar.erro("não foi possível ler a estante", erro);
      setAviso({ texto: "Não foi possível ler a estante deste aparelho." });
    } finally {
      setLida(true);
    }
  }, [userId]);

  // Ao voltar do detalhe, o que mudou lá (favorito, status, nota) aparece.
  useFocusEffect(
    useCallback(() => {
      void recarregar();
    }, [recarregar])
  );

  // A descida e a troca de id gravam em segundo plano (avisos.ts).
  useEffect(
    () =>
      ouvirEstante((dono) => {
        if (dono === userId) void recarregar();
      }),
    [recarregar, userId]
  );

  // ---------- quando a ordem congelada é esquecida ----------
  // Na web ela cai quando a estante desmonta (ir ao Social, ao Perfil). No
  // app as abas não desmontam, então a fronteira é TROCAR DE ABA: quem leu
  // dez capítulos no Ler e volta quer ver o que leu no topo. Abrir o
  // detalhe não conta — a pessoa volta para o mesmo lugar da lista. A
  // diferença entre os dois: trocando de aba, o grupo das abas continua em
  // foco; abrindo o detalhe, que é uma tela por cima dele, não.
  useEffect(
    () =>
      navegacao.addListener("blur", () => {
        if (navegacao.getParent()?.isFocused()) ordemEstavel.esquecer();
      }),
    [navegacao, ordemEstavel]
  );

  const visiveis = useMemo(
    () => ordemEstavel.aplicar(filtrarObras(todas, criterios), chaveDoContexto(criterios)),
    [todas, criterios, ordemEstavel]
  );

  // A tag reservada do arquivo nunca vira chip (na web ela vira: ADR 0027).
  const tags = useMemo(
    () =>
      [...new Set(todas.flatMap((o) => tagsVisiveis(o)))].sort((a, b) =>
        a.localeCompare(b, "pt-BR")
      ),
    [todas]
  );

  const mudar = (mudanca: MudancaDeFiltro & { aba?: NomeDeAba; busca?: string }) =>
    setCriterios((c) => ({ ...c, ...mudanca }));
  const limpar = () => setCriterios((c) => ({ ...c, tipo: "", tags: [], notaMin: 0, busca: "" }));

  const abrir = (obra: Obra) => router.push({ pathname: "/obra/[id]", params: { id: obra.id } });

  // ---------- erro dito, e não só registrado ----------
  // A gravação é local e quase nunca falha; quando falhar, a pessoa
  // precisa saber que o toque não ficou (regra 5).
  const comRepo = async (
    oque: string,
    obraId: string,
    tarefa: (repo: Awaited<ReturnType<typeof obterRepositorio>>) => Promise<Aviso | null | void>
  ) => {
    if (!userId) return;
    try {
      const novo = await tarefa(await obterRepositorio());
      setAviso(novo ? { ...novo, obraId } : null);
      await recarregar();
    } catch (erro) {
      registrar.erro(`não foi possível salvar ${oque}`, erro);
      setAviso({ texto: `Não foi possível salvar ${oque}. Tente de novo.` });
    }
  };

  // As regras de fim moram no repositório (ADR 0028); aqui só se conta o
  // resultado: chegou ao fim (com desfazer), esbarrou no total, está travada.
  const avancar = (obra: Obra) => {
    void Haptics.selectionAsync();
    void comRepo("o capítulo", obra.id, async (repo) =>
      avisoDoAvanco(obra, await repo.avancar(userId as string, obra.id))
    );
  };

  const reler = (obra: Obra) => {
    void Haptics.selectionAsync();
    void comRepo("o recomeço", obra.id, async (repo) => {
      const { mudanca, volta } = await repo.reler(userId as string, obra.id);
      return avisoDoReler(obra, mudanca.releituras, volta);
    });
  };

  const desfazer = (obraId: string, volta: Volta) => {
    void Haptics.selectionAsync();
    void comRepo("o desfazer", obraId, async (repo) => {
      await repo.desfazer(userId as string, obraId, volta);
    });
  };

  const favoritar = (obra: Obra) => {
    void Haptics.selectionAsync();
    void comRepo("o favorito", obra.id, async (repo) => {
      await repo.mudarCampos(userId as string, obra.id, { favorite: !obra.favorite });
    });
  };

  const filtrosAtivos = contarFiltros({ ...criterios, busca: "" });
  const vazio = mensagemDeVazio({ carregando, visiveis, todas, criterios });

  const colunas =
    modo === "lista"
      ? 1
      : modo === "grade"
        ? 3
        : Math.max(
            1,
            Math.floor(
              (width - espaco.folgado * 2 + espaco.apertado) /
                (LARGURA_DA_LOMBADA + espaco.apertado)
            )
          );
  const larguraDaGrade = Math.floor((width - espaco.folgado * 2 - espaco.padrao * 2) / 3);

  return (
    <View style={{ flex: 1, backgroundColor: cor.paper }}>
      <Masthead titulo="Estante" />
      <FlatList
        key={`${modo}-${colunas}`}
        data={visiveis}
        numColumns={colunas}
        keyExtractor={(o) => o.id}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={modo === "lombada" ? 60 : 10}
        contentContainerStyle={{ padding: espaco.folgado, paddingBottom: espaco.bloco }}
        columnWrapperStyle={
          colunas > 1 ? { gap: modo === "grade" ? espaco.padrao : espaco.apertado } : undefined
        }
        ItemSeparatorComponent={modo === "lombada" ? SeparadorCurto : SeparadorPadrao}
        ListHeaderComponentStyle={{ marginBottom: espaco.padrao }}
        ListHeaderComponent={
          <CabecalhoDaEstante
            criterios={criterios}
            modo={modo}
            total={visiveis.length}
            carregando={carregando}
            filtrosAtivos={filtrosAtivos}
            aviso={aviso}
            vazio={vazio}
            aoMudar={mudar}
            aoLimpar={limpar}
            aoModo={setModo}
            aoAbrirFiltros={() => setFiltrosAbertos(true)}
            aoAdicionar={() => router.push("/obra/nova")}
            aoFecharAviso={() => setAviso(null)}
            aoDesfazer={
              aviso?.volta && aviso.obraId
                ? () => desfazer(aviso.obraId as string, aviso.volta as Volta)
                : undefined
            }
          />
        }
        renderItem={({ item }) =>
          modo === "lista" ? (
            <CartaoDaObra
              obra={item}
              aoAbrir={() => abrir(item)}
              aoAvancar={() => avancar(item)}
              aoReler={() => reler(item)}
              aoFavoritar={() => favoritar(item)}
            />
          ) : modo === "grade" ? (
            <CartaoDeGrade
              obra={item}
              largura={larguraDaGrade}
              aoAbrir={() => abrir(item)}
              aoFavoritar={() => favoritar(item)}
            />
          ) : (
            <Lombada obra={item} aoAbrir={() => abrir(item)} />
          )
        }
      />
      <FiltrosDaEstante
        visivel={filtrosAbertos}
        criterios={criterios}
        tags={tags}
        total={visiveis.length}
        aoMudar={mudar}
        aoLimpar={limpar}
        aoFechar={() => setFiltrosAbertos(false)}
      />
    </View>
  );
}

const SeparadorPadrao = () => <View style={{ height: espaco.padrao }} />;
const SeparadorCurto = () => <View style={{ height: espaco.apertado }} />;

// ---------- o cabeçalho da lista ----------
// Um componente de verdade, passado como ELEMENTO: uma função anônima no
// `ListHeaderComponent` seria um componente novo a cada renderização, e o
// campo de busca perderia o foco a cada letra digitada.
function CabecalhoDaEstante({
  criterios,
  modo,
  total,
  carregando,
  filtrosAtivos,
  aviso,
  vazio,
  aoMudar,
  aoLimpar,
  aoModo,
  aoAbrirFiltros,
  aoAdicionar,
  aoFecharAviso,
  aoDesfazer,
}: {
  criterios: Criterios;
  modo: Modo;
  total: number;
  carregando: boolean;
  filtrosAtivos: number;
  aviso: Aviso | null;
  vazio: string | null;
  aoMudar: (mudanca: MudancaDeFiltro & { aba?: NomeDeAba; busca?: string }) => void;
  aoLimpar: () => void;
  aoModo: (modo: Modo) => void;
  aoAbrirFiltros: () => void;
  aoAdicionar: () => void;
  aoFecharAviso: () => void;
  aoDesfazer?: () => void;
}) {
  const { cor } = useTema();
  const aba = criterios.aba ?? "todos";
  const tipo = criterios.tipo ?? "";
  const tagsAtivas = criterios.tags ?? [];
  const notaMin = criterios.notaMin ?? 0;

  return (
    <View style={{ gap: espaco.padrao }}>
      {aviso ? (
        <AvisoComDesfazer texto={aviso.texto} aoDesfazer={aoDesfazer} aoFechar={aoFecharAviso} />
      ) : null}

      <View
        style={{
          borderWidth: borda.padrao,
          borderColor: cor.ink,
          borderRadius: raio.pilula,
          paddingHorizontal: espaco.padrao,
          backgroundColor: cor.surface,
        }}
      >
        <TextInput
          value={criterios.busca ?? ""}
          onChangeText={(busca) => aoMudar({ busca })}
          placeholder="Buscar por nome, #tag ou pasta…"
          placeholderTextColor={cor.muted}
          accessibilityLabel="Buscar na estante"
          autoCorrect={false}
          style={{
            fontFamily: familias.corpo,
            fontSize: tipografia.corpo.tamanho,
            color: cor.ink,
            paddingVertical: espaco.apertado,
            minHeight: 44,
          }}
        />
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.respiro }}>
        {ABAS.map((a) => (
          <Chip
            key={a.id}
            rotulo={a.label}
            ativo={a.id === aba}
            aoTocar={() => {
              void Haptics.selectionAsync();
              aoMudar({ aba: a.id });
            }}
          />
        ))}
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}>
        <Text style={{ flex: 1, fontSize: tipografia.meta.tamanho, color: cor.muted }}>
          {carregando ? "Carregando…" : `${total} ${total === 1 ? "obra" : "obras"}`}
        </Text>
        <Pressable
          onPress={aoAbrirFiltros}
          accessibilityRole="button"
          accessibilityLabel={
            filtrosAtivos > 0 ? `Filtros, ${filtrosAtivos} ativos` : "Filtros e ordenação"
          }
          style={{
            minHeight: 44,
            justifyContent: "center",
            paddingHorizontal: espaco.padrao,
            borderWidth: borda.padrao,
            borderColor: cor.ink,
            borderRadius: raio.pilula,
            backgroundColor: filtrosAtivos > 0 ? cor.ink : cor.surface,
          }}
        >
          <Text
            style={{
              fontFamily: familias.corpoExtrabold,
              fontSize: 12,
              color: filtrosAtivos > 0 ? cor.paper : cor.ink,
            }}
          >
            {filtrosAtivos > 0 ? `Filtros (${filtrosAtivos})` : "Filtros"}
          </Text>
        </Pressable>
        <Pressable
          onPress={aoAdicionar}
          accessibilityRole="button"
          accessibilityLabel="Adicionar obra à estante"
          style={{
            minHeight: 44,
            justifyContent: "center",
            paddingHorizontal: espaco.padrao,
            borderWidth: borda.padrao,
            borderColor: cor.ink,
            borderRadius: raio.pilula,
            backgroundColor: cor.red,
          }}
        >
          <Text style={{ fontFamily: familias.corpoExtrabold, fontSize: 12, color: cor.sobreRed }}>
            + Adicionar
          </Text>
        </Pressable>
      </View>

      <View
        accessibilityLabel="Modo de ver a estante"
        style={{ flexDirection: "row", gap: espaco.respiro }}
      >
        {MODOS.map((m) => (
          <Chip key={m.id} rotulo={m.rotulo} ativo={modo === m.id} aoTocar={() => aoModo(m.id)} />
        ))}
      </View>

      {/* Os filtros ativos ficam à vista, cada um com o próprio "tirar" —
          o mesmo papel da Tagbar da web. */}
      {filtrosAtivos > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.respiro }}>
          {tipo ? (
            <Chip
              rotulo={`✕ ${TIPOS[tipo as NomeDeTipo]?.label ?? tipo}`}
              rotuloAcessivel={`Tirar o filtro de tipo ${TIPOS[tipo as NomeDeTipo]?.label ?? tipo}`}
              ativo
              aoTocar={() => aoMudar({ tipo: "" })}
            />
          ) : null}
          {tagsAtivas.map((t) => (
            <Chip
              key={t}
              rotulo={`✕ #${t}`}
              rotuloAcessivel={`Tirar o filtro da tag ${t}`}
              ativo
              aoTocar={() => aoMudar({ tags: tagsAtivas.filter((x) => x !== t) })}
            />
          ))}
          {notaMin > 0 ? (
            <Chip
              rotulo={`✕ ★ ${notaMin}+`}
              rotuloAcessivel={`Tirar o filtro de nota ${notaMin} ou mais`}
              ativo
              aoTocar={() => aoMudar({ notaMin: 0 })}
            />
          ) : null}
          <Chip rotulo="Limpar" ativo={false} aoTocar={aoLimpar} />
        </View>
      ) : null}

      {criterios.mostrarArquivadas ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: espaco.apertado,
            backgroundColor: cor.surface2,
            borderRadius: raio.pequeno,
            padding: espaco.apertado,
          }}
        >
          <Text style={{ flex: 1, fontFamily: familias.corpoBold, fontSize: 13, color: cor.ink }}>
            Vendo o arquivo
          </Text>
          <Chip
            rotulo="Voltar à estante"
            ativo={false}
            aoTocar={() => aoMudar({ mostrarArquivadas: false })}
          />
        </View>
      ) : null}

      {vazio ? (
        <Text style={{ fontSize: tipografia.corpo.tamanho, color: cor.muted, lineHeight: 24 }}>
          {vazio}
        </Text>
      ) : null}
    </View>
  );
}
