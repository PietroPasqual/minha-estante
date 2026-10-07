import { problemaNoPerfil } from "../../lib/perfilCadastro";
import { problemaNaSenha } from "../../lib/senha";
import { limparNick } from "../../lib/helpers";

// A validação nativa continua impedindo o envio. Esta frase fica no
// formulário depois que a pequena janela de aviso do navegador some.
export function avisoDoCampo(input) {
  if (input.validity.valid) return null;
  switch (input.id) {
    case "auth-email":
      return input.validity.valueMissing ? "Preencha seu email." : "Esse e-mail não parece válido.";
    case "auth-pass":
      return input.validity.valueMissing ? "Preencha sua senha." : problemaNaSenha(input.value);
    case "auth-name":
      return problemaNoPerfil(input.value, "leitor")?.texto;
    case "auth-nick":
      return problemaNoPerfil("Leitor", limparNick(input.value))?.texto;
    default:
      return null;
  }
}

export const campoDaEntrada = (id) =>
  ({ "auth-email": "email", "auth-pass": "senha", "auth-name": "nome", "auth-nick": "nick" })[id];

export const idDoAviso = (campo) =>
  ({
    email: "auth-email-aviso",
    senha: "auth-pass-aviso",
    nome: "auth-name-aviso",
    nick: "auth-nick-aviso",
  })[campo];
