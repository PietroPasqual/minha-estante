import { Tabs } from "expo-router";

import { BarraDeAbas } from "@/componentes/BarraDeAbas";

export default function LayoutDasAbas() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <BarraDeAbas {...props} />}>
      <Tabs.Screen name="index" options={{ title: "Pilha" }} />
      <Tabs.Screen name="estante" options={{ title: "Estante" }} />
      <Tabs.Screen name="ler" options={{ title: "Ler" }} />
      <Tabs.Screen name="descobrir" options={{ title: "Descobrir" }} />
    </Tabs>
  );
}
