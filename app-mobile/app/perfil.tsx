import { router, Stack, useFocusEffect } from "expo-router";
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

import {
  CabecalhoDoAcervo,
  BotaoVerMais,
  CartaoDasFavoritas,
  CartaoDaSequencia,
  CartaoDeNumeros,
  CartaoDoDiario,
  CartaoLendoAgora,
} from "@/componentes/BlocosDoPerfil";
import {
  AbasDoPerfil,
  BotaoDoCartao,
  CaixaDeAtividade,
  CartaoDoPerfil,
} from "@/componentes/CartoesDoPerfil";
import { Avatar } from "@/componentes/Avatar";
import { Esqueleto } from "@/componentes/Esqueleto";
import { Chip } from "@/componentes/FiltrosDaEstante";
import { BotaoDeAcao } from "@/componentes/Formulario";
import { IconeDaConquista } from "@/componentes/IconesConquista";
import { Tela } from "@/componentes/Tela";
import { useUserId } from "@/dados/useUserId";
import {
  ESCALA_MAXIMA_DO_SIMBOLO,
  entradaDaFolha,
  useMovimentoReduzido,
} from "@/design/acessibilidade";
import { useTema } from "@/design/tema";
import { tom } from "@/design/tom";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { conquistaPorId } from "@/nucleo/conquistas";
import { dataDoPerfil, dataEHoraDoPerfil } from "@/nucleo/datasDoPerfil";
import { obraEmLeitura } from "@/nucleo/lendoAgora";
import { statusEmUso } from "@/nucleo/status";
import {
  LIMITE_INSIGNIAS,
  TITULO_PADRAO,
  alternar,
  escolhasDoPerfil,
  mover,
  nivelDosTotais,
} from "@/nucleo/perfil";
import { TIPOS_ANIME, TIPOS_MANGA, agruparStats } from "@/nucleo/statsPerfil";
import { diaMes, useConquistasDaConta } from "@/recursos/conquistas/useConquistasDaConta";
import type { LinhaLocal } from "@/recursos/leituras/repositorio";
import {
  datasDaSessao,
  fonteDoPerfil,
  fusoDoAparelho,
  leiturasDoPerfil,
  nomeDaSessao,
  type DatasDaSessao,
} from "@/recursos/perfil/contexto";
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
import { guardarAparencia } from "@/recursos/perfil/aparencia";
import { registrar } from "@/seguranca/logger";

// ---------- o Perfil é o Perfil do site (Passo 16e, ADR 0060) ----------
// Era uma tela de ajuste (nível, título e insígnias, desde o Passo 12c,
// ADR 0039). O dono comparou com o site e pediu o Perfil de lá: a pilha de
// cartões com a alça vermelha pendurada, nas duas famílias da web —
//
// - quem a pessoa é e o que está acontecendo: o topo (nome, título,
//   insígnias, nível e as quatro caixinhas), a sequência, o título, as
//   insígnias e o "Lendo agora";
// - o acervo, sob o próprio cabeçalho: os números dos dois grupos, o
//   diário e as favoritas.
//
// A troca do título e das insígnias continua aqui, com a regra de sempre:
// só com o servidor respondendo AGORA. A gravação não tem fila, e sem as
// contagens do servidor as conquistas sociais pareceriam trancadas — uma
// troca de insígnia feita assim apagaria "Sociável" da lista sem a pessoa
// pedir. As conquistas abertas são as mesmas das Estatísticas (o mesmo
// hook).
type Aviso = { texto: string; erro: boolean; onde: "titulo" | "insignias" };

const quando = (iso: string) => diaMes(Date.parse(iso));

export default function Perfil() {
  const userId = useUserId();
  return (
    <Tela titulo="Perfil" contentContainerStyle={{ paddingBottom: espaco.bloco }}>
      <Stack.Screen options={{ title: "Perfil" }} />
      <AbasDoPerfil ativa="perfil" />
      <CorpoDoPerfil userId={userId} />
    </Tela>
  );
}

