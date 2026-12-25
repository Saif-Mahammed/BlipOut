import { useRef, useState } from "react";
import { toast } from "sonner";
import { Camera, ImagePlus, Loader2, Sparkles } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, errorMessage } from "@/lib/api";
import { mediaUrl } from "@/lib/normalize";
import { Panel } from "@/components/Dash";

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_HINT = "JPG, PNG, or WebP up to 2 MB";

const AI_STYLES = [
  ["modern", "Modern Retail", "clean, bright, modern retail branding, vivid balanced colors"],
  ["fresh", "Fresh Market", "fresh produce, leafy greens, sunny natural market daylight"],
  ["bakery", "Warm Bakery", "warm golden bakery shelves, freshly baked breads and pastries"],
  ["minimal", "Minimal Emblem", "bold minimalist geometric emblem on a clean solid background"],
  ["vibrant", "Festive Indian Shop", "colorful modern Indian neighborhood shop, inviting and bright"],
];

const validateImage = (file) => {
  if (!file) return "Choose an image file.";
  if (!file.type.startsWith("image/")) return "Please choose a valid photo (JPG, PNG, or WebP).";
  if (file.size > MAX_BYTES) return "Photo must be under 2 MB.";
  return null;
};

export default function CoverUpload({ storeId, store, onSaved, onSavedLogo }) {
  const coverInput = useRef(null);
  const logoInput = useRef(null);
  const [coverPreview, setCoverPreview] = useState(null);
  const [logoPreview, setLogoPreview] = useState(null);
  const [coverBusy, setCoverBusy] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);

  const [aiOpen, setAiOpen] = useState(false);
  const [aiType, setAiType] = useState("logo");
  const [aiStyle, setAiStyle] = useState("modern");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiBusy, setAiBusy] = useState(false);

  const openAi = (type) => {
    setAiType(type);
    setAiPrompt("");
    setAiOpen(true);
  };

  const handleGenerateAi = async () => {
    if (aiBusy) return;
    setAiBusy(true);
    try {
      const styleObj = AI_STYLES.find((s) => s[0] === aiStyle) || AI_STYLES[0];
      const res = await api.generateStoreAsset(storeId, {
        type: aiType,
        style: styleObj[2],
        prompt: aiPrompt.trim(),
      });
      const rawUrl = res?.asset_url ?? (aiType === "banner" ? res?.banner_url : res?.logo_url) ?? null;
      const resolved = mediaUrl(rawUrl);
      if (aiType === "banner") {
        setCoverPreview(resolved);
        onSaved?.(resolved);
        toast.success("AI storefront banner is live!");
      } else {
        setLogoPreview(resolved);
        onSavedLogo?.(resolved);
        toast.success("AI store profile photo is live!");
      }
      setAiOpen(false);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setAiBusy(false);
    }
  };

  const pickLogo = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const problem = validateImage(f);
    if (problem) return toast.error(problem);
    const local = URL.createObjectURL(f);
    setLogoPreview(local);
    setLogoBusy(true);
    try {
      const d = await api.uploadStoreLogo(storeId, f);
      const raw = d?.logo_url ?? d?.store?.logo_url ?? d?.image_url ?? d?.url ?? null;
      const url = mediaUrl(raw) || local;
      onSavedLogo?.(url);
      toast.success("Store profile photo updated");
    } catch (err) {
      setLogoPreview(null);
      toast.error(errorMessage(err));
    } finally {
      setLogoBusy(false);
    }
  };

  const pickCover = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const problem = validateImage(f);
    if (problem) return toast.error(problem);
    const local = URL.createObjectURL(f);
    setCoverPreview(local);
    setCoverBusy(true);
    try {
      const d = await api.uploadStoreCover(storeId, f);
      const raw = d?.banner_url ?? d?.store?.banner_url ?? d?.cover_url ?? d?.image_url ?? d?.url ?? null;
      const url = mediaUrl(raw) || local;
      onSaved?.(url);
      toast.success("Storefront banner is live");
    } catch (err) {
      setCoverPreview(null);
      toast.error(errorMessage(err));
    } finally {
      setCoverBusy(false);
    }
  };

  const logoSrc = logoPreview || store?.logo || null;
  const coverSrc = coverPreview || store?.image || null;
  const initials = (store?.name || "S").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "S";

  return (
    <Panel title="Store photos" meta="Upload or generate with AI" testid="cover-panel">
      <div className="space-y-6 p-5 sm:p-6">
        {/* Profile Photo / Logo */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-[#CFD6D4] bg-[#E8ECEB] shadow-sm">
            {logoSrc ? (
              <img data-testid="logo-preview" src={logoSrc} alt="Store profile" className="h-full w-full object-cover" />
            ) : (
              <div className="grid h-full w-full place-items-center bg-gradient-to-br from-[#E59500] to-sky-500 font-display text-xl font-bold text-[#F7F8F7]">
                {initials}
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[#22252A]">Store profile photo / logo</p>
            <p className="mt-0.5 text-xs text-[#6D7578]">Shown beside your store name everywhere. {ALLOWED_HINT}.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="logo-upload-btn"
                onClick={() => logoInput.current?.click()}
                disabled={logoBusy}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#CFD6D4] bg-[#F7F8F7] px-3.5 text-xs font-semibold text-[#22252A] shadow-sm hover:border-[#E59500] hover:bg-[#FDF3DC] hover:text-[#E59500] disabled:opacity-60"
              >
                {logoBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                {logoBusy ? "Uploading…" : logoSrc ? "Change photo" : "Upload photo"}
              </button>
              <button
                type="button"
                data-testid="logo-ai-btn"
                onClick={() => openAi("logo")}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#E59500] px-3.5 text-xs font-semibold text-[#22252A] shadow-sm hover:bg-[#C98200]"
              >
                <Sparkles className="h-4 w-4" /> Generate with AI
              </button>
            </div>
            <input ref={logoInput} data-testid="logo-file-input" type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={pickLogo} />
          </div>
        </div>

        {/* Storefront Banner */}
        <div className="border-t border-[#CFD6D4] pt-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-[#22252A]">Storefront banner</p>
              <p className="text-xs text-[#6D7578]">Wide cover photo shown on your store card and store page.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="cover-upload-btn"
                onClick={() => coverInput.current?.click()}
                disabled={coverBusy}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#CFD6D4] bg-[#F7F8F7] px-3.5 text-xs font-semibold text-[#22252A] shadow-sm hover:border-[#E59500] hover:bg-[#FDF3DC] hover:text-[#E59500] disabled:opacity-60"
              >
                {coverBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                {coverBusy ? "Uploading…" : coverSrc ? "Change banner" : "Upload banner"}
              </button>
              <button
                type="button"
                data-testid="cover-ai-btn"
                onClick={() => openAi("banner")}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#E59500] px-3.5 text-xs font-semibold text-[#22252A] shadow-sm hover:bg-[#E59500]"
              >
                <Sparkles className="h-4 w-4" /> Generate with AI
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => coverInput.current?.click()}
            disabled={coverBusy}
            aria-label={coverSrc ? "Change storefront banner" : "Upload storefront banner"}
            className="group relative block aspect-[16/7] w-full overflow-hidden rounded-xl border border-dashed border-[#BCC5C2] bg-[#E8ECEB] text-left transition-colors hover:border-[#E59500]"
          >
            {coverSrc ? (
              <img data-testid="cover-preview" src={coverSrc} alt="Storefront banner" className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]" />
            ) : (
              <span className="absolute inset-0 grid place-items-center p-4 text-center">
                <span className="inline-flex items-center gap-2 rounded-lg bg-[#F7F8F7] px-4 py-2.5 text-sm font-medium text-[#22252A] shadow-card ring-1 ring-slate-200">
                  <ImagePlus className="h-4 w-4 text-[#E59500]" />
                  Upload a storefront photo or generate one with AI
                </span>
              </span>
            )}
          </button>
          <input ref={coverInput} data-testid="cover-file-input" type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={pickCover} />
          <p className="mt-2 text-xs text-[#6D7578]">Landscape daylight photo recommended. {ALLOWED_HINT}.</p>
        </div>
      </div>

      {/* AI Generator Dialog */}
      <Dialog open={aiOpen} onOpenChange={(v) => !aiBusy && setAiOpen(v)}>
        <DialogContent className="rounded-xl border-[#CFD6D4] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-display text-lg">
              <Sparkles className="h-5 w-5 text-[#E59500]" />
              Generate {aiType === "banner" ? "Storefront Banner" : "Store Profile Photo"}
            </DialogTitle>
            <DialogDescription>
              Pick a look for <strong>{store?.name || "your store"}</strong> and our AI will create and save it straight to your storefront.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-1">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#6D7578]">Choose a style</p>
              <div className="grid grid-cols-2 gap-2">
                {AI_STYLES.map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setAiStyle(key)}
                    className={`min-h-[40px] rounded-lg border px-3 text-left text-xs font-semibold transition-colors ${
                      aiStyle === key
                        ? "border-[#E59500] bg-[#FDF3DC] text-[#7A4E00]"
                        : "border-[#CFD6D4] bg-[#F7F8F7] text-[#353B3E] hover:bg-[#E8ECEB]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label htmlFor="ai-store-prompt" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6D7578]">
                Extra details (optional)
              </label>
              <textarea
                id="ai-store-prompt"
                rows={2}
                maxLength={260}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder={aiType === "banner" ? "e.g. Fresh mangoes, spices, bright yellow board" : "e.g. Blue coffee cup icon, clean minimal mark"}
                className="w-full rounded-lg border border-[#BCC5C2] bg-[#F7F8F7] p-2.5 text-sm text-[#22252A] outline-none focus:border-[#E59500] focus:ring-2 focus:ring-[#F0CE86]"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={aiBusy}
                onClick={() => setAiOpen(false)}
                className="h-10 rounded-lg border border-[#CFD6D4] bg-[#F7F8F7] px-4 text-sm font-semibold text-[#353B3E] hover:bg-[#E8ECEB] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="ai-generate-confirm"
                disabled={aiBusy}
                onClick={handleGenerateAi}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#E59500] px-5 text-sm font-semibold text-[#22252A] hover:bg-[#C98200] disabled:opacity-60"
              >
                {aiBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {aiBusy ? "Generating…" : "Generate & Save"}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}
