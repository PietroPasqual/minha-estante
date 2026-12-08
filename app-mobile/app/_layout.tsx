import { Anton_400Regular } from "@expo-google-fonts/anton";
// Um caminho por peso, e não o índice do pacote: o índice faz `require`
// dos 18 arquivos da família, e o Metro empacota todo `.ttf` requerido —
// usado ou não. Pelo índice iam 19 fontes no binário para as 5 que o app
// desenha (medido no Passo 15; ver ADR 0026).
import { Archivo_400Regular } from "@expo-google-fonts/archivo/400Regular";
import { Archivo_600SemiBold } from "@expo-google-fonts/archivo/600SemiBold";
import { Archivo_700Bold } from "@expo-google-fonts/archivo/700Bold";
import { Archivo_800ExtraBold } from "@expo-google-fonts/archivo/800ExtraBold";
import { SpaceGrotesk_700Bold } from "@expo-google-fonts/space-grotesk/700Bold";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { AppState, type AppStateStatus } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AvisoConfig } from "@/componentes/AvisoConfig";
import { PopupForaDaEstante } from "@/componentes/PopupForaDaEstante";
import { useSessao } from "@/dados/useSessao";
import { arrancar } from "@/dados/arranque";
import { config } from "@/dados/config";
import { aplicarEstado, obterCliente, type EstadoDoApp } from "@/dados/supabase";
import { ProvedorDeTema, useTema } from "@/design/tema";
import type { EscolhaDeTema } from "@/nucleo/aparencia";
import { gravarEscolha, lerEscolha } from "@/recursos/aparencia/preferencia";
import { useConferida } from "@/recursos/novidades/useConferida";
import { ProvedorDeAssistindo } from "@/recursos/assistindo/contexto";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useGarantirPerfil } from "@/recursos/perfil/useGarantirPerfil";
import { useSincronizacao } from "@/sync/useSincronizacao";
import { registrar } from "@/seguranca/logger";

void SplashScreen.preventAutoHideAsync();

function Raiz() {
  const { cor, nome } = useTema();
  const { userId, pronto } = useSessao();
  useSincronizacao();
  // Passo 9f (ADR 0032): os capítulos novos, uma vez por dia.
  useConferida(userId);
  // O perfil nasce na primeira sessão, com o nome e o @nick do cadastro.
  useGarantirPerfil(userId);

  if (!config.ok) {
    return (
      <>
        <StatusBar style={nome === "escuro" ? "light" : "dark"} />
        <AvisoConfig config={config} />
      </>
    );
  }

  // ---------- sem sessão, a tela de dentro não EXISTE ----------
  // `Stack.Protected` com `guard` não é um redirecionamento: a rota sai da
  // árvore de navegação. Uma tela de dentro não pode ser alcançada por link,
  // por histórico ou por um engano meu numa rota — porque ela não está lá
  // enquanto não há de quem seja a estante.
  //
  // Enquanto o cofre não respondeu, nem uma nem outra: piscar o login na
  // cara de quem já entrou faz a pessoa achar que foi desconectada.
  if (!pronto) return <StatusBar style={nome === "escuro" ? "light" : "dark"} />;

  return (
    <ProvedorDeAssistindo userId={userId}>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: cor.paper }}>
        {/* O topo agora é o próprio papel (ADR 0062), e não mais a faixa escura
            de antes: a barra do sistema acompanha só o tema. */}
        <StatusBar style={nome === "escuro" ? "light" : "dark"} />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: cor.paper } }}>
          <Stack.Protected guard={Boolean(userId)}>
            <Stack.Screen name="(abas)" />
            <Stack.Screen name="sincronizacao" />
            <Stack.Screen name="obra/[id]" />
            <Stack.Screen name="obra/nova" />
            <Stack.Screen name="obra/editar" />
            <Stack.Screen name="importar" />
            <Stack.Screen name="compartilhar" />
            <Stack.Screen name="estatisticas" />
            <Stack.Screen name="perfil" />
            <Stack.Screen name="privacidade" />
            <Stack.Screen name="dados" />
            <Stack.Screen name="aparencia" />
            <Stack.Screen name="bloqueados" />
            <Stack.Screen name="sobre" />
            <Stack.Screen name="assistindo" />
            <Stack.Screen name="conta" />
            <Stack.Screen name="apagar-conta" />
            <Stack.Screen name="editar-conta" />
            <Stack.Screen name="seguranca" />
            <Stack.Screen name="personalizar" />
          </Stack.Protected>
          <Stack.Protected guard={!userId}>
            <Stack.Screen name="entrar" />
          </Stack.Protected>
        </Stack>
        {userId ? <PopupForaDaEstante /> : null}
      </GestureHandlerRootView>
    </ProvedorDeAssistindo>
  );
}

