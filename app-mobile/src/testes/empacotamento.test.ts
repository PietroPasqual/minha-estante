import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const RAIZ = join(__dirname, "..", "..");
const lerJson = (nome: string) => JSON.parse(readFileSync(join(RAIZ, nome), "utf8")) as never;

const app = lerJson("app.json") as { expo: Record<string, never> };
const eas = lerJson("eas.json") as { build: Record<string, Record<string, unknown>> };
const pacote = lerJson("package.json") as {
  dependencies: Record<string, string>;
};
const expo = app.expo as unknown as {
  name: string;
  slug: string;
  version: string;
  icon: string;
  orientation: string;
  userInterfaceStyle: string;
  backgroundColor: string;
  newArchEnabled: boolean;
  splash: { image: string; backgroundColor: string };
  ios: { bundleIdentifier: string; deploymentTarget: string };
  android: {
    package: string;
    minSdkVersion: number;
    blockedPermissions: string[];
    adaptiveIcon: { foregroundImage: string };
    edgeToEdgeEnabled?: boolean;
  };
  plugins: (string | [string, Record<string, unknown>])[];
};

function png(caminho: string): { largura: number; altura: number; tipo: number; bytes: number } {
  const d = readFileSync(join(RAIZ, caminho));
  if (!d.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    throw new Error(`${caminho} não é PNG`);
  }
  return {
    largura: d.readUInt32BE(16),
    altura: d.readUInt32BE(20),
    // 2 = RGB (sem alfa), 6 = RGBA
    tipo: d.readUInt8(25),
    bytes: statSync(join(RAIZ, caminho)).size,
  };
}

// ---------- o ícone do iOS não pode ter canal alfa ----------
// A App Store recusa. E o primeiro plano do ícone adaptativo do Android
// PRECISA de transparência, senão o recorte da máscara desenha um quadrado
// dentro do círculo. São exigências OPOSTAS, então são dois arquivos.
describe("os ícones", () => {
  it("o do iOS é RGB, sem alfa", () => {
    expect(png(expo.icon).tipo).toBe(2);
  });

  it("o primeiro plano do adaptativo é RGBA, com alfa", () => {
    expect(png(expo.android.adaptiveIcon.foregroundImage).tipo).toBe(6);
  });

  it("os dois são 1024×1024, que é o que a App Store pede", () => {
    for (const caminho of [expo.icon, expo.android.adaptiveIcon.foregroundImage]) {
      const { largura, altura } = png(caminho);
      expect({ largura, altura }).toEqual({ largura: 1024, altura: 1024 });
    }
  });

  it("nenhum é um arquivo vazio disfarçado", () => {
    for (const caminho of [
      expo.icon,
      expo.android.adaptiveIcon.foregroundImage,
      expo.splash.image,
    ]) {
      expect(png(caminho).bytes).toBeGreaterThan(1000);
    }
  });
});

// ---------- as permissões que o app NÃO usa ----------
// O React Native declara READ/WRITE_EXTERNAL_STORAGE e SYSTEM_ALERT_WINDOW
// por padrão. Nenhuma delas é usada aqui, e `SYSTEM_ALERT_WINDOW` é
// "desenhar sobre outros apps" — aparece na loja e faz a pessoa desinstalar.
//
// Medido com `expo prebuild`: sem este bloqueio as cinco entram no
// manifesto; com ele, as três saem com `tools:node="remove"`.
describe("as permissões do Android", () => {
  const BLOQUEADAS = [
    "android.permission.READ_EXTERNAL_STORAGE",
    "android.permission.WRITE_EXTERNAL_STORAGE",
    "android.permission.SYSTEM_ALERT_WINDOW",
  ];

  it.each(BLOQUEADAS)("%s está bloqueada", (permissao) => {
    expect(expo.android.blockedPermissions).toContain(permissao);
  });

  // INTERNET e VIBRATE ficam: uma é o app inteiro, a outra é o expo-haptics.
  it("nem INTERNET nem VIBRATE são bloqueadas", () => {
    expect(expo.android.blockedPermissions).not.toContain("android.permission.INTERNET");
    expect(expo.android.blockedPermissions).not.toContain("android.permission.VIBRATE");
  });

  it("nenhuma permissão é PEDIDA no app.json — o app não usa câmera, local nem contatos", () => {
    expect(expo.android).not.toHaveProperty("permissions");
  });
});

