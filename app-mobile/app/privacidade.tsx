import { Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, Switch, Text, View } from "react-native";

import { Chip } from "@/componentes/FiltrosDaEstante";
import { Sombra } from "@/componentes/Sombra";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useUserId } from "@/dados/useUserId";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { VISIBILIDADES, quemVe, sugeridaAEstranhos, type Visibilidade } from "@/nucleo/privacidade";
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
            borderRadius: raio.pilula,
            backgroundColor: cor.surface,
          }}
        >
          <Text style={{ fontFamily: familias.corpoExtrabold, fontSize: 15, color: cor.ink }}>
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
            <Text style={{ fontFamily: familias.corpoExtrabold, fontSize: 14, color: cor.ink }}>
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
      <Sombra>
        <View style={{ padding: espaco.padrao, gap: espaco.apertado }}>
          {quemVe(atual.visibilidade, atual.estante).map((p) => (
            <Text key={p.quem} style={forte}>
              <Text style={{ fontFamily: familias.corpoBold }}>{p.quem}</Text>{" "}
              {vePartes(p.perfil, p.estante)}.
            </Text>
          ))}
        </View>
      </Sombra>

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
        <Switch
          value={atual.mostrarNivel}
          disabled={salvando}
          onValueChange={(v) =>
            void mudar(
              { mostrar_nivel: v },
              v ? "O nível aparece no seu perfil." : "O nível saiu do seu perfil."
            )
          }
          accessibilityLabel="Mostrar o nível no perfil"
          trackColor={{ true: cor.ink, false: cor.linha }}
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
    </Tela>
  );
}
