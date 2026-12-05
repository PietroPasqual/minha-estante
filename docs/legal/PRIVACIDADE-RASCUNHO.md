# Privacidade do Estanty — rascunho para revisão

Preparado em 07/10/2026. Este arquivo não é uma página publicada nem uma
política aprovada. O conteúdo descreve recursos do repositório e as
informações confirmadas pelo responsável. Os pontos ao fim precisam de
definição antes da publicação.

## Sobre o serviço e o contato

O Estanty organiza listas de mangás, animes, livros, séries, doramas e
filmes e registra o progresso nessas obras. O uso é gratuito atualmente.
O contato informado para suporte e pedidos sobre a conta é
**estantycontato@gmail.com**.

Identificação do responsável pelo tratamento dos dados: **a preencher**.

## Informações usadas no aplicativo

Ao criar uma conta, você informa email, senha, nome de usuário e @nick.
O email é usado para acesso, confirmação da conta e recuperação de senha.
Nome e @nick identificam o perfil; o @nick permite que outras pessoas
procurem você no aplicativo. Nome e @nick são obrigatórios no cadastro e
podem ser alterados em Perfil › Configurações › Sua conta.

Conforme os recursos que você usa, o aplicativo guarda obras, progresso,
notas, favoritos, anotações, histórico de leitura, coleções, dados do
perfil, relações com amigos, mensagens, publicações e denúncias.
A lista efetiva de dados e as configurações de produção devem ser
conferidas antes de aprovar esta política.

## Quem pode ver sua estante

Em Perfil › Configurações › Privacidade, você escolhe a visibilidade da
estante. No padrão Amigos, as obras, notas e favoritos são visíveis para
quem você aceitou. Qualquer pessoa permite acesso a pessoas que entraram
no aplicativo. Só eu fecha a estante também para amigos.

Estante pública e listas compartilhadas por link são recursos distintos:
quem recebe um link publicado pode acessar seu conteúdo sem entrar.
O link da estante pública pode ser desativado ou renovado nas
configurações de privacidade. A visibilidade do perfil e o conteúdo de
interações sociais devem ser descritos após conferir suas regras atuais.

## Dados neste aparelho

O aplicativo usa armazenamento do navegador para manter a sessão,
preferências, cópias locais e alterações de progresso aguardando
sincronização. Isso permite abrir uma estante já carregada e atualizar
progresso sem conexão. O funcionamento depende do armazenamento e das
permissões do navegador.

A demonstração pública usa exemplos apenas nessa tela. Os exemplos não
são enviados para uma conta e as alterações são descartadas ao sair dela.

## A extensão do navegador

A extensão "Estanty — marcar capítulo" só age quando você clica nela
(no ícone, no atalho de teclado ou no menu do botão direito). Nesse
momento ela lê o título da aba em que você está — ou o trecho que você
selecionou, se escolheu o item do menu para isso — e abre o Estanty numa
aba nova com esse texto no endereço. O Estanty usa o texto para sugerir a
obra e o capítulo, e só grava depois que você confirma.

A extensão não lê o conteúdo das páginas, não envia o endereço da página
em que você está nem seu histórico, e não faz requisições por conta
própria. Ela guarda no navegador apenas o endereço do Estanty escolhido
nas opções. Como qualquer endereço aberto no navegador, o da aba do
Estanty, com o texto, chega ao serviço de hospedagem.

## Serviços que participam do funcionamento

O repositório usa Supabase para autenticação, banco e arquivos, e
Cloudflare Pages para hospedagem. Há consultas a catálogos externos e
importação do AniList e de arquivos exportados do MyAnimeList.

**Antes de publicar:** confirmar fornecedores realmente ativos, dados
enviados a cada um, locais de armazenamento, eventuais transferências
internacionais e links de suas políticas. Este rascunho não afirma que
os fornecedores guardam dados somente no Brasil.

## Acesso, cópia e exclusão

Para uma cópia das informações disponíveis da conta, use Perfil ›
Configurações › Seus dados › Exportar todos os meus dados. O arquivo
informa partes que não puderam ser exportadas. Para uma cópia que possa
restaurar a estante, use Exportar estante.

O fluxo Apagar minha conta fica em Perfil › Configurações › Sua conta.
Ele mostra um resumo, permite baixar dados e pede confirmação por senha
e @nick. A implantação da função de exclusão em produção e o tratamento
de falhas parciais precisam ser verificados antes de descrever o prazo de
conclusão como compromisso público.

Pedidos e dúvidas podem ser enviados para estantycontato@gmail.com.
Procedimento de verificação de identidade, atendimento dos demais
direitos e prazos de resposta: **a definir**.

## Decisões pendentes para a versão pública

- Identificação e endereço do responsável; canal específico, se houver,
  para questões de privacidade.
- Finalidades e bases legais de cada tratamento, incluindo dados sociais,
  denúncias e registros técnicos.
- Regras para menores de idade e como o serviço recebe esses usuários.
- Prazos de retenção da conta, registros técnicos e cópias de segurança;
  dados que precisam ser mantidos após uma solicitação de exclusão.
- Inventário real de cookies, armazenamento e ferramentas de medição;
  não declarar ausência de rastreamento sem conferir a produção.
- Fornecedores, regiões de hospedagem e transferências internacionais.
- Forma de atender pedidos de acesso, correção, exclusão e outros direitos,
  incluindo verificação de identidade e prazos.
- Forma de informar mudanças nesta política e data de vigência.

Referências do código: `app-react/src/services/authService.js`,
`app-react/src/lib/guia.js`, `app-react/src/lib/cache.js`,
`app-react/src/features/perfil/BackupCard.jsx`,
`app-react/src/features/perfil/ApagarContaCard.jsx` e
`supabase/EXCLUSAO-DE-CONTA.md`. Esses arquivos descrevem implementação;
a revisão de produção continua necessária para os pontos indicados.
