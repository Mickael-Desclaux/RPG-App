import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, relative } from "node:path";
import {
  ContentId,
  type Line,
  LineId,
  type LinesLibrary,
  type Scenario,
  type Scene,
  SpeakText,
} from "@rpg/shared";
import { repoRoot } from "./config";

export const LINES = Symbol("LinesLibrary");

export class LinesFileError extends Error {}

type Row =
  | { kind: "blank" }
  | { kind: "text"; text: string }
  | { kind: "heading"; level: number; text: string };

function classify(raw: string): Row {
  const row = raw.trim();
  if (row === "") return { kind: "blank" };
  const heading = /^(#+)(?:\s+(.*))?$/.exec(row);
  if (!heading?.[1]) return { kind: "text", text: row };
  return { kind: "heading", level: heading[1].length, text: (heading[2] ?? "").trim() };
}

const MISSING_TITLE = "le fichier doit commencer par le titre du scénario (« # Titre »)";

export function parseScenario(
  file: string,
  source: string,
  seen = new Map<LineId, string>(),
): Scenario {
  const error = (at: number, message: string) => new LinesFileError(`${file}:${at}: ${message}`);
  const id = basename(file, ".md");
  if (!ContentId.safeParse(id).success) {
    throw error(1, `nom de fichier invalide : « ${id} » (minuscules, chiffres et tirets)`);
  }

  let title: { text: string; at: number } | undefined;
  const scenes: Scene[] = [];
  let scene: { value: Scene; at: number } | undefined;
  let line: { value: Line; at: number; text: string; gap: boolean } | undefined;

  const closeLine = () => {
    if (!line) return;
    const text = SpeakText.safeParse(line.text);
    if (!text.success) {
      throw error(
        line.at,
        line.text === ""
          ? `réplique « ${line.value.id} » sans texte`
          : `réplique « ${line.value.id} » trop longue (${line.text.length} caractères, 2000 max)`,
      );
    }
    line.value.text = text.data;
    line = undefined;
  };

  const closeScene = () => {
    closeLine();
    if (scene?.value.lines.length === 0) throw error(scene.at, "scène sans réplique");
    scene = undefined;
  };

  for (const [index, raw] of source.split(/\r?\n/).entries()) {
    const at = index + 1;
    const row = classify(raw);

    if (row.kind === "blank") {
      if (line) line.gap = line.text !== "";
      continue;
    }
    if (!title && !(row.kind === "heading" && row.level === 1)) throw error(at, MISSING_TITLE);

    if (row.kind === "text") {
      if (!line) {
        throw error(at, "texte hors d'une réplique (ajouter « ### identifiant » au-dessus)");
      }
      line.text += line.text === "" ? row.text : `${line.gap ? "\n\n" : " "}${row.text}`;
      line.gap = false;
      continue;
    }

    if (row.level === 1) {
      if (title) throw error(at, `titre de scénario en double (déjà ligne ${title.at})`);
      if (row.text === "") throw error(at, "titre de scénario vide");
      title = { text: row.text, at };
    } else if (row.level === 2) {
      closeScene();
      if (row.text === "") throw error(at, "titre de scène vide");
      scene = { value: { title: row.text, lines: [] }, at };
      scenes.push(scene.value);
    } else if (row.level === 3) {
      if (!scene) {
        throw error(at, "réplique hors d'une scène (ajouter « ## Titre de scène » au-dessus)");
      }
      closeLine();
      const lineId = LineId.safeParse(row.text);
      if (!lineId.success) {
        throw error(
          at,
          `identifiant de réplique invalide « ${row.text} » (minuscules, chiffres et tirets)`,
        );
      }
      const first = seen.get(lineId.data);
      if (first) throw error(at, `identifiant « ${lineId.data} » déjà défini dans ${first}`);
      seen.set(lineId.data, `${file}:${at}`);
      line = { value: { id: lineId.data, text: "" }, at, text: "", gap: false };
      scene.value.lines.push(line.value);
    } else {
      throw error(
        at,
        `niveau de titre non pris en charge (${"#".repeat(row.level)}) : utiliser #, ## ou ###`,
      );
    }
  }

  closeScene();
  if (!title) throw error(1, MISSING_TITLE);
  if (scenes.length === 0) throw error(title.at, "scénario sans scène");
  return { id, title: title.text, scenes };
}

export function loadLines(dir: string): LinesLibrary {
  if (!existsSync(dir)) throw new LinesFileError(`dossier de répliques introuvable : ${dir}`);
  const seen = new Map<LineId, string>();
  const scenarios = readdirSync(dir)
    .filter((name) => name.endsWith(".md"))
    .sort()
    .map((name) => {
      const path = join(dir, name);
      return parseScenario(relative(repoRoot, path), readFileSync(path, "utf8"), seen);
    });
  return { scenarios };
}
