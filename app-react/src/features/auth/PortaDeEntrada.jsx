import { useState } from "react";
import AuthScreen from "./AuthScreen";
import Apresentacao from "./Apresentacao";
import { jaEntrouNesteAparelho } from "../../lib/apresentacao";

// ---------- Apresentação ou formulário, dependendo de quem chegou ----------
// Visitante que nunca entrou neste aparelho vê a apresentação — é a
// única chance que o site tem de dizer o que o Estanty faz antes de
// pedir email e senha. Quem já entrou (o flag mora em
// lib/armazenamento.js, gravado por useAuth.js no primeiro login válido)
// vai direto ao formulário: já sabe o que é o app, e reapresentar a cada
// visita seria o clique extra que ninguém pediu.
//
// A decisão acontece uma vez, na montagem — useState(fn) chama a função
// só na primeira renderização, não a cada toque. Trocar para o
// formulário depois (pelo botão "Entrar" da apresentação) é local: não
// precisa reler o armazenamento de novo.
export default function PortaDeEntrada() {
  const [querEntrar, setQuerEntrar] = useState(jaEntrouNesteAparelho);
  if (querEntrar) return <AuthScreen />;
  return <Apresentacao aoEntrar={() => setQuerEntrar(true)} />;
}