// ---------- o Face ID que o app nunca pede ----------
// O `expo-secure-store` escreve `NSFaceIDUsageDescription` por padrão, com
// um texto genérico. O app nunca passa `requireAuthentication`, então a
// frase descreveria uma capacidade que não existe — e a revisão da Apple lê
// essas frases.
describe("os plugins", () => {
  const secureStore = expo.plugins.find((p) => Array.isArray(p) && p[0] === "expo-secure-store") as
    [string, { faceIDPermission: boolean }] | undefined;

  it("o secure-store desliga a frase do Face ID", () => {
    expect(secureStore?.[1].faceIDPermission).toBe(false);
  });

  it("todo plugin declarado é dependência de verdade", () => {
    const nomes = expo.plugins.map((p) => (Array.isArray(p) ? p[0] : p));
    const ausentes = nomes.filter((n) => !pacote.dependencies[n]);
    expect(ausentes).toEqual([]);
  });
});

// ---------- `edgeToEdgeEnabled` é chave morta ----------
// O Android 16 torna edge-to-edge obrigatório, e o prebuild avisa que a
// chave não é mais aceita. Deixá-la ali é ruído que parece configuração.
describe("as chaves que não existem mais", () => {
  it("edgeToEdgeEnabled saiu do app.json", () => {
    expect(expo.android.edgeToEdgeEnabled).toBeUndefined();
  });
});

describe("os alvos, e as decisões que eles carregam", () => {
  // Decisão do dono, no Passo 1: iOS 16 e API 26.
  it("iOS 16 e Android API 26", () => {
    expect(expo.ios.deploymentTarget).toBe("16.0");
    expect(expo.android.minSdkVersion).toBe(26);
  });

  it("o identificador é o mesmo nas duas lojas", () => {
    expect(expo.ios.bundleIdentifier).toBe(expo.android.package);
  });

  it("a nova arquitetura está ligada", () => {
    expect(expo.newArchEnabled).toBe(true);
  });

  it("o app segue o tema do sistema, e trava em retrato", () => {
    expect(expo.userInterfaceStyle).toBe("automatic");
    expect(expo.orientation).toBe("portrait");
  });

  // O fundo do splash é a tinta do masthead, e não branco: um flash branco
  // antes da primeira pintura é o que mais parece defeito num app escuro.
  it("o fundo do splash é a tinta da marca", () => {
    expect(expo.splash.backgroundColor).toBe("#181410");
  });

  // A janela nativa, atrás das telas (ADR 0071): entre a abertura e a
  // primeira pintura ela aparece, e com a cor da abertura a passagem não
  // pisca. Sem o `expo-system-ui`, a chave não chega ao Android.
  it("a janela nasce na cor da abertura, e o pacote que a aplica está instalado", () => {
    expect(expo.backgroundColor).toBe(expo.splash.backgroundColor);
    expect(pacote.dependencies["expo-system-ui"]).toBeDefined();
  });
});

describe("os perfis de build", () => {
  it("existem os quatro: local, preview, teste e produção", () => {
    expect(Object.keys(eas.build).sort()).toEqual(["local", "preview", "producao", "teste"]);
  });

  // ---------- produção NÃO é development client ----------
  // Um build de loja com o cliente de desenvolvimento embutido leva o menu
  // de dev e o carregador de bundle remoto para dentro do app publicado.
  it("só os perfis internos têm o cliente de desenvolvimento", () => {
    expect(eas.build.local?.developmentClient).toBe(true);
    expect(eas.build.preview?.developmentClient).toBe(true);
    expect(eas.build.producao?.developmentClient).toBeUndefined();
    expect(eas.build.teste?.developmentClient).toBeUndefined();
  });

  // ---------- o perfil de teste (ADR 0055) ----------
  // O APK que o dono instala para validar no aparelho: roda sozinho, com o
  // JavaScript embutido e sem o Metro, e não vai para a loja.
  it("o de teste é um APK interno que roda sozinho", () => {
    expect(eas.build.teste?.distribution).toBe("internal");
    expect(eas.build.teste?.android).toEqual({ buildType: "apk" });
  });

  it("produção vai para a loja, e os outros não", () => {
    expect(eas.build.producao?.distribution).toBe("store");
    expect(eas.build.local?.distribution).toBe("internal");
  });

  it("cada perfil tem canal próprio — um preview não pode receber o bundle de produção", () => {
    const canais = Object.values(eas.build).map((p) => p.channel);
    expect(new Set(canais).size).toBe(canais.length);
  });
});
