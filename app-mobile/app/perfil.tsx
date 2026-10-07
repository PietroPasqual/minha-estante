import { Stack, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Chip } from "@/componentes/FiltrosDaEstante";
import { IconeDaConquista } from "@/componentes/IconesConquista";
import { Sombra } from "@/componentes/Sombra";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useUserId } from "@/dados/useUserId";
import {
  ESCALA_MAXIMA_DO_SIMBOLO,
  entradaDaFolha,
  useMovimentoReduzido,
} from "@/design/acessibilidade";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { conquistaPorId } from "@/nucleo/conquistas";
import {
  LIMITE_INSIGNIAS,
  TITULO_PADRAO,
  alternar,
  escolhasDoPerfil,
  mover,
  nivelDosTotais,
} from "@/nucleo/perfil";
import { diaMes, useConquistasDaConta } from "@/recursos/conquistas/useConquistasDaConta";
import { fonteDoPerfil, fusoDoAparelho, nomeDaSessao } from "@/recursos/perfil/contexto";
import {
  fraseDaFalhaDoPerfil,
  nivelDaConta,
  nomeDaConta,
  perfilDaConta,
  salvarEscolha,
  type Escolha,
  type LeituraDoNivel,
  type LeituraDoPerfil,
} from "@/recursos/perfil/servico";
import { registrar } from "@/seguranca/logger";

// ---------- o Perfil: nível, título e insígnias (Passo 12c, ADR 0039) ----------
// O alto do Perfil da web (o `HeroCard`, o `TituloCard` e o cartão das
// insígnias das Configurações), numa tela só:
//
// - o nome, o título e as insígnias como os outros os veem;
// - o nível, dos quatro totais que o servidor soma do histórico inteiro;
// - a escolha do título, entre as conquistas abertas;
// - as insígnias: até três, na ordem que a pessoa quer.
//
// As conquistas abertas são as mesmas das Estatísticas (o mesmo hook).
// Trocar o título ou as insígnias só com o servidor respondendo AGORA: a
// gravação não tem fila, e sem as contagens do servidor as conquistas
// sociais pareceriam trancadas — uma troca de insígnia feita assim apagaria
// "Sociável" da lista sem a pessoa pedir.
type Aviso = { texto: string; erro: boolean };

const quando = (iso: string) => diaMes(Date.parse(iso));

