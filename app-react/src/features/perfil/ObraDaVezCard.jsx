import Capa from "../../components/Capa";
import Modulo from "./Modulo";
import { IconeTipo } from "../../components/Icons";
import { estaArquivada } from "../../lib/arquivo";
import { fmtChap, tipoDe } from "../../lib/helpers";
import { trechoDaResenha } from "../../lib/resenhas";
import { estaOculto } from "./modulos";

// ---------- A obra da vez ----------
// A única vitrine 100% à mão: não há regra automática nenhuma, e é isso
// que a separa do "Lendo agora". Por isso ela — e só ela entre os
// módulos — tem estado VAZIO para o dono: sem um convite, um recurso que
// depende inteiramente de escolha nunca seria descoberto.
//
// Para quem visita, vazio é invisível. Ninguém abre o perfil de outra
// pessoa para ler "ela ainda não escolheu".
//
// ---------- a resenha não desce para quem visita, e é de propósito ----------
// A `estante_do_perfil` recorta as colunas que o amigo recebe, e
// `resenha` está fora — com uma prova no próprio SQL guardando isso
// (`estante_do_perfil() nao devolve resenha nem link`). Então o trecho
// daqui só aparece para o dono, que está vendo a PRÓPRIA resenha.
//
// Abrir a resenha da obra escolhida para quem visita é possível — uma
// função estreita, só para essa obra, atrás da `pode_ver_estante` — e é
// decisão de produto, não de código: a regra desta fase é que nada novo
// abre dado que hoje está fechado. Está anotado no PENDENTE.md.
export default function ObraDaVezCard({ obras, escolhida, ordem, aoAbrir, acao = null }) {
  if (estaOculto(ordem, "obra-da-vez")) return null;

  // Arquivar não apaga, então a FK não ajuda aqui: quem arquivou desfez
  // a escolha, e continuar mostrando seria o app afirmando o contrário.
  // É a mesma regra do `escolhidaAMao` em lib/lendoAgora.js.
  const obra = (obras || []).find((o) => o.id === escolhida && !estaArquivada(o));

  if (!obra) {
    if (!aoAbrir) return null;
    return (
      <Modulo acao={acao} id="obra-da-vez" alca="A vez" titulo="Obra da vez">
        <p className="perfil-empty">
          Escolha uma obra para ficar em destaque no seu perfil, com capa grande, sua nota e um
          trecho da sua resenha. É em Configurações › Aparência.
        </p>
      </Modulo>
    );
  }

  const t = tipoDe(obra);
  const trecho = aoAbrir && obra.resenha ? trechoDaResenha(obra.resenha) : null;
  const Alvo = aoAbrir ? "button" : "div";

  return (
    <Modulo acao={acao} id="obra-da-vez" alca="A vez" titulo="Obra da vez">
      <div className="davez">
        <Alvo
          className={`davez-capa ${aoAbrir ? "" : "somente-ver"}`}
          {...(aoAbrir
            ? { type: "button", onClick: () => aoAbrir(obra), title: `Editar ${obra.name}` }
            : {})}
        >
          <Capa url={obra.cover_url} nome={obra.name} tipo={obra.tipo} />
        </Alvo>

        <div className="davez-txt">
          <p className="davez-nome display">{obra.name}</p>
          <p className="davez-tipo">
            <IconeTipo tipo={obra.tipo} aria-hidden="true" /> {t.label}
          </p>
          {/* A nota é do dono, e ela JÁ desce para quem visita (está no
              recorte da `estante_do_perfil`, e o card da estante do
              amigo a desenha). Aqui ela só ganha tamanho. */}
          {obra.rating !== null && obra.rating !== undefined && (
            <p className="davez-nota display">
              ★ {fmtChap(obra.rating)}
              <span className="davez-nota-de">/10</span>
            </p>
          )}
        </div>
      </div>

      {trecho && (
        <blockquote className="davez-resenha">
          {trecho}
          {/* ---------- o aviso, em vez do borrão ----------
              O `SpoilerBlur` existe para a resenha de OUTRA pessoa: a
              sua você já sabe o que escreveu, e borrá-la para você
              mesmo seria teatro. O que o dono precisa saber aqui é
              OUTRA coisa — que ela está marcada —, e é isso que a linha
              diz. No dia em que a resenha descer para quem visita, o
              borrão entra no lado de lá. */}
          {obra.resenha_spoiler && <span className="davez-spoiler">⚠ Marcada como spoiler</span>}
        </blockquote>
      )}
    </Modulo>
  );
}
