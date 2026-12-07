"use client";
import { useEffect, useState } from "react";
import { ImageIcon, Plus, Trash2 } from "lucide-react";
import {
  MAX_PHOTO_LENGTH,
  validateReport,
  type ReportInput,
} from "../lib/reports";
import { useApp } from "./AppProvider";
import { getZone } from "../lib/demo";
import { compressPhoto } from "../lib/photo";
import { localVerify, serverVerify, type Verification } from "../lib/verification";
import type { LocationWeather } from "../lib/weather";

/** Server check (rules + Gemini) first; browser rule checks if the service is unreachable. */
async function checkReport(
  input: ReportInput,
  image: File | null,
  weather: LocationWeather | undefined,
): Promise<Verification> {
  const zone = getZone(input.zone);
  const photo = image ? await compressPhoto(image).catch(() => undefined) : undefined;
  try {
    return await serverVerify({
      reportType: "FLOODING",
      depthCm: input.cm,
      description: input.note,
      lat: zone.lat,
      lng: zone.lng,
      photo,
    });
  } catch {
    return localVerify({
      depthCm: input.cm,
      note: input.note,
      blocked: input.blocked,
      weather,
      hasPhoto: !!image,
    });
  }
}
import Modal from "./Modal";
import { AreaSelect } from "./ui";
import { useT } from "./I18n";

const NOTE_LIMIT = 400;

/** Downscale to at most 640 px and re-encode as JPEG so it fits tab storage. */
async function shrinkPhoto(file: File): Promise<string | undefined> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    for (const quality of [0.75, 0.6, 0.45]) {
      const url = canvas.toDataURL("image/jpeg", quality);
      if (url.length <= MAX_PHOTO_LENGTH) return url;
    }
  } catch {
    // Fall through: the report is saved without the photo.
  }
  return undefined;
}
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