export default function Perfil() {
  const { cor } = useTema();
  const userId = useUserId();
  const { stats, erro, servidorRespondeu } = useConquistasDaConta(userId);
  const [perfil, setPerfil] = useState<LeituraDoPerfil | null>(null);
  const [nivel, setNivel] = useState<LeituraDoNivel | null>(null);
  const [nomeDoLogin, setNomeDoLogin] = useState<unknown>(null);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [folhaAberta, setFolhaAberta] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!userId) return undefined;
      let viva = true;
      const fonte = fonteDoPerfil();
      void perfilDaConta(fonte, userId).then((r) => {
        if (viva) setPerfil(r);
      });
      void nivelDaConta(fonte, userId, fusoDoAparelho()).then((r) => {
        if (viva) setNivel(r);
      });
      void nomeDaSessao().then((n) => {
        if (viva) setNomeDoLogin(n);
      });
      return () => {
        viva = false;
      };
    }, [userId])
  );

  const fraco = { fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 };
  const forte = { fontSize: tipografia.corpo.tamanho, color: cor.ink, lineHeight: 24 };

  if (erro) {
    return (
      <Tela titulo="Perfil">
        <Stack.Screen options={{ title: "Perfil" }} />
        <Text accessibilityRole="alert" style={{ ...forte, color: cor.red }}>
          Não foi possível ler a sua estante neste aparelho, e sem ela o app não sabe que conquistas
          você abriu. Feche e abra a tela de novo.
        </Text>
      </Tela>
    );
  }

  if (!stats || !perfil) {
    return (
      <Tela titulo="Perfil">
        <Stack.Screen options={{ title: "Perfil" }} />
        <ActivityIndicator color={cor.ink} accessibilityLabel="Carregando" />
      </Tela>
    );
  }

  const linha = perfil.origem === "nenhuma" ? null : perfil.perfil;
  const escolhas = escolhasDoPerfil(
    { titulo: linha?.titulo ?? null, insignias: linha?.insignias ?? null },
    stats
  );
  const podeTrocar = perfil.origem === "servidor" && linha !== null && servidorRespondeu;
  const travado = !podeTrocar || salvando;

  const salvar = async (campos: Escolha, oQue: string, certo: string) => {
    if (!userId || travado) return;
    setSalvando(true);
    setAviso(null);
    try {
      const novo = await salvarEscolha(fonteDoPerfil(), userId, campos);
      setPerfil({ origem: "servidor", perfil: novo });
      setAviso({ texto: certo, erro: false });
    } catch (e) {
      registrar.aviso(`não deu para salvar ${oQue}`, e);
      setAviso({ texto: fraseDaFalhaDoPerfil(e, oQue), erro: true });
    } finally {
      setSalvando(false);
    }
  };

  const escolherTitulo = (titulo: string) => {
    setFolhaAberta(false);
    if (titulo === escolhas.titulo) return;
    // "Leitor" é o padrão: grava nulo, como na web.
    const valor = titulo === TITULO_PADRAO ? null : titulo;
    void salvar(
      { titulo: valor },
      "o título",
      valor ? `Título alterado para "${valor}".` : "Título de volta ao padrão."
    );
  };

  const gravarInsignias = (insignias: readonly string[]) =>
    void salvar({ insignias: [...insignias] }, "as insígnias", "Insígnias salvas.");

  const trocarInsignia = (id: string) => {
    if (travado) return;
    const nova = alternar(escolhas.insignias, id);
    if (nova === null) {
      setAviso({
        texto: `Você já escolheu ${LIMITE_INSIGNIAS} insígnias. Tire uma para pôr outra.`,
        erro: true,
      });
      return;
    }
    gravarInsignias(nova);
  };

  const nome = nomeDaConta(nomeDoLogin, linha);

  return (
    <Tela titulo="Perfil" contentContainerStyle={{ paddingBottom: espaco.bloco }}>
      <Stack.Screen options={{ title: "Perfil" }} />

      {/* ---------- como os outros veem ----------
          O título aqui é o GUARDADO, como no `HeroCard` da web: quem visita
          não recalcula as conquistas de ninguém, e esta é a prévia do que
          chega a ele. Sem título escolhido, não sai selo. */}
      <Sombra>
        {/* A faixa vermelha no alto do cartão, como os blocos do Perfil do
            site (Passo 16b, ADR 0057). */}
        <View
          style={{
            height: 6,
            backgroundColor: cor.red,
            borderTopLeftRadius: raio.medio - borda.padrao,
            borderTopRightRadius: raio.medio - borda.padrao,
          }}
        />
        {/* ---------- a inicial no quadrado (Passo 16c, ADR 0058) ----------
            O avatar do `HeroCard` do site: a letra numa caixa de borda clara
            com a sombra vermelha. Sem ele, o cartão era só um nome numa
            caixa vazia. A letra é enfeite: o nome vem logo ao lado. */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-start",
            gap: espaco.padrao,
            padding: espaco.padrao,
          }}
        >
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ width: 68, height: 68 }}
          >
            <View
              style={{
                position: "absolute",
                left: 4,
                top: 4,
                width: 64,
                height: 64,
                borderRadius: raio.grande,
                backgroundColor: cor.red,
              }}
            />
            <View
              style={{
                width: 64,
                height: 64,
                borderWidth: borda.padrao,
                borderColor: cor.ink,
                borderRadius: raio.grande,
                backgroundColor: cor.surface,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ fontFamily: familias.display, fontSize: 32, color: cor.ink }}>
                {nome.trim().slice(0, 1).toUpperCase() || "?"}
              </Text>
            </View>
          </View>
          <View style={{ flex: 1, gap: espaco.apertado }}>
            <Text
              accessibilityRole="header"
              style={{
                fontFamily: familias.display,
                fontSize: 34,
                lineHeight: 38,
                textTransform: "uppercase",
                color: cor.ink,
              }}
            >
              {nome}
            </Text>
            {linha?.username ? (
              <Text style={{ fontFamily: familias.contador, fontSize: 13, color: cor.muted }}>
                @{linha.username}
              </Text>
            ) : null}
            {linha?.titulo || escolhas.insignias.length > 0 ? (
              <View
                style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}
              >
                {linha?.titulo ? (
                  <Text
                    accessibilityLabel={`Título: ${linha.titulo}`}
                    style={{
                      fontFamily: familias.corpoExtrabold,
                      fontSize: 12,
                      letterSpacing: 1,
                      textTransform: "uppercase",
                      color: cor.ink,
                      borderWidth: borda.padrao,
                      borderColor: cor.ink,
                      borderRadius: raio.pilula,
                      paddingHorizontal: 10,
                      paddingVertical: 3,
                      backgroundColor: cor.gold,
                      overflow: "hidden",
                    }}
                  >
                    {linha.titulo}
                  </Text>
                ) : null}
                {escolhas.insignias.map((id) => {
                  const c = conquistaPorId(id);
                  return c ? (
                    <View key={id} accessible accessibilityLabel={`Insígnia: ${c.nome}`}>
                      <IconeDaConquista nome={c.nome} trancada={false} tamanho={24} />
                    </View>
                  ) : null;
                })}
              </View>
            ) : null}
          </View>
        </View>
      </Sombra>

      {perfil.origem === "servidor" && linha === null ? (
        <Text style={forte}>
          O seu perfil ainda não existe no servidor: ele nasce na primeira vez que você o salva na
          web. Até lá, o título e as insígnias não têm onde ficar.
        </Text>
      ) : null}
      {perfil.origem === "aparelho" ? (
        <Text style={fraco}>
          Perfil como na última conexão, em {quando(perfil.em)}. Para trocar o título ou as
          insígnias, o app precisa falar com o servidor.
        </Text>
      ) : null}
      {perfil.origem === "nenhuma" ? (
        <Text style={fraco}>
          O perfil vem do servidor: ele aparece quando o app conseguir falar com ele.
        </Text>
      ) : null}
      {perfil.origem === "servidor" && linha && !servidorRespondeu ? (
        <Text style={fraco}>
          Para trocar o título ou as insígnias, o app precisa conferir com o servidor as conquistas
          de amigos, grupos e meta.
        </Text>
      ) : null}

      <TituloDeSecao>Nível</TituloDeSecao>
      <Nivel leitura={nivel} escondido={linha?.mostrarNivel === false} fraco={fraco} />

      <TituloDeSecao>Título</TituloDeSecao>
      <Text style={fraco}>
        Aparece ao lado do seu nome, no alto da estante. Cada conquista desbloqueia um.
      </Text>
      <Pressable
        onPress={() => setFolhaAberta(true)}
        disabled={travado}
        accessibilityRole="button"
        accessibilityLabel={`Título da conta: ${escolhas.titulo}. Trocar`}
        accessibilityState={{ disabled: travado }}
        style={{
          minHeight: 48,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: espaco.padrao,
          borderWidth: borda.padrao,
          borderColor: cor.ink,
          borderRadius: raio.pequeno,
          backgroundColor: travado ? cor.disabledBg : cor.surface,
        }}
      >
        <Text style={{ fontFamily: familias.corpoExtrabold, fontSize: 15, color: cor.ink }}>
          {escolhas.titulo}
        </Text>
        <Text style={{ fontFamily: familias.corpoBold, fontSize: 13, color: cor.muted }}>
          {salvando ? "Salvando…" : "Trocar"}
        </Text>
      </Pressable>
      {escolhas.faltam > 0 ? (
        <Text style={fraco}>
          {escolhas.faltam === 1
            ? "Falta 1 conquista para liberar outro título."
            : `Faltam ${escolhas.faltam} conquistas para liberar outros títulos.`}
        </Text>
      ) : null}

      <TituloDeSecao>Insígnias</TituloDeSecao>
      <Text style={fraco}>
        Até {LIMITE_INSIGNIAS} conquistas ao lado do seu nome, no feed e para quem te vê. Em tela
        estreita aparece só a primeira — por isso a ordem importa.
      </Text>
      {escolhas.insignias.length > 0 ? (
        <View style={{ gap: espaco.apertado }}>
          {escolhas.insignias.map((id, n) => {
            const c = conquistaPorId(id);
            if (!c) return null;
            return (
              <View
                key={id}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: espaco.apertado,
                  borderWidth: borda.padrao,
                  borderColor: cor.linha,
                  borderRadius: raio.pequeno,
                  paddingLeft: espaco.padrao,
                  backgroundColor: cor.surface,
                }}
              >
                <IconeDaConquista nome={c.nome} trancada={false} tamanho={22} />
                <Text
                  style={{ flex: 1, fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }}
                >
                  {`${n + 1}. ${c.nome}`}
                </Text>
                {/* Dois botões em vez de arrastar: arrastar não existe para
                    quem usa leitor de tela e disputa com a rolagem. O nome
                    acessível diz QUAL insígnia se move. */}
                <BotaoPequeno
                  rotulo="↑"
                  acessivel={`Subir ${c.nome}`}
                  desligado={travado || n === 0}
                  aoTocar={() => gravarInsignias(mover(escolhas.insignias, n, n - 1))}
                />
                <BotaoPequeno
                  rotulo="↓"
                  acessivel={`Descer ${c.nome}`}
                  desligado={travado || n === escolhas.insignias.length - 1}
                  aoTocar={() => gravarInsignias(mover(escolhas.insignias, n, n + 1))}
                />
                <BotaoPequeno
                  rotulo="✕"
                  acessivel={`Tirar ${c.nome}`}
                  desligado={travado}
                  aoTocar={() => trocarInsignia(id)}
                />
              </View>
            );
          })}
        </View>
      ) : null}
      {escolhas.disponiveis.length === 0 ? (
        <Text style={fraco}>
          Você ainda não desbloqueou nenhuma conquista. Elas aparecem aqui assim que a primeira
          chegar.
        </Text>
      ) : (
        <View
          style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}
          pointerEvents={travado ? "none" : "auto"}
          accessibilityState={{ disabled: travado }}
        >
          {escolhas.disponiveis.map((id) => {
            const c = conquistaPorId(id);
            if (!c) return null;
            const ligada = escolhas.insignias.includes(id);
            return (
              <Chip
                key={id}
                rotulo={c.nome}
                rotuloAcessivel={`${c.nome}${ligada ? ", escolhida" : ""}`}
                ativo={ligada}
                aoTocar={() => trocarInsignia(id)}
              />
            );
          })}
        </View>
      )}

      {aviso ? (
        <Text
          accessibilityRole={aviso.erro ? "alert" : "text"}
          accessibilityLiveRegion="polite"
          style={{ ...fraco, color: aviso.erro ? cor.red : cor.ink }}
        >
          {aviso.texto}
        </Text>
      ) : null}

      <FolhaDoTitulo
        visivel={folhaAberta}
        titulos={escolhas.titulos}
        atual={escolhas.titulo}
        aoEscolher={escolherTitulo}
        aoFechar={() => setFolhaAberta(false)}
      />
    </Tela>
  );
}

