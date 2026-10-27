import { useState } from "react";
import { useCampos } from "../../../store/useCampos";
import * as perfilService from "../../../services/perfilService";
import { useObrasAtivas } from "../../../hooks/useObrasAtivas";
import { calcularStats } from "../../../lib/conquistas";
import {
  moldurasNaGrade,
  molduraEmUso,
  molduraLiberada,
  progressoDaMoldura,
  requisitoEmTexto,
} from "../../../lib/molduras";
import { inicialDe } from "../../../lib/helpers";
import MolduraArte from "../../../components/MolduraArte";
import { PALETA_PERFIL, classeDeAcento, estiloDeAcento } from "../../../lib/paletaPerfil";

// ---------- A grade de molduras ----------
// Irmã da paleta de cores, e com uma diferença que é o ponto: a cor está
// aberta desde o primeiro dia; a moldura se GANHA. Por isso esta grade
// mostra todas, e não só as liberadas. (Menos as de presente, a Soneca e
// o Inverno: essas só aparecem para quem as ganhou — ver `moldurasNaGrade`.)
//
// ---------- por que a trancada aparece ----------
// Esconder o que não se tem faz a grade parecer completa e some com o
// convite: ninguém procura o que não sabe que existe. Ela aparece
// apagada, com o cadeado, o que falta e o quanto falta.
//
// O botão trancado é `disabled`, e não um botão que avisa ao clicar: um
// alvo que aceita o clique e responde "você não pode" gasta o gesto de
// quem já viu o cadeado.

// As molduras que chegaram depois da instalação, cada uma com o arquivo
// pequeno que abre a lista do banco para ela. Todos trazem a lista
// inteira, então qualquer um serve para quem não rodou nenhum.
const MIGRACAO_DA_MOLDURA = {
  soneca: "moldura-soneca.sql",
  arvore: "moldura-arvore.sql",
  vampiro: "moldura-vampiro.sql",
  inverno: "moldura-inverno.sql",
};

