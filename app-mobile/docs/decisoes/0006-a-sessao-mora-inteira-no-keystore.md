# 0006 — A sessão mora inteira no keystore, partida em pedaços

Data: 2026-09-11
Estado: aceita
Contexto do passo: Passo 6 — autenticação

## O que o prompt pedia

> Sessão do Supabase criptografada: chave em SecureStore, conteúdo cifrado em
> armazenamento local (SecureStore sozinho tem limite de tamanho).

O diagnóstico está certo: o SecureStore **tem** limite. No Android ele avisa
acima de ~2 KB, e a sessão do Supabase passa disso — o `access_token` sozinho
é um JWT de ~1 KB, e vem acompanhado de `refresh_token`, `expires_at` e do
objeto `user` inteiro.

A receita, porém, não sobrevive ao que o SDK 57 oferece.

## Por que não dá para cifrar

`expo-crypto` exporta `getRandomBytes`, `getRandomBytesAsync`,
`digestStringAsync`, `digest`, `getRandomValues` e `randomUUID`. **Não há
cifra simétrica.** Verificado nos tipos do pacote instalado, não na memória.

Sobram três caminhos, e os três são piores:

| caminho | por que não |
|---|---|
| AES em JavaScript puro (`aes-js`, `crypto-js`) | Dependência nova para escrever criptografia à mão. A chave e o texto claro passam a viver na heap do JS, que é justamente de onde o keystore existe para tirá-los. Falha nos quatro critérios do prompt para dependência nova. |
| `react-native-quick-crypto` | Módulo nativo. Encerra o fluxo gerenciado (ADR 0005) no Passo 6, por uma peça que não precisa disso. |
| `crypto.subtle` | Não existe no Hermes. |

E vale dizer o que o desenho cifrado entregaria: um arquivo cifrado com uma
chave guardada no keystore. É estritamente **mais fraco** que guardar o
conteúdo no keystore direto — a mesma proteção no elo mais fraco, mais um elo
novo escrito por nós.

## A decisão

**Partir a sessão em pedaços e guardar todos no SecureStore.** Nada de
criptografia própria; tudo fica no Keychain (iOS) e no Keystore/EncryptedSharedPreferences
(Android), que é onde a plataforma sabe proteger.

```
estanty.sessao.n   quantos pedaços      (SecureStore)
estanty.sessao.0   primeiro pedaço      (SecureStore)
estanty.sessao.1   segundo pedaço       (SecureStore)
```

O corte é por **byte em UTF-8**, e não por caractere. O limite do Android é
de bytes, e um @nick com acento ou um emoji na bio fariam um pedaço de 1.800
caracteres virar 2.400 bytes — o aviso apareceria só para algumas contas, que
é o pior formato de defeito. O medidor trata par substituto como 4 bytes e
nunca corta no meio dele.

## A reinstalação no iOS

O Keychain **sobrevive à desinstalação do app**. Sem tratar isso, quem apaga
o app e instala de novo volta logado numa sessão que ele achava ter deixado
para trás — e, se o aparelho mudou de dono nesse meio, volta logado na conta
de outra pessoa.

A marca de instalação fica em `expo-sqlite`, que **é** apagado na
desinstalação. Na abertura: se não há marca e há sessão no keystore, o
keystore é limpo antes de qualquer coisa. Uma vez por instalação, e antes de
o cliente do Supabase existir.

## O que isto não resolve

Aparelho com raiz comprometida lê o keystore. Nenhum desenho no espaço do
app resolve isso, e o cifrado também não resolveria — a chave estaria no
mesmo lugar. O que este desenho garante é que a sessão não fica em
armazenamento comum, e que reinstalar apaga de verdade.