// ---------- o nível ----------
// O `NivelBarra` da web: quanto FALTA, e não quanto já andou — é a pergunta
// de quem olha uma barra. Escondido pela pessoa, não aparece; antes do
// primeiro XP, a web não desenha a barra vazia, e aqui uma frase diz por
// quê.
function Nivel({
  leitura,
  escondido,
  fraco,
}: {
  leitura: LeituraDoNivel | null;
  escondido: boolean;
  fraco: { fontSize: number; color: string; lineHeight: number };
}) {
  const { cor } = useTema();
  if (escondido) {
    return (
      <Text style={fraco}>
        Você escondeu o nível do seu perfil. Ele volta quando você ligar de novo, em Conta →
        Privacidade.
      </Text>
    );
  }
  if (!leitura)
    return <ActivityIndicator color={cor.ink} accessibilityLabel="Carregando o nível" />;
  if (leitura.origem === "nenhuma") {
    return (
      <Text style={fraco}>
        O nível vem do servidor, que soma o seu histórico inteiro: ele aparece quando o app
        conseguir falar com ele.
      </Text>
    );
  }
  if (!leitura.totais) {
    return <Text style={fraco}>O servidor ainda não sabe somar o nível.</Text>;
  }
  const { nivel, xpAtual, xpProximo, progresso } = nivelDosTotais(leitura.totais);
  if (nivel === 1 && xpAtual === 0) {
    return (
      <Text style={fraco}>
        O nível começa no primeiro capítulo, episódio, página ou minuto que você registrar.
      </Text>
    );
  }
  return (
    <View style={{ gap: espaco.respiro }}>
      <View
        style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}
      >
        <Text style={{ fontFamily: familias.contador, fontSize: 22, color: cor.ink }}>
          <Text style={{ fontSize: 13, color: cor.muted }}>Nível </Text>
          {nivel}
        </Text>
        <Text style={{ fontFamily: familias.contador, fontSize: 13, color: cor.muted }}>
          {xpProximo === 0 ? "nível máximo" : `faltam ${xpProximo - xpAtual} XP`}
        </Text>
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Nível"
        accessibilityValue={{
          min: 0,
          max: 100,
          now: progresso,
          text: `Nível ${nivel}, ${xpAtual} de ${xpProximo} XP`,
        }}
        style={{
          height: 10,
          borderWidth: borda.padrao,
          borderColor: cor.ink,
          borderRadius: raio.pilula,
          backgroundColor: cor.surface2,
          overflow: "hidden",
        }}
      >
        <View
          testID="barra-do-nivel"
          style={{ width: `${progresso}%`, height: "100%", backgroundColor: cor.gold }}
        />
      </View>
      {leitura.origem === "aparelho" ? (
        <Text style={fraco}>Como na última conexão, em {quando(leitura.em)}.</Text>
      ) : null}
    </View>
  );
}

