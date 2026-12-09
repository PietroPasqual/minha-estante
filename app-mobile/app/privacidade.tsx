import { Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { Chip } from "@/componentes/FiltrosDaEstante";
import { Cartao } from "@/componentes/Cartao";
import { Confirmacao } from "@/componentes/Confirmacao";
import { Interruptor } from "@/componentes/Interruptor";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useUserId } from "@/dados/useUserId";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { VISIBILIDADES, quemVe, sugeridaAEstranhos, type Visibilidade } from "@/nucleo/privacidade";
import { marcarTodasAsNotasDaConta, obterRepositorio } from "@/recursos/estante/contexto";
import { contarNotas, fraseDaFalhaDoLote, fraseDoLote } from "@/recursos/estante/notasEmLote";
import { fonteDoPerfil } from "@/recursos/perfil/contexto";
import {
  privacidadeDaConta,
  salvarPrivacidade,
  type LeituraDaPrivacidade,
  type MudancaDePrivacidade,
} from "@/recursos/perfil/privacidade";
import { fraseDaFalhaDoPerfil } from "@/recursos/perfil/servico";
import { registrar } from "@/seguranca/logger";

// ---------- a Privacidade (Passo 12d, ADR 0040) ----------
// O painel de Privacidade da web, no que é da conta: quem vê o perfil, quem
// vê a estante e se o nível aparece — com os mesmos textos que dizem o
// alcance real de cada escolha, e um resumo de quem vê o quê tirado das
// regras da web (`nucleo/privacidade`, por vetor).
//
// Ficaram de fora o que o feed publica (o feed está fora do escopo), as
// anotações em lote e os bloqueados. O link público da estante tem tela
// própria (Compartilhar), e esta aponta para ela.
//
// Lê só do servidor e grava uma coluna por vez, sem otimismo: o que a tela
// mostra é o que está valendo, ou ela diz que não sabe.
type Aviso = { texto: string; erro: boolean };

const ROTULO: Record<Visibilidade, string> = {
  privado: "Só eu",
  amigos: "Amigos",
  publico: "Qualquer pessoa",
};

const vePartes = (perfil: boolean, estante: boolean) =>
  perfil && estante
    ? "vê o perfil e a estante"
    : perfil
      ? "vê o perfil; a estante, não"
      : estante
        ? "vê a estante; o perfil, não"
        : "não vê nem o perfil nem a estante";

