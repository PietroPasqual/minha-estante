# 0039 — O Perfil: nível, título e insígnias

Data: 2026-10-02
Situação: aceita
Alterada por: ADR 0060 (07/10) — o Perfil virou o do site (os blocos com a
alça), e o título e as insígnias ficaram nele como dois cartões
Contexto do passo: Passo 12c do prompt mestre ("Perfil, dados e configurações":
título por conquista, nível e insígnias)

## O que a produção disse (02/10, só leitura e contagens agregadas)

- **71 contas, 46 linhas em `perfis`: 25 contas não têm perfil no servidor.**
  A web cria a linha no primeiro `salvarPerfil` (um `upsert`), e quem nunca
  salvou nada não tem uma.
- A linha nasce com os padrões do banco, e o de `visibilidade` é
  **`'publico'`**: a política "perfil publico e publico" a mostra a qualquer
  conta.
- 7 perfis escolheram um título que não é "Leitor"; 2 têm insígnias; nenhum
  escondeu o nível (`mostrar_nivel` falso: 0). Nenhum título guardado é de
  conquista que dependa de amigos, grupos, meta ou backup.
- `perfis`:
  - a RLS deixa o dono ver, criar e mudar a própria linha;
  - os CHECKs aceitam no título só os 43 nomes (até 40 letras);
  - nas insígnias, até 3 ids de conquista válidos e sem repetir;
  - `authenticated` pode mudar `titulo`, `insignias` e `mostrar_nivel`.
- `estatisticas_publicas(alvo, fuso)` é `security definer`, conferida por
  `pode_ver_estante`, e devolve os quatro totais (capítulos, episódios,
  páginas, minutos) do histórico inteiro.
- 45 das 46 linhas têm o mesmo `display_name` do metadado do login; a outra
  só tem o do login.

## O recorte

