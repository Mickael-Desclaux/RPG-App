import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { linesDir, repoRoot } from "./config";
import { LinesFileError, loadLines, parseScenario } from "./lines";

const file = "content/lines/test.md";

function failure(run: () => unknown) {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(LinesFileError);
    return (error as Error).message;
  }
  throw new Error("aucune erreur levée");
}

describe("bibliothèque de répliques", () => {
  it("charge l'exemple du repo", () => {
    const { scenarios } = loadLines(linesDir);
    const tree = scenarios.map(({ id, title, scenes }) => ({
      id,
      title,
      scenes: scenes.map((scene) => [scene.title, scene.lines.map((line) => line.id)]),
    }));
    expect(tree).toEqual([
      {
        id: "exemple",
        title: "Épave du Vanguard",
        scenes: [
          ["Le réveil", ["reveil-intro", "reveil-oxygene", "reveil-porte"]],
          ["La passerelle", ["passerelle-signal", "passerelle-mensonge"]],
        ],
      },
    ]);
  });

  it("joint les lignes d'un paragraphe par une espace et les paragraphes par une ligne vide", () => {
    const source = [
      "# Titre",
      "## Scène",
      "### une-ligne",
      "",
      "  Première ligne",
      "suite du paragraphe.  ",
      "",
      "",
      "Second paragraphe.",
      "",
    ].join("\r\n");
    expect(parseScenario(file, source)).toEqual({
      id: "test",
      title: "Titre",
      scenes: [
        {
          title: "Scène",
          lines: [
            { id: "une-ligne", text: "Première ligne suite du paragraphe.\n\nSecond paragraphe." },
          ],
        },
      ],
    });
  });

  const ok = "# Titre\n## Scène\n### intro\nBonjour.\n";

  it.each([
    ["un fichier vide", "", 1],
    ["un texte avant le titre", "\nBonjour\n# Titre", 2],
    ["une scène avant le titre", "## Scène\n# Titre", 1],
    ["un titre en double", `${ok}# Autre`, 5],
    ["un titre vide", "#\n## Scène\n### intro\nBonjour.", 1],
    ["une réplique avant toute scène", "# Titre\n### intro\nBonjour.", 2],
    ["un titre de niveau 4", `${ok}#### Détail`, 5],
    ["un texte hors d'une réplique", "# Titre\n## Scène\nBonjour.", 3],
    ["un identifiant invalide", "# Titre\n## Scène\n### Intro Ripley\nBonjour.", 3],
    ["un identifiant en double", `${ok}\n### intro\nEncore.`, 6],
    ["une scène sans réplique", "# Titre\n## Vide\n## Scène\n### intro\nBonjour.", 2],
    ["un scénario sans scène", "\n# Titre\n", 2],
    ["une réplique sans texte", "# Titre\n## Scène\n### intro\n\n### suite\nBonjour.", 3],
    ["une réplique trop longue", `# Titre\n## Scène\n### intro\n${"a".repeat(2001)}`, 3],
  ])("refuse %s en indiquant la ligne", (_, source, line) => {
    expect(failure(() => parseScenario(file, source))).toMatch(new RegExp(`^${file}:${line}: `));
  });

  it("nomme la première définition d'un identifiant en double", () => {
    expect(failure(() => parseScenario(file, `${ok}\n### intro\nEncore.`))).toBe(
      `${file}:6: identifiant « intro » déjà défini dans ${file}:3`,
    );
  });

  it("refuse un nom de fichier qui n'est pas un identifiant", () => {
    expect(failure(() => parseScenario("content/lines/Mon Scénario.md", ok))).toMatch(
      /^content\/lines\/Mon Scénario\.md:1: /,
    );
  });

  it("accepte une réplique de 2000 caractères", () => {
    const text = "a".repeat(2000);
    const [scene] = parseScenario(file, `# T\n## S\n### l\n${text}`).scenes;
    expect(scene?.lines).toEqual([{ id: "l", text }]);
  });
});

describe("chargement d'un dossier", () => {
  const dirs: string[] = [];
  const tempDir = (files: Record<string, string>) => {
    const dir = mkdtempSync(join(tmpdir(), "rpg-lines-"));
    dirs.push(dir);
    for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
    return dir;
  };

  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  it("refuse un identifiant déjà défini dans un autre fichier", () => {
    const dir = tempDir({
      "b.md": "# B\n## Scène\n### autre\nSalut.\n### intro\nEncore.",
      "a.md": "# A\n\n## Scène\n### intro\nBonjour.",
    });
    const path = (name: string) => relative(repoRoot, join(dir, name));
    expect(failure(() => loadLines(dir))).toBe(
      `${path("b.md")}:5: identifiant « intro » déjà défini dans ${path("a.md")}:4`,
    );
  });

  it("charge les .md par ordre de nom et ignore les autres fichiers", () => {
    const dir = tempDir({
      "zeta.md": "# Z\n## S\n### z\nZ.",
      "notes.txt": "pas du markdown",
      "alpha.md": "# A\n## S\n### a\nA.",
    });
    expect(loadLines(dir).scenarios.map((scenario) => scenario.id)).toEqual(["alpha", "zeta"]);
  });

  it("renvoie une bibliothèque vide pour un dossier vide", () => {
    expect(loadLines(tempDir({}))).toEqual({ scenarios: [] });
  });

  it("refuse un dossier absent en le nommant", () => {
    const dir = join(tempDir({}), "absent");
    expect(failure(() => loadLines(dir))).toContain(dir);
  });
});
