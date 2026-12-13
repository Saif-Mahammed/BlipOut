import { useRef, useState } from "react";
import { toast } from "sonner";
import { ImagePlus, Loader2 } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { Panel } from "@/components/Dash";

export default function CoverUpload({ storeId, store, onSaved }) {
  const input = useRef(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!f.type.startsWith("image/")) return toast.error("Please choose a photo");
    if (f.size > 5 * 1024 * 1024) return toast.error("Photo must be under 5 MB");
    const local = URL.createObjectURL(f);
    setPreview(local); setBusy(true);
    try {
      const d = await api.uploadStoreCover(storeId, f);
      const url = d?.cover_url ?? d?.image_url ?? d?.url ?? d?.store?.cover_url ?? local;
      onSaved(url);
      toast.success("Storefront photo is live");
    } catch (err) { setPreview(null); toast.error(errorMessage(err)); }
    setBusy(false);
  };
  const src = preview || store.image;
  return (
    <Panel title="Storefront photo" meta="Shown on your card and map pin" testid="cover-panel">
      <div className="p-4 sm:p-5">
      <button data-testid="cover-upload-btn" onClick={() => input.current.click()} disabled={busy}
        className="group relative block aspect-[16/7] w-full overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50 text-left transition-colors hover:border-slate-900">
        {src && <img data-testid="cover-preview" src={src} alt="Storefront" className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]" />}
        <span className={`absolute inset-0 grid place-items-center ${src ? "bg-slate-900/0 opacity-0 group-hover:bg-slate-900/40 group-hover:opacity-100" : ""} transition-[opacity,background-color]`}>
          <span className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-900 shadow-card">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}{busy ? "Uploading…" : src ? "Change photo" : "Upload a real photo of your store"}
          </span>
        </span>
      </button>
      <input ref={input} data-testid="cover-file-input" type="file" accept="image/*" capture="environment" className="hidden" onChange={pick} />
      <p className="mt-2 text-xs text-slate-500">Tip: shoot in daylight, landscape, with your board visible. JPG or PNG up to 5 MB.</p>
      </div>
    </Panel>
  );
}
