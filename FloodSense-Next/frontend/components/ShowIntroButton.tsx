"use client";
import { useApp } from "./AppProvider";

export default function ShowIntroButton() {
  const { openIntro } = useApp();
  return (
    <button type="button" className="btn-secondary" onClick={openIntro}>
      Show the introduction again
    </button>
  );
}
