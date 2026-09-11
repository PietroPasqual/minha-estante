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
import { useEffect } from "react";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AvisoConfig } from "@/componentes/AvisoConfig";
import { config } from "@/dados/config";
import { ProvedorDeTema, useTema } from "@/design/tema";
import { registrar } from "@/seguranca/logger";

void SplashScreen.preventAutoHideAsync();

function Raiz() {
  const { cor, nome } = useTema();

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
      </Stack>
    </View>
  );
}

export default function Layout() {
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
    }
  }, []);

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