export default function Privacidade() {
  const { cor } = useTema();
  const router = useRouter();
  const userId = useUserId();
  const [leitura, setLeitura] = useState<LeituraDaPrivacidade | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);

  const ler = useCallback(() => {
    if (!userId) return undefined;
    let viva = true;
    void privacidadeDaConta(fonteDoPerfil(), userId).then((r) => {
      if (viva) setLeitura(r);
    });
    return () => {
      viva = false;
    };
  }, [userId]);
  useFocusEffect(ler);

  const fraco = { fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 };
  const forte = { fontSize: tipografia.corpo.tamanho, color: cor.ink, lineHeight: 24 };

  if (!leitura) {
    return (
      <Tela titulo="Privacidade">
        <Stack.Screen options={{ title: "Privacidade" }} />
        <ActivityIndicator color={cor.ink} accessibilityLabel="Carregando" />
      </Tela>
    );
  }

  if (leitura.origem === "nenhuma") {
    return (
      <Tela titulo="Privacidade">
        <Stack.Screen options={{ title: "Privacidade" }} />
        <Text style={forte}>
          A privacidade mora no servidor, e o app não guarda uma cópia: sem conexão, ele não sabe o
          que está valendo agora. Abra de novo com internet.
        </Text>
        <Pressable
          onPress={() => {
            setLeitura(null);
            ler();
          }}
          accessibilityRole="button"
          style={{
            minHeight: 48,
            justifyContent: "center",
            alignItems: "center",
            borderWidth: borda.padrao,
            borderColor: cor.ink,
            borderRadius: raio.medio,
            backgroundColor: cor.surface,
          }}
        >
          <Text style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }}>
            Tentar de novo
          </Text>
        </Pressable>
      </Tela>
    );
  }

  const atual = leitura.privacidade;

  if (!atual) {
    // Sem linha em `perfis`: ninguém vê um perfil que não existe, e a
    // `pode_ver_estante` trata a estante como "amigos" (o padrão do
    // banco). Criar a linha daqui a faria nascer pública — decisão do dono.
    return (
      <Tela titulo="Privacidade">
        <Stack.Screen options={{ title: "Privacidade" }} />
        <Text style={forte}>
          O seu perfil ainda não existe no servidor: ele nasce na primeira vez que você o salva na
          web. Até lá, ninguém vê um perfil seu, e a sua estante vale como &quot;Amigos&quot; —
          amigos e quem está num grupo com você.
        </Text>
        {userId ? <AnotacoesEmLote userId={userId} /> : null}
      </Tela>
    );
  }

  const mudar = async (mudanca: MudancaDePrivacidade, certo: string) => {
    if (!userId || salvando) return;
    setSalvando(true);
    setAviso(null);
    try {
      const nova = await salvarPrivacidade(fonteDoPerfil(), userId, mudanca);
      setLeitura({ origem: "servidor", privacidade: nova });
      setAviso({ texto: certo, erro: false });
    } catch (e) {
      registrar.aviso("não deu para salvar a privacidade", e);
      setAviso({ texto: fraseDaFalhaDoPerfil(e, "a mudança"), erro: true });
    } finally {
      setSalvando(false);
    }
  };

  const escolhas = (valor: Visibilidade, aoEscolher: (v: Visibilidade) => void, grupo: string) => (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={grupo}
      style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}
    >
      {VISIBILIDADES.map((v) => (
        <Chip
          key={v}
          rotulo={ROTULO[v]}
          rotuloAcessivel={`${grupo}: ${ROTULO[v]}`}
          ativo={valor === v}
          aoTocar={() => {
            if (v !== valor && !salvando) aoEscolher(v);
          }}
        />
      ))}
    </View>
  );

  return (
    <Tela titulo="Privacidade" contentContainerStyle={{ paddingBottom: espaco.bloco }}>
      <Stack.Screen options={{ title: "Privacidade" }} />

      <TituloDeSecao>Seu perfil</TituloDeSecao>
      <Text style={fraco}>
        Quem vê o seu nome, o título e as insígnias. Amigos sempre veem: isto decide para quem só
        segue você e para quem não conhece você.
      </Text>
      {escolhas(
        atual.visibilidade,
        (v) => void mudar({ visibilidade: v }, `Seu perfil agora: ${ROTULO[v]}.`),
        "Quem vê seu perfil"
      )}

      <TituloDeSecao>Sua estante</TituloDeSecao>
      <Text style={fraco}>
        Quem vê o que você lê e as suas notas. &quot;Só eu&quot; fecha para os amigos também;
        &quot;Amigos&quot; inclui quem está num grupo com você. Seguir não abre a estante.
      </Text>
      {escolhas(
        atual.estante,
        (v) => void mudar({ estante_visivel: v }, `Sua estante agora: ${ROTULO[v]}.`),
        "Quem vê sua estante"
      )}
      {atual.estante === "privado" ? (
        <View style={{ gap: espaco.apertado }}>
          <Text style={fraco}>
            O link público da estante é separado disto e continua valendo se estiver ligado.
          </Text>
          <Pressable
            onPress={() => router.push("/compartilhar")}
            accessibilityRole="button"
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink }}>
              Ver o link público →
            </Text>
          </Pressable>
        </View>
      ) : null}
      {sugeridaAEstranhos(atual.visibilidade, atual.estante) ? (
        <Text style={{ ...fraco, color: cor.ink }}>
          Com os dois em &quot;Qualquer pessoa&quot;, você pode ser sugerido a quem lê as mesmas
          obras que você. Fechar qualquer um dos dois tira você da lista.
        </Text>
      ) : null}

      <TituloDeSecao>Quem vê o quê</TituloDeSecao>
      <Cartao discreto>
        <View style={{ padding: espaco.padrao, gap: espaco.apertado }}>
          {quemVe(atual.visibilidade, atual.estante).map((p) => (
            <Text key={p.quem} style={forte}>
              <Text style={{ fontFamily: familias.corpoBold }}>{p.quem}</Text>{" "}
              {vePartes(p.perfil, p.estante)}.
            </Text>
          ))}
        </View>
      </Cartao>

      <TituloDeSecao>Nível</TituloDeSecao>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: espaco.padrao,
          minHeight: 48,
        }}
      >
        <Text style={{ ...forte, flex: 1 }}>Mostrar o nível no perfil</Text>
        <Interruptor
          value={atual.mostrarNivel}
          disabled={salvando}
          onValueChange={(v) =>
            void mudar(
              { mostrar_nivel: v },
              v ? "O nível aparece no seu perfil." : "O nível saiu do seu perfil."
            )
          }
          accessibilityLabel="Mostrar o nível no perfil"
        />
      </View>
      <Text style={fraco}>
        Desligado, o número some do seu perfil. Quem já pode ver sua estante continua conseguindo
        somar o quanto você leu — isto tira o número da tela, não do alcance.
      </Text>

      {salvando ? <ActivityIndicator color={cor.ink} accessibilityLabel="Salvando" /> : null}
      {aviso ? (
        <Text
          accessibilityRole={aviso.erro ? "alert" : "text"}
          accessibilityLiveRegion="polite"
          style={{ ...fraco, color: aviso.erro ? cor.red : cor.ink }}
        >
          {aviso.texto}
        </Text>
      ) : null}
      {userId ? <AnotacoesEmLote userId={userId} /> : null}
    </Tela>
  );
}