function CorpoDoPerfil({ userId }: { userId: string | null }) {
  const { cor } = useTema();
  const { obras, todas, leituras, stats, contagens, erro, servidorRespondeu, tentarDeNovo } =
    useConquistasDaConta(userId);
  const [perfil, setPerfil] = useState<LeituraDoPerfil | null>(null);
  const [nivel, setNivel] = useState<LeituraDoNivel | null>(null);
  const [nomeDoLogin, setNomeDoLogin] = useState<unknown>(null);
  const [datas, setDatas] = useState<DatasDaSessao>({ criadaEm: null, ultimoAcesso: null });
  const [recentes, setRecentes] = useState<LinhaLocal[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [folhaAberta, setFolhaAberta] = useState(false);
  const [gradeEscolhida, setGradeAberta] = useState<boolean | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!userId) return undefined;
      let viva = true;
      const fonte = fonteDoPerfil();
      void perfilDaConta(fonte, userId).then((r) => {
        // O topo das abas desenha a mesma foto e moldura (ADR 0067).
        guardarAparencia(userId, r);
        if (viva) setPerfil(r);
      });
      void nivelDaConta(fonte, userId, fusoDoAparelho()).then((r) => {
        if (viva) setNivel(r);
      });
      void nomeDaSessao().then((n) => {
        if (viva) setNomeDoLogin(n);
      });
      void datasDaSessao().then((d) => {
        if (viva) setDatas(d);
      });
      void leiturasDoPerfil(userId).then((l) => {
        if (viva) setRecentes(l);
      });
      return () => {
        viva = false;
      };
    }, [userId])
  );

  const fraco = { fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 };
  const forte = { fontSize: tipografia.corpo.tamanho, color: cor.ink, lineHeight: 24 };

  // ---------- o erro tem saída (Passo 16f, ADR 0061) ----------
  // A tela já tentou de novo sozinha; o botão é a vez da pessoa, sem ter
  // de sair e voltar.
  if (erro) {
    return (
      <View style={{ gap: espaco.padrao }}>
        <Text accessibilityRole="alert" style={{ ...forte, color: cor.red }}>
          Não foi possível ler a sua estante neste aparelho, e sem ela o app não sabe que conquistas
          você abriu. Isso costuma passar quando a sincronização termina.
        </Text>
        <BotaoDoCartao rotulo="Tentar de novo" aoTocar={tentarDeNovo} />
      </View>
    );
  }

  if (!stats || !perfil || !obras || !todas) {
    return (
      <View accessible accessibilityLabel="Carregando" style={{ gap: espaco.padrao }}>
        <View
          style={{
            flexDirection: "row",
            gap: espaco.padrao,
            padding: espaco.padrao,
            borderWidth: borda.fina,
            borderColor: cor.linha,
            borderRadius: raio.medio,
          }}
        >
          <Esqueleto largura={76} altura={76} arredondamento={raio.pequeno} />
          <View style={{ flex: 1, gap: espaco.apertado, justifyContent: "center" }}>
            <Esqueleto largura="75%" altura={28} arredondamento={raio.pequeno} />
            <Esqueleto largura="45%" altura={14} arredondamento={raio.pequeno} />
            <Esqueleto largura="60%" altura={20} arredondamento={raio.pequeno} />
          </View>
        </View>
        <Esqueleto altura={132} />
        <Esqueleto altura={116} />
      </View>
    );
  }

  const linha = perfil.origem === "nenhuma" ? null : perfil.perfil;
  const escolhas = escolhasDoPerfil(
    { titulo: linha?.titulo ?? null, insignias: linha?.insignias ?? null },
    stats
  );
  // Sem nenhuma escolhida, a grade já vem aberta: é o único jeito de começar.
  const gradeAberta = gradeEscolhida ?? escolhas.insignias.length === 0;
  const podeTrocar = perfil.origem === "servidor" && linha !== null && servidorRespondeu;
  const travado = !podeTrocar || salvando;

  const salvar = async (campos: Escolha, oQue: string, certo: string, onde: Aviso["onde"]) => {
    if (!userId || travado) return;
    setSalvando(true);
    setAviso(null);
    try {
      const novo = await salvarEscolha(fonteDoPerfil(), userId, campos);
      setPerfil({ origem: "servidor", perfil: novo });
      setAviso({ texto: certo, erro: false, onde });
    } catch (e) {
      registrar.aviso(`não deu para salvar ${oQue}`, e);
      setAviso({ texto: fraseDaFalhaDoPerfil(e, oQue), erro: true, onde });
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
      valor ? `Título alterado para "${valor}".` : "Título de volta ao padrão.",
      "titulo"
    );
  };

  const gravarInsignias = (insignias: readonly string[]) =>
    void salvar({ insignias: [...insignias] }, "as insígnias", "Insígnias salvas.", "insignias");

  const trocarInsignia = (id: string) => {
    if (travado) return;
    const nova = alternar(escolhas.insignias, id);
    if (nova === null) {
      setAviso({
        texto: `Você já escolheu ${LIMITE_INSIGNIAS} insígnias. Tire uma para pôr outra.`,
        erro: true,
        onde: "insignias",
      });
      return;
    }
    gravarInsignias(nova);
  };

  const nome = nomeDaConta(nomeDoLogin, linha);
  const amigos = contagens?.contagens?.amigos;
  const aVista = obras;
  const lendoAgora = obraEmLeitura(todas, recentes, null);
  const emUso = linha
    ? statusEmUso({
        emoji: linha.statusEmoji,
        texto: linha.statusTexto,
        expiraEm: linha.statusExpiraEm,
      })
    : null;
  const statusDoPerfil = emUso ? [emUso.emoji, emUso.texto].filter(Boolean).join(" ") : null;

  const avisoEm = (onde: Aviso["onde"]) =>
    aviso && aviso.onde === onde ? (
      <Text
        accessibilityRole={aviso.erro ? "alert" : "text"}
        accessibilityLiveRegion="polite"
        style={{ ...fraco, color: aviso.erro ? cor.red : cor.ink }}
      >
        {aviso.texto}
      </Text>
    ) : null;

  return (
    <>
      {/* ---------- o topo: quem é, como os outros veem ----------
          O `HeroCard` da web. O título aqui é o GUARDADO: quem visita não
          recalcula as conquistas de ninguém, e esta é a prévia do que chega
          a ele. Sem título escolhido, não sai selo. */}
      <CartaoDoPerfil alca="Leitor" identidade recolhivel={false}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: espaco.padrao }}>
          {/* A foto quadradinha com a moldura escolhida no site, viva
              (ADR 0067). Sem foto, a inicial; a letra é enfeite: o nome vem
              logo ao lado. A moldura passa 25% da foto para cada lado, e a
              margem guarda esse espaço dentro do cartão. */}
          <View style={{ margin: linha?.moldura ? 19 : 0 }}>
            <Avatar tamanho={76} nome={nome} aparencia={linha} espessura={borda.enfase} />
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            <Text
              accessibilityRole="header"
              style={{
                fontFamily: familias.display,
                fontSize: 30,
                lineHeight: 34,
                color: cor.ink,
              }}
            >
              {nome}
            </Text>
            {linha?.username ? (
              <Text style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.muted }}>
                @{linha.username}
              </Text>
            ) : null}
            {/* O status do site ao lado do nome (Passo 16o, ADR 0069): só
                enquanto vale; o vencido some sem precisar de servidor. */}
            {statusDoPerfil ? (
              <View
                testID="status-do-perfil"
                style={{
                  alignSelf: "flex-start",
                  borderLeftWidth: borda.enfase,
                  borderLeftColor: cor.red,
                  borderRadius: raio.pequeno,
                  backgroundColor: cor.surface2,
                  paddingHorizontal: espaco.apertado,
                  paddingVertical: espaco.respiro,
                }}
              >
                <Text
                  accessibilityLabel={`Status: ${statusDoPerfil}`}
                  style={{ fontFamily: familias.corpo, fontSize: 14, color: cor.ink }}
                >
                  {statusDoPerfil}
                </Text>
              </View>
            ) : null}
            {linha?.titulo || escolhas.insignias.length > 0 ? (
              <View
                style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}
              >
                {linha?.titulo ? (
                  <Text
                    accessibilityLabel={`Título: ${linha.titulo}`}
                    style={{
                      fontFamily: familias.corpoBold,
                      fontSize: 11,
                      letterSpacing: 1,
                      textTransform: "uppercase",
                      color: cor.sobreRed,
                      borderWidth: borda.padrao,
                      borderColor: cor.red,
                      borderRadius: raio.pequeno,
                      paddingHorizontal: 10,
                      paddingVertical: 3,
                      backgroundColor: cor.red,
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
            {datas.criadaEm ? <SeloDeMembro desde={dataDoPerfil(datas.criadaEm)} /> : null}
          </View>
        </View>
        {perfil.origem === "servidor" && linha ? (
          <BotaoDeAcao
            rotulo="Personalizar"
            discreto
            aoTocar={() => router.push("/personalizar")}
          />
        ) : null}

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
            Para trocar o título ou as insígnias, o app precisa conferir com o servidor as
            conquistas de amigos, grupos e meta.
          </Text>
        ) : null}

        {/* O nível fica entre o nome e os números: é o único deles que se
            move. As quatro caixinhas são fatos parados. */}
        <Nivel leitura={nivel} escondido={linha?.mostrarNivel === false} fraco={fraco} />

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
          <CaixaDeAtividade rotulo="Entrou" valor={dataDoPerfil(datas.criadaEm)} />
          <CaixaDeAtividade
            rotulo="Última vez online"
            valor={dataEHoraDoPerfil(datas.ultimoAcesso)}
          />
          <CaixaDeAtividade
            rotulo="Amigos"
            valor={amigos === undefined || amigos === null ? "—" : String(amigos)}
          />
          <CaixaDeAtividade rotulo="Obras na estante" valor={String(todas.length)} />
        </View>
      </CartaoDoPerfil>

      <CartaoDaSequencia leituras={leituras} />

      {/* ---------- o título ----------
          O `TituloCard` da web: a lista que abre, e não a grade de botões
          (quem abre muitas conquistas via a lista inteira toda vez). */}
      <CartaoDoPerfil alca="Título" identidade recolhivel={false}>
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
            borderRadius: raio.medio,
            backgroundColor: travado ? cor.disabledBg : cor.surface,
          }}
        >
          <Text style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }}>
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
        {avisoEm("titulo")}
      </CartaoDoPerfil>

      {/* ---------- as insígnias ----------
          Na web, o cartão mora nas Configurações; aqui fica ao lado do
          título, que é onde a pessoa vê o resultado. */}
      <CartaoDoPerfil alca="Insígnias" identidade recolhivel={false}>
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
                // ---------- o nome não se parte (Passo 16n, ADR 0068) ----------
                // Em tela estreita, os três botões espremiam o nome até
                // partir a palavra ("Apaixon ado"). A linha agora quebra:
                // quando o nome não cabe ao lado, os botões descem.
                <View
                  key={id}
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    alignItems: "center",
                    columnGap: espaco.apertado,
                    borderWidth: borda.padrao,
                    borderColor: cor.ink,
                    borderRadius: raio.medio,
                    paddingLeft: espaco.padrao,
                    backgroundColor: cor.surface,
                  }}
                >
                  <View
                    style={{
                      flexGrow: 1,
                      flexBasis: 140,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: espaco.apertado,
                      minHeight: 44,
                    }}
                  >
                    <IconeDaConquista nome={c.nome} trancada={false} tamanho={22} />
                    <Text
                      style={{
                        flex: 1,
                        fontFamily: familias.corpoBold,
                        fontSize: 15,
                        color: cor.ink,
                      }}
                    >
                      {`${n + 1}. ${c.nome}`}
                    </Text>
                  </View>
                  <View style={{ flexDirection: "row", marginLeft: "auto" }}>
                    {/* Dois botões em vez de arrastar: arrastar não existe
                      para quem usa leitor de tela e disputa com a rolagem.
                      O nome acessível diz QUAL insígnia se move. */}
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
        ) : !gradeAberta ? (
          // Resumido: com as escolhidas à mostra, a grade de todas fica
          // atrás de um toque.
          <BotaoVerMais
            rotulo={`Escolher insígnias (${escolhas.disponiveis.length} liberadas)`}
            aoTocar={() => setGradeAberta(true)}
          />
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
        {gradeAberta && escolhas.insignias.length > 0 ? (
          <BotaoVerMais rotulo="Esconder a lista" aoTocar={() => setGradeAberta(false)} />
        ) : null}
        {avisoEm("insignias")}
      </CartaoDoPerfil>

      <CartaoLendoAgora obra={lendoAgora} />

      {/* ---------- o acervo ----------
          Os números contam a estante inteira (as arquivadas à parte, em
          vermelho); o diário e as favoritas, só o que está à vista: arquivar
          é dizer "não quero mais ver isto". */}
      <CabecalhoDoAcervo total={todas.length} />
      <CartaoDeNumeros
        titulo="Anime, séries & filmes"
        tipoRef="anime"
        dados={agruparStats(todas, TIPOS_ANIME)}
      />
      <CartaoDeNumeros
        titulo="Mangá & livros"
        tipoRef="manga"
        dados={agruparStats(todas, TIPOS_MANGA)}
      />
      <CartaoDoDiario obras={aVista} />
      <CartaoDasFavoritas obras={aVista} />

      <FolhaDoTitulo
        visivel={folhaAberta}
        titulos={escolhas.titulos}
        atual={escolhas.titulo}
        aoEscolher={escolherTitulo}
        aoFechar={() => setFolhaAberta(false)}
      />
    </>
  );
}

