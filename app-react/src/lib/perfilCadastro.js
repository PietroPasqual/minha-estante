// @ts-check

/**
 * @param {string} nome
 * @param {string} nick
 * @returns {{ campo: "nome" | "nick", texto: string } | null}
 */
export function problemaNoPerfil(nome, nick) {
  if (!nome?.trim()) return { campo: "nome", texto: "Preencha seu nome de usuário." };
  if (nome.trim().length > 30)
    return { campo: "nome", texto: "Use até 30 caracteres no nome de usuário." };
  if (!nick) return { campo: "nick", texto: "Escolha seu @nick para continuar." };
  if (nick.length < 3)
    return { campo: "nick", texto: "O @nick precisa ter ao menos 3 caracteres." };
  if (!/^[a-z0-9_]{3,20}$/.test(nick))
    return { campo: "nick", texto: "Use de 3 a 20 letras minúsculas, números ou _ no @nick." };
  return null;
}
