"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  LANGUAGE_KEY,
  isLanguage,
  localeFor,
  translate,
  translateDynamic,
  type Language,
  type Vars,
} from "../lib/i18n";
import { readStored, writeStored } from "../lib/storage";

type I18nState = {
  lang: Language;
  /** BCP 47 locale for Intl formatting, e.g. "kn-IN". */
  locale: string;
  setLang: (lang: Language) => void;
  /** Fixed interface text (English is the key). */
  t: (key: string, vars?: Vars) => string;
  /** Text built at runtime by data modules (alert reasons, outlooks, errors). */
  tx: (text: string) => string;
};

const I18nContext = createContext<I18nState | null>(null);

export function useT() {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useT must be used inside I18nProvider");
  return value;
}

export default function I18nProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [lang, setLangState] = useState<Language>("en");
  useEffect(() => {
    const stored = readStored(LANGUAGE_KEY);
    if (isLanguage(stored)) setLangState(stored);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const setLang = useCallback((next: Language) => {
    setLangState(next);
    writeStored(LANGUAGE_KEY, next);
  }, []);
  const value = useMemo<I18nState>(
    () => ({
      lang,
      locale: localeFor(lang),
      setLang,
      t: (key, vars) => translate(lang, key, vars),
      tx: (text) => translateDynamic(lang, text),
    }),
    [lang, setLang],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