function BotaoPequeno({
  rotulo,
  acessivel,
  desligado,
  aoTocar,
}: {
  rotulo: string;
  acessivel: string;
  desligado: boolean;
  aoTocar: () => void;
}) {
  const { cor } = useTema();
  return (
    <Pressable
      onPress={aoTocar}
      disabled={desligado}
      accessibilityRole="button"
      accessibilityLabel={acessivel}
      accessibilityState={{ disabled: desligado }}
      style={{
        width: 44,
        height: 44,
        alignItems: "center",
        justifyContent: "center",
        opacity: desligado ? 0.35 : 1,
      }}
    >
      <Text
        maxFontSizeMultiplier={ESCALA_MAXIMA_DO_SIMBOLO}
        style={{ fontFamily: familias.corpoExtrabold, fontSize: 18, color: cor.ink }}
      >
        {rotulo}
      </Text>
    </Pressable>
  );
}

// ---------- a escolha do título, numa folha ----------
// A web trocou a grade de botões por uma lista que abre (quem abre muitas
// conquistas via a lista inteira toda vez). Aqui é a folha que sobe de
// baixo, a mesma dos filtros da estante: o "voltar" do Android a fecha.
function FolhaDoTitulo({
  visivel,
  titulos,
  atual,
  aoEscolher,
  aoFechar,
}: {
  visivel: boolean;
  titulos: readonly string[];
  atual: string;
  aoEscolher: (titulo: string) => void;
  aoFechar: () => void;
}) {
  const { cor } = useTema();
  const movimentoReduzido = useMovimentoReduzido();
  const insercoes = useSafeAreaInsets();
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
          accessibilityLabel="Fechar a escolha do título"
          style={StyleSheet.absoluteFill}
        >
          <View style={[StyleSheet.absoluteFill, { backgroundColor: cor.ink, opacity: 0.4 }]} />
        </Pressable>
        <View
          accessibilityViewIsModal
          style={{
            maxHeight: "80%",
            backgroundColor: cor.paper,
            borderTopWidth: borda.enfase,
            borderColor: cor.ink,
            borderTopLeftRadius: raio.grande,
            borderTopRightRadius: raio.grande,
            paddingBottom: insercoes.bottom + espaco.padrao,
          }}
        >
          <ScrollView contentContainerStyle={{ padding: espaco.folgado, gap: espaco.apertado }}>
            <Text
              accessibilityRole="header"
              style={{ fontFamily: familias.display, fontSize: 22, color: cor.ink }}
            >
              TÍTULO DA CONTA
            </Text>
            <View accessibilityRole="radiogroup" style={{ gap: espaco.apertado }}>
              {titulos.map((t) => {
                const marcado = t === atual;
                return (
                  <Pressable
                    key={t}
                    onPress={() => aoEscolher(t)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: marcado }}
                    style={{
                      minHeight: 48,
                      justifyContent: "center",
                      paddingHorizontal: espaco.padrao,
                      borderWidth: borda.padrao,
                      borderColor: cor.ink,
                      borderRadius: raio.pequeno,
                      backgroundColor: marcado ? cor.ink : cor.surface,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: familias.corpoExtrabold,
                        fontSize: 15,
                        color: marcado ? cor.paper : cor.ink,
                      }}
                    >
                      {t}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