// ---------- "Leitor desde" ----------
// O `.perfil-badge-membro` da web: a etiqueta vermelha e a data, numa
// pílula um tom acima do papel (ADR 0062). A data é a de quando a conta
// nasceu.
function SeloDeMembro({ desde }: { desde: string }) {
  const { cor } = useTema();
  return (
    <View
      accessible
      accessibilityLabel={`Leitor desde ${desde}`}
      style={{ alignSelf: "flex-start", maxWidth: "100%" }}
    >
      {/* Encolhe com a coluna: ao lado da moldura, a data passava da borda
          do cartão (Passo 16n). */}
      <View
        style={{
          flexShrink: 1,
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 7,
          borderRadius: raio.pequeno,
          backgroundColor: cor.surface2,
          paddingVertical: 4,
          paddingLeft: 4,
          paddingRight: 10,
        }}
      >
        <Text
          style={{
            fontFamily: familias.corpoBold,
            fontSize: 11,
            letterSpacing: 0.6,
            textTransform: "uppercase",
            color: cor.sobreRed,
            backgroundColor: cor.red,
            borderRadius: raio.pequeno,
            paddingHorizontal: 8,
            paddingVertical: 3,
            overflow: "hidden",
          }}
        >
          Leitor
        </Text>
        <Text
          style={{ flexShrink: 1, fontFamily: familias.corpoBold, fontSize: 13, color: cor.muted }}
        >
          desde {desde}
        </Text>
      </View>
    </View>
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
        <Text style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.muted }}>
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
          borderRadius: raio.pequeno,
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
        style={{ fontFamily: familias.corpoBold, fontSize: 18, color: cor.ink }}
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
          <View style={[StyleSheet.absoluteFill, { backgroundColor: cor.veu }]} />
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
              Título da conta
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
                      borderColor: marcado ? cor.red : cor.ink,
                      borderRadius: raio.medio,
                      backgroundColor: marcado ? tom(cor.red, 0.1) : cor.surface,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: familias.corpoBold,
                        fontSize: 15,
                        color: cor.ink,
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