// ---------- as anotações no perfil, todas de uma vez (Passo 12e, ADR 0041) ----------
// O par da web. Os dois lados não têm o mesmo peso: "Esconder todas" é a
// saída de quem publicou demais e quer tudo fechado AGORA — não pergunta,
// porque fechar não expõe ninguém e hesitar custa caro. "Mostrar todas"
// pergunta, e diz o NÚMERO: publica de uma vez texto que foi escrito quando
// ninguém ia ler.
//
// A anotação não depende da linha de `perfis`: a seção aparece para quem
// tem perfil e para quem não tem.
function AnotacoesEmLote({ userId }: { userId: string }) {
  const { cor } = useTema();
  const [contagem, setContagem] = useState<ReturnType<typeof contarNotas> | null>(null);
  const [rodando, setRodando] = useState(false);
  const [pergunta, setPergunta] = useState<{
    titulo: string;
    texto: string;
    rotuloDaAcao?: string;
  } | null>(null);
  // ---------- a trava da tela é uma referência, e não o estado ----------
  // O "Mostrar" da pergunta do sistema guarda a função do momento em que
  // a pergunta abriu, com `rodando` ainda falso: com o estado como trava, a
  // pergunta esquecida aberta disparava um segundo lote no meio do
  // primeiro (o teste pegou). A referência é a mesma em todo desenho.
  const emCurso = useRef(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);

  const contar = useCallback(() => {
    let viva = true;
    void obterRepositorio()
      .then((repo) => repo.todas(userId))
      .then((obras) => {
        if (viva) setContagem(contarNotas(obras));
      })
      .catch((e: unknown) => registrar.aviso("não deu para contar as anotações", e));
    return () => {
      viva = false;
    };
  }, [userId]);
  useFocusEffect(contar);

  const fraco = { fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 };

  const executar = async (publica: boolean) => {
    if (emCurso.current) return;
    emCurso.current = true;
    setRodando(true);
    setAviso(null);
    try {
      const quantas = await marcarTodasAsNotasDaConta(userId, publica);
      setAviso({ texto: fraseDoLote(quantas, publica), erro: false });
    } catch (e) {
      registrar.aviso("não deu para mudar as anotações em lote", e);
      setAviso({ texto: fraseDaFalhaDoLote(e), erro: true });
    } finally {
      emCurso.current = false;
      setRodando(false);
      contar();
    }
  };

  // A pergunta (ou o aviso, quando não há o que mostrar) é a `Confirmacao`
  // do app, e não o Alert do sistema.
  const confirmarMostrar = () => {
    const n = contagem?.aPublicar ?? 0;
    if (n === 0) {
      setPergunta({
        titulo: "Mostrar as anotações no perfil",
        texto: contagem?.comTexto
          ? "Todas as suas anotações já aparecem no perfil."
          : "Você ainda não escreveu nenhuma anotação.",
      });
      return;
    }
    setPergunta({
      titulo: `Mostrar ${n === 1 ? "1 anotação" : `${n} anotações`} no perfil?`,
      texto:
        "Quem abrir seu perfil no app passa a ler esses textos. Inclui anotação antiga, escrita " +
        "quando ninguém ia ler — vale olhar antes. Dá para esconder tudo de novo aqui, mas o " +
        "que já tiver sido lido não volta atrás.",
      rotuloDaAcao: "Mostrar",
    });
  };

  return (
    <>
      <TituloDeSecao>Anotações no perfil</TituloDeSecao>
      <Text style={fraco}>
        Todas de uma vez. Vale para as obras que já têm anotação escrita. Nenhum texto é criado nem
        apagado — o que muda é quem lê.
      </Text>
      {contagem ? (
        <Text style={fraco}>
          {contagem.comTexto === 0
            ? "Você ainda não escreveu nenhuma anotação."
            : `${contagem.comTexto} ${contagem.comTexto === 1 ? "anotação" : "anotações"}; ${contagem.aEsconder} no perfil agora.`}
        </Text>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
        <BotaoDoLote
          rotulo="Mostrar todas no perfil"
          desligado={rodando}
          aoTocar={confirmarMostrar}
        />
        <BotaoDoLote
          rotulo="Esconder todas"
          desligado={rodando}
          aoTocar={() => void executar(false)}
        />
      </View>
      {rodando ? (
        <ActivityIndicator color={cor.ink} accessibilityLabel="Mudando as anotações" />
      ) : null}
      {aviso ? (
        <Text
          accessibilityRole={aviso.erro ? "alert" : "text"}
          accessibilityLiveRegion="polite"
          style={{ ...fraco, color: aviso.erro ? cor.red : cor.ink }}
        >
          {aviso.texto}
        </Text>
      ) : null}

      <Confirmacao
        visivel={pergunta !== null}
        titulo={pergunta?.titulo ?? ""}
        texto={pergunta?.texto ?? ""}
        rotuloDaAcao={pergunta?.rotuloDaAcao}
        rotuloDaSaida={pergunta?.rotuloDaAcao ? "Cancelar" : "Fechar"}
        aoConfirmar={() => {
          setPergunta(null);
          void executar(true);
        }}
        aoCancelar={() => setPergunta(null)}
      />
    </>
  );
}

function BotaoDoLote({
  rotulo,
  desligado,
  aoTocar,
}: {
  rotulo: string;
  desligado: boolean;
  aoTocar: () => void;
}) {
  const { cor } = useTema();
  return (
    <Pressable
      onPress={aoTocar}
      disabled={desligado}
      accessibilityRole="button"
      accessibilityState={{ disabled: desligado }}
      style={{
        minHeight: 48,
        flexGrow: 1,
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: espaco.padrao,
        borderWidth: borda.padrao,
        borderColor: cor.ink,
        borderRadius: raio.medio,
        backgroundColor: desligado ? cor.disabledBg : cor.surface,
      }}
    >
      <Text style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink }}>{rotulo}</Text>
    </Pressable>
  );
}