Uma tela nova, **Perfil** (`app/perfil.tsx`), aberta pela Conta ("Nível,
título e insígnias"). Ela junta:

- o alto do `HeroCard` da web: o nome, o apelido, o título e as insígnias
  como os outros os veem;
- o `NivelBarra`;
- o `TituloCard`;
- o cartão das insígnias das Configurações, com subir, descer e tirar.

Ficaram de fora o avatar, a bio, o status, a moldura e a vitrine, que são o
resto da "Aparência" do Passo 12.

## Decisões

### As regras vêm da web, por vetor

`gerar-perfil.mjs` (23 geradores) grava, a partir de `lib/nivel.js`,
`lib/titulos.js` e `lib/insignias.js`:

- as constantes e onde começa cada nível;
- cada limiar um abaixo, nele e um acima, mais o teto (999) e o que não é
  número;
- os títulos e as insígnias que três estantes podem usar;
- como a lista muda ao subir, descer, pôr e tirar.

O JSON não carrega `NaN`, `Infinity` nem `undefined`: eles viajam marcados e
o teste os desfaz.

### O nível vem do servidor

Os quatro totais da `estatisticas_publicas`: o aparelho guarda 182 dias, e um
nível somado aqui seria menor que o que os outros veem — a mesma razão da
web. A resposta fica guardada por conta; sem rede, a tela mostra a última e
diz de quando. A versão antiga da função (dois totais) não dá nível, como na
web. Um total nulo é falha, e não zero.

### A linha que não existe não nasce aqui

Gravar é `update` da própria linha, com só a coluna que muda (como o
`salvarTitulo` e o `salvarAparencia` da web), e a resposta tem de trazer a
linha e o valor pedido. Para as 25 contas sem linha, um `upsert` criaria o
perfil **público** — trocar um título não pode ter esse efeito. A tela diz
que o perfil ainda não existe e que ele nasce na web. **Criar o perfil pelo
app, e com que visibilidade, é decisão do dono.**

Sem fila e sem otimismo: toda falha diz "Nada mudou". O erro do PostgREST
sobe sem o `details`, que numa violação de CHECK traz a linha inteira.

### Uma conta de conquistas, e não três

A web calcula as conquistas abertas de três jeitos:

| Cartão | O que entra no cálculo |
| --- | --- |
| Estatísticas | amigos, grupos e a maior semana |
| Título | amigos e grupos, sem a maior semana |
| Insígnias e cabeçalho | só as leituras |

Por isso, na web, "Sociável", "Rede formada", "Em boa companhia",
"Comunidade" e "Velocista" nunca aparecem para escolher como insígnia.

O app usa uma conta só (`useConquistasDaConta`), que saiu das Estatísticas e
agora serve às duas telas, com as contagens do servidor do 12b.

### Trocar só com o servidor respondendo

Sem as contagens do servidor, as conquistas sociais pareceriam trancadas, e
uma troca de insígnia gravaria a lista sem "Sociável". Por isso a escolha só
destrava quando três coisas valem juntas:

- a linha veio do servidor agora;
- a linha existe;
- as contagens do servidor estão disponíveis.

Fora disso, a tela mostra o que tem e diz o que falta.

### O que o app não sabe julgar, ele não apaga

A "Precavido" sai do backup, que o app ainda não faz. Pelas regras da web
ela nunca estaria aberta no app, e a primeira troca de insígnia feita aqui
apagaria a escolha feita na web. Então, quando já está guardada, ela fica,
como título ou como insígnia, e pode ser tirada. Só não é oferecida a quem
não a tem. É a única regra do app que não está no vetor, e tem testes
próprios.

### O título no alto é o guardado

Como no `HeroCard` da web, o selo no alto mostra o título **guardado**, que é
o que os outros veem; a escolha, abaixo, é recalculada. Se a conquista
trancou, o selo continua e a escolha volta a "Leitor".

### Colunas explícitas

Novo escopo `perfis.cabecalho` em `esquema.ts`: `user_id`, `display_name`,
`username`, `titulo`, `insignias` e `mostrar_nivel`. A linha inteira traria
bio, avatar, status e a vitrine, que esta tela não mostra. O nome vem do
metadado do login, como na web; sem ele, o apelido; sem os dois, "Leitor".

A faxina da conta apaga as duas marcas novas (`perfil:linha:` e
`perfil:totais:`).

## O primeiro desenho

Com o cache do jest frio, que é o caso do CI, o primeiro teste da tela levou
**5,2 s**, acima do prazo de 5 s; o das Estatísticas, 4,3 s. É a
transformação dos módulos do React Native no primeiro render. As duas telas
ganharam um aquecimento num `beforeAll` com prazo próprio, e o teste mais
lento caiu para 0,8 s, medido com o cache limpo. Nenhum teste mudou de
prazo.

## Custo

Bundle **+37,9 KiB nas duas plataformas** (iOS +38.803 bytes, Android
+38.787), só JavaScript: iOS 4.930.895 bytes, Android 6.197.920, medido numa
cópia limpa. **Folga de 176 KiB nas duas.** Nenhuma dependência nova.

## Mutações

Cinquenta e cinco mutantes no núcleo, no serviço, na ligação com o Supabase,
no escopo de colunas, na tela, no hook, na faxina e na Conta (que ganhou o
primeiro teste próprio). Na primeira rodada, **49 pegos**.

Quatro dos seis que escaparam são equivalentes:

- `n <= 1` contra `n < 1` no limiar: os dois dão 0 em 1;
- tirar o "lista vazia" das insígnias: o filtro devolve vazia igual;
- tirar o `conquistaPorId` do `insigniasEmUso`: as abertas são todas ids
  conhecidos;
- tirar o "não é o padrão" do título guardado: dá "Leitor" do mesmo jeito.

Os outros dois viraram caso:

- **um total `Infinity`**, que o JSON não levava (o vetor agora marca
  `Infinity` e `-Infinity` dentro dos totais);
- **o nível 1 com algum XP**, que tem barra (só o zero não tem).

Segunda rodada: **2 de 2**.

## Defeitos da web registrados para o dono

- **O título em conta sem linha.** O `update` volta vazio, o `TituloCard` faz
  `setPerfil(null)` e mostra "Título alterado para…". O título não foi
  gravado, e o perfil some da memória da página.
- **As três contas de conquistas** (acima). Uma insígnia social escolhida no
  app some da lista da web na primeira troca feita lá.
- **"Velocista" nunca aparece como título** no `TituloCard`: ele não recebe a
  maior semana.

## Riscos

- **Nada disto rodou num aparelho.** A folha do título com 44 linhas e as
  insígnias com até 43 botões, num Android fraco, só medindo.
- A gravação depende da RLS e dos CHECKs de `perfis`, conferidos em produção;
  os testes usam dublê.
