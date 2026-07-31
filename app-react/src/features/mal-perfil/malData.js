// ---------- Dados de exemplo para o perfil MAL redesenhado ----------
// Estático de propósito: esta página é uma vitrine visual, não uma
// integração real com a API do MyAnimeList.

export const usuario = {
  nome: "User",
  bio: "I've been watching anime for a couple of years, so I decided to make a MyAnimeList account.",
  joined: "4 mai 2017",
  lastOnline: "19 fev 2024, 14:06",
  comentarios: 3,
  postsForum: 1,
};

export const animeStats = {
  dias: "76.2",
  media: "7.03",
  handle: "vermelho",
  contagens: [
    { chave: "watching", label: "Assistindo", valor: 18, cor: "verde" },
    { chave: "completed", label: "Completos", valor: 283, cor: "azul" },
    { chave: "onhold", label: "Em espera", valor: 32, cor: "amarelo" },
    { chave: "dropped", label: "Abandonados", valor: 2, cor: "vermelho" },
    { chave: "plan", label: "Pretendo assistir", valor: 36, cor: "cinza" },
  ],
};

export const mangaStats = {
  dias: "4.6",
  media: "0.00",
  handle: "verde",
  contagens: [
    { chave: "reading", label: "Lendo", valor: 12, cor: "verde" },
    { chave: "completed", label: "Completos", valor: 2, cor: "azul" },
    { chave: "onhold", label: "Em espera", valor: 0, cor: "amarelo" },
    { chave: "dropped", label: "Abandonados", valor: 0, cor: "vermelho" },
    { chave: "plan", label: "Pretendo ler", valor: 0, cor: "cinza" },
  ],
};

export const personagensFavoritos = [
  { nome: "Higashiyama", ini: "HI" },
  { nome: "Hei", ini: "HE" },
  { nome: "Edogawa, Ran", ini: "ER" },
  { nome: "Binboda, Morniji", ini: "BM" },
];

export const pessoasFavoritas = [];

export const amigos = [
  { nome: "Frenzy", ini: "FR" },
  { nome: "Yorick0", ini: "YO" },
  { nome: "MagicalGirlB", ini: "MB" },
  { nome: "Yas1r", ini: "YA" },
];

export const atualizacoesLista = [
  { quem: "Frenzy", obra: "MagicalGirlB", info: "cap. 216" },
  { quem: "Yorick0", obra: "MagicalGirlB", info: "+ Ramon · cap. 45" },
  { quem: "Yas1r", obra: "MagicalGirlB", info: "cap. 6" },
];

export const comentarios = [
  { autor: "Yorick0", texto: "Fechou aquele arco lendário! 🔥", quando: "há 3 dias" },
  { autor: "Frenzy", texto: "Bora maratonar a temporada nova?", quando: "há 1 semana" },
];

export const linksSociais = [
  { label: "Facebook", href: "#" },
  { label: "Instagram", href: "#" },
  { label: "YouTube", href: "#" },
];

export const linksSite = [
  { label: "Sobre", href: "#" },
  { label: "Termos", href: "#" },
  { label: "Privacidade", href: "#" },
];
