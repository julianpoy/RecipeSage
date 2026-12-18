import { app } from "electron";
import { readdirSync, readFileSync } from "fs";
import path from "path";
import { getRendererDir } from "./getRendererDir";

const FALLBACK_LANGUAGE = "en-us";

const translationsByLanguage = new Map<string, Record<string, string>>();
let selectedLanguage = FALLBACK_LANGUAGE;

function getTranslationsDir(): string {
  if (app.isPackaged) {
    return path.join(getRendererDir(), "assets", "i18n");
  }
  return path.join(app.getAppPath(), "../frontend/src/assets/i18n");
}

function getAvailableLanguages(): string[] {
  return readdirSync(getTranslationsDir()).map(
    (fileName) => path.parse(fileName).name,
  );
}

function getTranslations(language: string): Record<string, string> {
  let translations = translationsByLanguage.get(language);
  if (!translations) {
    const filePath = path.join(getTranslationsDir(), `${language}.json`);
    const loadedTranslations: Record<string, string> = JSON.parse(
      readFileSync(filePath, "utf8"),
    );
    translations = loadedTranslations;
    translationsByLanguage.set(language, translations);
  }
  return translations;
}

export function setTranslationLanguage(language: string): void {
  if (getAvailableLanguages().includes(language)) selectedLanguage = language;
}

export function translate(
  key: string,
  values: Record<string, string> = {},
): string {
  try {
    const template =
      getTranslations(selectedLanguage)[key] ||
      getTranslations(FALLBACK_LANGUAGE)[key] ||
      key;

    return template.replace(
      /\{\{\s*(\w+)\s*\}\}/g,
      (match, name) => values[name] ?? match,
    );
  } catch (e) {
    console.error("Failed to load translations", e);
    return key;
  }
}