export default function ReportDialog({
  onClose,
  onSubmit,
  mode,
}: {
  onClose: () => void;
  onSubmit: (input: ReportInput) => Promise<void>;
  mode: "session" | "api";
}) {
  const { area, weather } = useApp();
  const { t, tx } = useT();
  const [zone, setZone] = useState(area),
    [depth, setDepth] = useState("25"),
    [blocked, setBlocked] = useState(false),
    [note, setNote] = useState(""),
    [image, setImage] = useState<File | null>(null),
    [preview, setPreview] = useState(""),
    [imageError, setImageError] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [stage, setStage] = useState("");
  useEffect(() => {
    if (!image) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(image);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);
  const noteTooLong = note.trim().length > NOTE_LIMIT;
  return (
    <Modal
      titleId="report-title"
      kicker={t("Community contribution")}
      title={t("Report a condition")}
      sub={
        mode === "session"
          ? t("Saved in this browser tab only.")
          : t("Submitted as an unverified observation.")
      }
      busy={busy}
      onClose={onClose}
    >
      <form
        className="space-y-4"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          if (noteTooLong || imageError) return;
          try {
            setBusy(true);
            const photo =
              image && mode === "session" ? await shrinkPhoto(image) : undefined;
            const input = validateReport({
              zone,
              cm: Number(depth),
              blocked,
              note,
              photo,
            });
            setStage(image ? "Checking photo and report…" : "Checking report…");
            const verification = await checkReport(input, image, weather.data[zone]);
            setStage("Saving…");
            await onSubmit({ ...input, verification });
            onClose();
          } catch (error) {
            setError(
              error instanceof Error
                ? error.message
                : "Could not save your report.",
            );
          } finally {
            setBusy(false);
            setStage("");
          }
        }}
      >
        <AreaSelect
          id="report-zone"
          showLabel
          label={t("Location")}
          value={zone}
          onChange={setZone}
        />
        <fieldset>
          <legend className="field-label">{t("Estimated water depth")}</legend>
          <div className="grid grid-cols-3 gap-2">
            {[
              ["10", t("Ankle"), "≈ 10 cm"],
              ["25", t("Knee"), "≈ 25 cm"],
              ["50", t("Thigh+"), "≈ 50 cm"],
            ].map(([value, label, cm]) => (
              <label
                key={value}
                className={`flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-xl border px-2 py-2 text-center text-sm has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-[#93b6fb] ${depth === value ? "border-blue-500 bg-blue-50 font-bold text-blue-900" : "border-slate-200 text-slate-700"}`}
              >
                <input
                  type="radio"
                  name="depth"
                  value={value}
                  checked={depth === value}
                  onChange={() => setDepth(value)}
                  className="sr-only"
                />
                {label}
                <span className="text-xs font-normal">{cm}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="h-5 w-5 accent-blue-600"
            checked={blocked}
            onChange={(e) => setBlocked(e.target.checked)}
          />
          {t("Storm drain appears blocked")}
        </label>
        <div>
          <label htmlFor="report-note" className="field-label">
            {t("What did you see? (optional)")}
          </label>
          <textarea
            id="report-note"
            className="field min-h-24"
            value={note}
            aria-invalid={noteTooLong}
            aria-describedby="report-note-count"
            onChange={(e) => setNote(e.target.value)}
            placeholder={t("Describe the water and road, without personal details.")}
          />
          <p
            id="report-note-count"
            className={`mt-1 text-right text-xs ${noteTooLong ? "font-semibold text-rose-700" : "text-slate-600"}`}
          >
            {noteTooLong
              ? t("{n} characters over the {limit} limit", {
                  n: note.trim().length - NOTE_LIMIT,
                  limit: NOTE_LIMIT,
                })
              : `${note.length}/${NOTE_LIMIT}`}
          </p>
        </div>
        <div>
          <span className="field-label">
            {mode === "session"
              ? t("Photo (optional, kept in this browser tab)")
              : t("Photo (optional, preview only)")}
          </span>
          <span className="mb-2 block text-xs text-slate-600">
            {t(
              "Each report gets an automated check: rainfall at the location, the description and, if attached, a Gemini review of the photo. The photo is resized and sent once for the check; avoid faces and number plates.",
            )}
          </span>
          {image && preview ? (
            <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-2">
              <img
                src={preview}
                alt={t("Selected photo preview")}
                className="h-16 w-16 shrink-0 rounded-lg bg-slate-50 object-cover"
              />
              <p className="min-w-0 flex-1 truncate text-sm text-slate-700">
                {image.name}
                <span className="block text-xs text-slate-600">
                  {mode === "session"
                    ? t("A smaller copy is saved with the report in this tab only")
                    : t("Not uploaded or saved with the report")}
                </span>
              </p>
              <button
                type="button"
                aria-label={t("Remove photo")}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
                onClick={() => setImage(null)}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ) : (
            <label
              htmlFor="report-photo"
              className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 px-3 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-[#93b6fb]"
            >
              <ImageIcon size={16} aria-hidden="true" /> {t("Choose a photo")}
              <input
                id="report-photo"
                type="file"
                accept={IMAGE_TYPES.join(",")}
                className="sr-only"
                aria-invalid={!!imageError}
                aria-describedby={imageError ? "report-photo-error" : undefined}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  setImageError("");
                  e.target.value = "";
                  if (!file) return;
                  if (
                    !IMAGE_TYPES.includes(file.type) ||
                    file.size > 5 * 1024 * 1024
                  ) {
                    setImageError(
                      "Choose a JPG, PNG or WebP image under 5 MB.",
                    );
                    return;
                  }
                  setImage(file);
                }}
              />
            </label>
          )}
          {imageError && (
            <p
              id="report-photo-error"
              className="mt-1 text-xs font-semibold text-rose-700"
            >
              {tx(imageError)}
            </p>
          )}
        </div>
        <p className="rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-950">
          {t("Reports are unverified and are not sent to emergency services. Only observe from a safe place.")}
        </p>
        {error && (
          <p role="alert" className="text-sm font-semibold text-rose-700">
            {tx(error)}
          </p>
        )}
        <div className="flex gap-3">
          <button
            type="button"
            disabled={busy}
            className="btn-secondary flex-1"
            onClick={onClose}
          >
            {t("Cancel")}
          </button>
          <button disabled={busy || noteTooLong} className="btn-primary flex-1">
            <Plus size={16} aria-hidden="true" />
            {busy ? tx(stage || "Saving…") : t("Check and save")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
