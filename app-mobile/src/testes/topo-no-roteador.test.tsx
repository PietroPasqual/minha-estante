import { Stack, Tabs, router } from "expo-router";
import { fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { Pressable, Text } from "react-native";

import { BarraDeAbas } from "@/componentes/BarraDeAbas";
import { AbasDoPerfil } from "@/componentes/CartoesDoPerfil";
import { Tela } from "@/componentes/Tela";
import { ProvedorDeTema } from "@/design/tema";

// ---------- o topo, no roteador de verdade (Passo 16a, ADR 0056) ----------
// O defeito do primeiro APK foi de NAVEGAÇÃO: a porta da Conta, presente em
// toda tela, empilhava uma Conta sobre a outra, e não havia caminho curto
// para a Pilha. Os testes das telas trocam o roteador por um dublê, que não
// sabe o que é uma pilha de telas. Aqui o roteador é o do app (o
// `renderRouter` monta as rotas de mentira com o Expo Router real), e o
// teste olha o caminho em que se chega.
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: "light" },
}));

function Aba({ titulo }: { titulo: string }) {
  return (
    <Tela titulo={titulo} naAba>
      <Text>{`conteúdo: ${titulo}`}</Text>
    </Tela>
  );
}

function Abrir({ rota, rotulo }: { rota: "/privacidade"; rotulo: string }) {
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(rota)}>
      <Text>{rotulo}</Text>
    </Pressable>
  );
}

const ROTAS = {
  _layout: () => (
    <ProvedorDeTema>
      <Stack screenOptions={{ headerShown: false }} />
    </ProvedorDeTema>
  ),
  "(abas)/_layout": () => (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(p) => <BarraDeAbas {...p} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="estante" />
      <Tabs.Screen name="ler" />
      <Tabs.Screen name="descobrir" />
    </Tabs>
  ),
  "(abas)/index": () => <Aba titulo="Pilha" />,
  "(abas)/estante": () => <Aba titulo="Estante" />,
  "(abas)/ler": () => <Aba titulo="Ler" />,
  "(abas)/descobrir": () => <Aba titulo="Descobrir" />,
  // O Perfil e as Configurações com as abas de verdade (Passo 16e, ADR 0060).
  conta: () => (
    <Tela titulo="Configurações">
      <AbasDoPerfil ativa="config" />
      <Abrir rota="/privacidade" rotulo="Abrir a Privacidade" />
    </Tela>
  ),
  perfil: () => (
    <Tela titulo="Perfil">
      <AbasDoPerfil ativa="perfil" />
      <Abrir rota="/privacidade" rotulo="Abrir a Privacidade" />
    </Tela>
  ),
  privacidade: () => (
    <Tela titulo="Privacidade">
      <Text>conteúdo: Privacidade</Text>
    </Tela>
  ),
};

const tocar = (nome: string) => fireEvent.press(screen.getByRole("button", { name: nome }));

beforeAll(() => {
  // Aquece o Expo Router: o primeiro render frio passa dos 5 s com a
  // cobertura ligada.
  renderRouter(ROTAS, { initialUrl: "/" });
  screen.unmount();
}, 30_000);

// ---------- a pessoa do topo abre o Perfil (Passo 16e, ADR 0060) ----------
// Como no site. As Configurações são a outra aba do Perfil, e trocar de aba
// SUBSTITUI a tela: ir e voltar entre as duas não empilha nada.
it("o Perfil abre das abas, e o topo dele é Voltar e Início — sem outra porta do Perfil", () => {
  const app = renderRouter(ROTAS, { initialUrl: "/descobrir" });
  tocar("Perfil");
  expect(app.getPathname()).toBe("/perfil");
  expect(screen.getByRole("button", { name: "Voltar" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Início" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Perfil" })).toBeNull();
});

it("Perfil e Configurações trocam de lugar sem empilhar: o Voltar sai para a aba", () => {
  const app = renderRouter(ROTAS, { initialUrl: "/descobrir" });
  tocar("Perfil");
  fireEvent.press(screen.getByRole("tab", { name: "Configurações" }));
  expect(app.getPathname()).toBe("/conta");
  fireEvent.press(screen.getByRole("tab", { name: "Perfil" }));
  expect(app.getPathname()).toBe("/perfil");
  fireEvent.press(screen.getByRole("tab", { name: "Configurações" }));
  expect(app.getPathname()).toBe("/conta");
  tocar("Voltar");
  expect(app.getPathname()).toBe("/descobrir");
});

it("o Voltar volta UMA tela", () => {
  const app = renderRouter(ROTAS, { initialUrl: "/descobrir" });
  tocar("Perfil");
  tocar("Abrir a Privacidade");
  expect(app.getPathname()).toBe("/privacidade");
  tocar("Voltar");
  expect(app.getPathname()).toBe("/perfil");
  tocar("Voltar");
  expect(app.getPathname()).toBe("/descobrir");
});

it("o Início desempilha tudo e para na Pilha, de qualquer aba", () => {
  const app = renderRouter(ROTAS, { initialUrl: "/estante" });
  tocar("Perfil");
  fireEvent.press(screen.getByRole("tab", { name: "Configurações" }));
  tocar("Abrir a Privacidade");
  expect(app.getPathname()).toBe("/privacidade");
  tocar("Início");
  expect(app.getPathname()).toBe("/");
  expect(screen.getByText("conteúdo: Pilha")).toBeTruthy();
  // E não sobrou nada embaixo: o "voltar" da pilha de telas acabou.
  expect(router.canGoBack()).toBe(false);
});

it("sem histórico (aberta por um link), o Voltar leva ao início em vez de não fazer nada", () => {
  const app = renderRouter(ROTAS, { initialUrl: "/privacidade" });
  expect(app.getPathname()).toBe("/privacidade");
  tocar("Voltar");
  expect(app.getPathname()).toBe("/");
});

it("a barra de abas leva a cada uma das quatro abas", () => {
  const app = renderRouter(ROTAS, { initialUrl: "/" });
  tocar("Descobrir");
  expect(app.getPathname()).toBe("/descobrir");
  tocar("Ler");
  expect(app.getPathname()).toBe("/ler");
  tocar("Estante");
  expect(app.getPathname()).toBe("/estante");
  tocar("Pilha");
  expect(app.getPathname()).toBe("/");
});
