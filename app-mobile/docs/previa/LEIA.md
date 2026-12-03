# A prévia do app no navegador

Passo 16b, ADR 0057. Serve para **ver a tela antes de gerar um APK** (meia
hora de build) e para comparar com o site. Roda o código de verdade das
telas e do repositório, num SQLite dentro do navegador, com uma estante de
exemplo. Só as peças que falam com o servidor são de mentira.

**Nada daqui entra no app.** O `react-native-web` é instalado com
`--no-save`, numa cópia fora do repositório. Para ele virar dependência de
desenvolvimento do projeto, a decisão é do dono (regra 10).

## Montar (uma vez por sessão)

```sh
R=/caminho/de/rascunho/vitrine
app-mobile/docs/previa/montar.sh "$R"
```

## A cada mudança

```sh
app-mobile/docs/previa/exportar.sh "$R"
cp app-mobile/docs/previa/*.mjs app-mobile/docs/previa/*.cjs "$R"/
cd "$R"                                        # tudo no rascunho, nada no repositório
mkdir -p capas fotos && node gerar-capas.mjs   # capas de exemplo em ./capas
node servir.mjs "$R/app/dist-web" 8091 &       # o app
node servir.mjs ./capas 8092 &                 # as capas de exemplo
NODE_PATH=$(npm root -g) node fotos.cjs http://localhost:8091 ./fotos app / /estante /ler /descobrir /conta
```

`fotos.cjs` aceita `rota:rolagem` (por exemplo, `/estante:1400`) e
`rota@Rótulo` (toca no elemento com esse nome acessível antes do print).
Os prints saem em 412 pontos de largura, a do celular do dono, no tema
escuro. Para o claro, ponha `?tema=claro` na rota (`/estante?tema=claro`,
ADR 0062).

`comp.cjs` junta dois prints lado a lado ("antes" e "depois"), para mandar
ao dono.

## O que é de mentira

O `montar.sh` escreve estes arquivos na cópia:

- `metro.config.js`: troca, só na cópia, estes módulos:
  - `src/dados/supabase.ts`, um cliente sem rede que devolve vazio (menos
    a linha de `perfis`, os totais do nível, as contagens de amigos e grupos
    e as datas da sessão, para o Perfil sair cheio);
  - `useSessao` e `useUserId`, que devolvem uma conta fixa;
  - a Descobrir, com populares e sugestões de exemplo;
  - a sincronização e a conferida, que não fazem nada.
- `app/_layout.tsx`: a raiz sem login. Ela semeia o banco com
  `receberDoServidor` e alguns `avancar`, e esvazia a fila.
- `vitrine/`: a amostra e as trocas acima. A amostra tem términos, uma
  releitura e notas, para o diário e os números do Perfil saírem cheios.

## Limites

- **É o navegador, e não o Android:** a borda fina, a fonte e o texto
  girado podem sair diferentes no aparelho.
- **O `adjustsFontSizeToFit` não existe na web.**
- **As capas reais não carregam aqui** (a rede do ambiente bloqueia o
  AniList e o TMDB). As de exemplo vêm de `gerar-capas.mjs`.
