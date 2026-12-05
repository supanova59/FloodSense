"use client";
import { useApp } from "./AppProvider";
import { useT } from "./I18n";

export default function ShowIntroButton() {
  const { openIntro } = useApp();
  const { t } = useT();
  return (
    <button type="button" className="btn-secondary" onClick={openIntro}>
      {t("Show the introduction again")}
    </button>
  );
}