export default function MolduraCard() {
  const { user, perfil, setPerfil, mostrarToast, leituras, moldurasCedidas } = useCampos(
    "user",
    "perfil",
    "setPerfil",
    "mostrarToast",
    "leituras",
    "moldurasCedidas"
  );
  const obras = useObrasAtivas();
  const [salvando, setSalvando] = useState(false);

  const stats = calcularStats(obras, { leituras });
  const nome = user?.user_metadata?.display_name || perfil?.username || "Leitor";
  // O que ESTÁ guardado, e o que está VALENDO. Podem divergir: apagar
  // obras derruba "Colecionador" e com ele a Grade, e a escolha
  // continua no banco. É a mesma regra do título — o banco guarda a
  // escolha, o direito é recalculado.
  const guardada = (perfil && perfil.moldura) || null;
  const emUso = molduraEmUso(guardada, stats, leituras, moldurasCedidas);

  // Mesmo desenho de gravação do `AparenciaDaEstante`: otimista, com
  // volta, e a mensagem do 42703 dizendo QUAL migração falta.
  const gravar = async (campos) => {
    if (salvando || !user) return;
    const anterior = perfil;
    setSalvando(true);
    setPerfil({ ...perfil, ...campos });
    try {
      setPerfil(await perfilService.salvarAparencia(user.id, campos));
    } catch (e) {
      setPerfil(anterior);
      // Preto e Branco chegaram depois: sem a migração delas, o CHECK da
      // cor recusa (23514) — e a mensagem aponta o arquivo certo.
      const corNova =
        String(e && e.code) === "23514" && /_cor(_destaque)?_valida/.test(String(e && e.message));
      // A Soneca, a Árvore, o Vampiro e o Inverno chegaram depois das outras dez: sem a migração
      // de cada uma, é o CHECK da própria moldura que recusa, e o aviso
      // aponta o arquivo pequeno dela — e não o perfil-fase-2.sql inteiro,
      // que é o de quem não tem moldura nenhuma.
      const molduraNova =
        String(e && e.code) === "23514" && /perfis_moldura_valida/.test(String(e && e.message));
      const semColuna =
        String(e && e.code) === "42703" || /moldura|column/i.test(String(e && e.message));
      mostrarToast(
        corNova
          ? "Esta cor precisa da migração do banco (supabase/cores-preto-e-branco.sql)."
          : molduraNova
            ? `Esta moldura precisa da migração do banco (supabase/${MIGRACAO_DA_MOLDURA[campos.moldura] || "moldura-arvore.sql"}).`
            : semColuna
              ? "A moldura precisa da migração do banco (supabase/perfil-fase-2.sql)."
              : "Não foi possível salvar a moldura."
      );
    } finally {
      setSalvando(false);
    }
  };

  // Clicar na que já está escolhida DESLIGA. É o mesmo gesto da paleta
  // de cores, e evita um botão "sem moldura" que só existiria para
  // desfazer.
  const escolher = (id) => gravar({ moldura: guardada === id ? null : id });

  // ---------- a cor da moldura é separada da cor do perfil ----------
  // A `cor_destaque` pinta o app inteiro de quem visita — rail,
  // cabeçalho, barra de baixo, barras de progresso. A moldura é um
  // enfeite em volta de UMA foto, e não havia motivo para as duas serem
  // a mesma escolha além de ninguém ter perguntado.
  //
  // Nulo quer dizer "a mesma do perfil", e é o padrão: quem não quiser
  // pensar nisso não precisa.
  const corDaMoldura = (perfil && perfil.moldura_cor) || null;
  const trocarCorDaMoldura = (id) => gravar({ moldura_cor: corDaMoldura === id ? null : id });
  const estiloDaCor = estiloDeAcento(corDaMoldura);

  return (
    <div className="field">
      <span className="rotulo-grupo" id="g-moldura">
        Moldura do avatar
      </span>
      <p className="label-hint">
        Aparece em volta da sua foto, no seu perfil e para quem te vê. Usa a cor que você escolheu.
      </p>

      <div className="molduras-grade" role="group" aria-labelledby="g-moldura">
        {moldurasNaGrade(moldurasCedidas).map((m) => {
          const liberada = molduraLiberada(m, stats, leituras, moldurasCedidas);
          const escolhida = emUso === m.id;
          const p = liberada ? null : progressoDaMoldura(m, stats, leituras);
          return (
            <button
              key={m.id}
              type="button"
              className={`moldura-opcao ${liberada ? "" : "trancada"}`}
              // ---------- o estado vai no `aria-pressed`, não na cor ----------
              // Quem não distingue a borda mais escura precisa de outro
              // caminho, e este é o que o leitor de tela já anuncia.
              aria-pressed={escolhida}
              disabled={!liberada || salvando}
              onClick={() => escolher(m.id)}
            >
              {/* A amostra pinta com a cor ESCOLHIDA PARA A MOLDURA, e
                  não com a do perfil: a prévia que mostra outra cor é a
                  mesma classe de defeito da amostra redonda num avatar
                  quadrado — ela promete uma coisa e a tela faz outra. */}
              <span
                className={`moldura-amostra moldura-${m.id} ${classeDeAcento(corDaMoldura)}`}
                style={estiloDaCor}
                aria-hidden="true"
              >
                {inicialDe(nome)}
                {/* Só a ESCOLHIDA se mexe: doze amostras dançando ao mesmo
                    tempo seriam ruído, e a que está em uso é a que a
                    pessoa quer ver como vai ficar. */}
                <MolduraArte id={m.id} animar={escolhida} />
              </span>
              <span className="moldura-nome">{m.nome}</span>
              {liberada ? null : (
                <>
                  {/* O cadeado é redundante de propósito: a opacidade
                      sozinha não é informação para quem não a enxerga, e
                      o `disabled` já diz ao leitor de tela. O emoji é
                      para o olho. */}
                  <span className="moldura-requisito">🔒 {requisitoEmTexto(m)}</span>
                  {p ? (
                    <span className="moldura-progresso">
                      {p.atual}/{p.alvo}
                    </span>
                  ) : null}
                </>
              )}
            </button>
          );
        })}
      </div>

      {/* ---------- e a cor dela ----------
          Só aparece com uma moldura ligada: escolher a cor de uma coisa
          que não está na tela é uma pergunta sem assunto. */}
      {emUso && (
        <>
          <span className="rotulo-grupo alt" id="g-moldura-cor">
            Cor da moldura
          </span>
          <p className="label-hint">
            Sem escolher, ela usa a mesma cor de destaque do seu perfil. Escolha aqui se quiser a
            moldura de uma cor e o resto do app de outra.
          </p>
          <div className="chips grade-3 chips-cor" role="group" aria-labelledby="g-moldura-cor">
            {PALETA_PERFIL.map((c) => (
              // Mesmo desenho da paleta do perfil, e de propósito: são a
              // mesma pergunta em dois lugares, e duas aparências
              // fariam parecer duas coisas diferentes. A bolinha é
              // `aria-hidden`; quem tem nome é o botão.
              <button
                key={c.id}
                type="button"
                className={`chip chip-cor ${corDaMoldura === c.id ? "on" : ""}`}
                aria-pressed={corDaMoldura === c.id}
                disabled={salvando}
                onClick={() => trocarCorDaMoldura(c.id)}
                style={{ "--acento-claro": c.claro, "--acento-escuro": c.escuro }}
              >
                <span className="chip-bolinha tem-acento" aria-hidden="true" />
                {c.nome}
              </button>
            ))}
            <button
              type="button"
              className={`chip ${!corDaMoldura ? "on" : ""}`}
              aria-pressed={!corDaMoldura}
              disabled={salvando}
              onClick={() => trocarCorDaMoldura(corDaMoldura)}
            >
              A do perfil
            </button>
          </div>
        </>
      )}
    </div>
  );
}
