// ---------- Ícones do Guia ----------
// O Guia (e a apresentação, que puxa dele — ver lib/apresentacao.js)
// mostravam emoji: 🎬 📶 👥 🎯 🏆 🔗... Mesmo problema já resolvido uma
// vez nas conquistas (ver IconesConquista.jsx): desenho do SISTEMA, um
// em cada aparelho, cor fixa que não respeita o tema.
//
// Aqui não desenhamos de novo o que já existe. A maioria destes ícones
// já mora em components/Icons.jsx — vários pelo motivo óbvio de já
// serem usados para a MESMA coisa em outro lugar do app (IconRota já é
// a Trilha na barra social, IconPessoas já são os Amigos). Os poucos que
// faltavam (Estrela, Brilho, Desfazer, Offline, Grade, Ordenar) entraram
// lá também, no mesmo traçado — não um arquivo de ícones à parte para
// seis desenhos nem por isso.
//
// ---------- por que a chave é o NOME, de novo ----------
// Mesma disciplina do ICONES_CONQUISTA: a chave é `nome`, não a posição
// na lista. Um verbete do Guia renomeado sem trazer a entrada aqui junto
// vira `undefined` na tela — e o teste (ver guia.test.js) exige que
// todo nome de GUIA tenha ícone, nem um a mais nem um a menos.
import {
  IconMarcar,
  IconBusca,
  IconCompartilhar,
  IconChatBalao,
  IconClaquete,
  IconRota,
  IconPasta,
  IconLapis,
  IconBandeira,
  IconDado,
  IconTrofeu,
  IconGrafico,
  IconEtiqueta,
  IconEstrela,
  IconBaixar,
  IconAlvo,
  IconCaixa,
  IconDesfazer,
  IconOffline,
  IconGlobo,
  IconFeed,
  IconOlho,
  IconPessoas,
  IconGrade,
  IconOrdenar,
  IconEnviar,
} from "./Icons";

export const ICONE_GUIA = {
  "Selecionar várias": IconMarcar,
  "Buscar capítulos": IconBusca,
  Compartilhadas: IconCompartilhar,
  Grupos: IconChatBalao,
  "Tipos de mídia": IconClaquete,
  Trilha: IconRota,
  Pastas: IconPasta,
  "Capítulo rápido": IconLapis,
  "Faltam X": IconBandeira,
  Sortear: IconDado,
  Conquistas: IconTrofeu,
  Estatísticas: IconGrafico,
  Tags: IconEtiqueta,
  Favoritos: IconEstrela,
  // O avião de papel, e não a seta de compartilhar: esta já é a das
  // Compartilhadas, e duas linhas com o mesmo desenho na mesma tela
  // pareciam o mesmo recurso.
  "Estante pública": IconEnviar,
  Extensão: IconBaixar,
  "Meta semanal": IconAlvo,
  Backup: IconCaixa,
  Desfazer: IconDesfazer,
  "Funciona offline": IconOffline,
  // O mesmo ícone da opção Grade no seletor da barra — o verbete
  // "Grade" se fundiu neste, e o desenho veio junto.
  "3 visualizações": IconGrade,
  Amigos: IconPessoas,
  Ordenações: IconOrdenar,
  // Os três controles de privacidade e a aba nova. Repetir desenho entre verbetes já é o padrão daqui (ver
  // Comprar e Backup), e inventar um ícone novo para cada um destes
  // diria menos que o desenho que a pessoa já reconhece.
  "Quem vê sua estante": IconOlho,
  "Listas no perfil": IconPasta,
  "Aparecer nas sugestões": IconPessoas,
  "For you": IconGlobo,
  Feed: IconFeed,
  // O verbete do link de afiliado. A sacola é a figura mais direta que
  // o conjunto tem para "loja".
  Comprar: IconCaixa,
};