export default function Layout() {
  const [arrancou, setArrancou] = useState(false);
  // A escolha do tema (Passo 12i, ADR 0045) é lida ANTES de a tela abrir:
  // abrir no tema do sistema e trocar um instante depois pisca a tela
  // inteira na cara de quem escolheu o contrário.
  const [escolhaDoTema, setEscolhaDoTema] = useState<EscolhaDeTema | null>(null);
  const [fontesProntas, erroDeFonte] = useFonts({
    Anton_400Regular,
    Archivo_400Regular,
    Archivo_600SemiBold,
    Archivo_700Bold,
    Archivo_800ExtraBold,
    SpaceGrotesk_700Bold,
  });

  useEffect(() => {
    if (erroDeFonte) registrar.erro("as fontes não carregaram", erroDeFonte);
  }, [erroDeFonte]);

  useEffect(() => {
    if (!config.ok) {
      registrar.aviso("configuração incompleta", {
        faltando: config.faltando,
        invalidas: config.invalidas,
      });
      return;
    }
    void arrancar().then(() => setArrancou(true));
  }, []);

  // ---------- a ordem aqui não é estilo ----------
  // O `obterCliente` cria o cliente, e o cliente lê a sessão do cofre na
  // hora. Numa instalação NOVA sobre um Keychain que sobreviveu à
  // desinstalação, isso restauraria a sessão que o `arrancar` existe para
  // apagar — e a pessoa voltaria logada numa conta que ela achava ter
  // deixado para trás. Por isso o efeito espera o `arrancou`, e não roda
  // em paralelo com ele. Ver docs/decisoes/0006.
  useEffect(() => {
    if (!config.ok || !arrancou) return undefined;

    const cliente = obterCliente();
    const renovacao = {
      comecar: () => cliente.auth.startAutoRefresh(),
      parar: () => cliente.auth.stopAutoRefresh(),
    };

    aplicarEstado(AppState.currentState as EstadoDoApp, renovacao);
    const inscricao = AppState.addEventListener("change", (estado: AppStateStatus) =>
      aplicarEstado(estado as EstadoDoApp, renovacao)
    );
    return () => {
      inscricao.remove();
      renovacao.parar();
    };
  }, [arrancou]);

  useEffect(() => {
    void lerEscolha().then(setEscolhaDoTema);
  }, []);

  // ---------- a Raiz também espera o `arrancar` ----------
  // A `Raiz` monta o `useSessao` e o `useSincronizacao`, e os dois leem a
  // sessão do cofre. Numa reinstalação do iOS o Keychain sobrevive: se a
  // Raiz montasse antes do `arrancar` terminar, ela leria a sessão herdada
  // antes de o `conferirInstalacao` apagá-la — e a pessoa veria a conta de
  // antes. Sem configuração o `arrancar` não roda, e a Raiz só mostra o
  // aviso, que não lê cofre nenhum.
  const pronto =
    (fontesProntas || Boolean(erroDeFonte)) && escolhaDoTema !== null && (arrancou || !config.ok);

  useEffect(() => {
    if (pronto) void SplashScreen.hideAsync();
  }, [pronto]);

  if (!pronto) return null;

  return (
    <SafeAreaProvider>
      <ProvedorDeTema escolhaInicial={escolhaDoTema} gravar={gravarEscolha}>
        <Raiz />
      </ProvedorDeTema>
    </SafeAreaProvider>
  );
}
