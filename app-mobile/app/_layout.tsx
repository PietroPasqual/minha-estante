import { Anton_400Regular } from "@expo-google-fonts/anton";
import {
  Archivo_400Regular,
  Archivo_600SemiBold,
  Archivo_700Bold,
  Archivo_800ExtraBold,
} from "@expo-google-fonts/archivo";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { AppState, View, type AppStateStatus } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AvisoConfig } from "@/componentes/AvisoConfig";
import { arrancar } from "@/dados/arranque";
import { config } from "@/dados/config";
import { aplicarEstado, obterCliente, type EstadoDoApp } from "@/dados/supabase";
import { ProvedorDeTema, useTema } from "@/design/tema";
import { useSincronizacao } from "@/sync/useSincronizacao";
import { registrar } from "@/seguranca/logger";

void SplashScreen.preventAutoHideAsync();

function Raiz() {
  const { cor, nome } = useTema();
  useSincronizacao();

  if (!config.ok) {
    return (
      <>
        <StatusBar style={nome === "escuro" ? "light" : "dark"} />
        <AvisoConfig config={config} />
      </>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: cor.paper }}>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: cor.paper } }}>
        <Stack.Screen name="(abas)" />
        <Stack.Screen name="sincronizacao" />
        <Stack.Screen name="obra/[id]" />
        <Stack.Screen name="obra/nova" />
      </Stack>
    </View>
  );
}

export default function Layout() {
  const [arrancou, setArrancou] = useState(false);
  const [fontesProntas, erroDeFonte] = useFonts({
    Anton_400Regular,
    Archivo_400Regular,
    Archivo_600SemiBold,
    Archivo_700Bold,
    Archivo_800ExtraBold,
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
    if (fontesProntas || erroDeFonte) void SplashScreen.hideAsync();
  }, [fontesProntas, erroDeFonte]);

  if (!fontesProntas && !erroDeFonte) return null;

  return (
    <SafeAreaProvider>
      <ProvedorDeTema>
        <Raiz />
      </ProvedorDeTema>
    </SafeAreaProvider>
  );
}
