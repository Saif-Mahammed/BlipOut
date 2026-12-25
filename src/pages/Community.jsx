import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Heart, MapPin, Send, Lightbulb, HelpCircle, Tag, Users } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useShop } from "@/context/ShopContext";
import { api, asList, errorMessage } from "@/lib/api";
import { toPost } from "@/lib/normalize";
import { useRegion } from "@/lib/region";
import useLoad from "@/lib/useLoad";
import { when, ListSkeleton } from "@/components/Dash";
import { Btn, EmptyState, ErrorState, Monogram } from "@/components/Primitives";

const KINDS = [["tip", "Tip", Lightbulb], ["ask", "Ask", HelpCircle], ["deal", "Deal", Tag]];

const Composer = ({ onPost, area }) => {
  const [text, setText] = useState("");
  const [kind, setKind] = useState("tip");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!text.trim()) return;
    setBusy(true);
    if (await onPost({ text: text.trim(), kind, area })) setText("");
    setBusy(false);
  };
  return (
    <div data-testid="community-composer" className="rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] p-4 shadow-card">
      <textarea data-testid="community-input" value={text} onChange={(e) => setText(e.target.value)} maxLength={280} rows={3}
        placeholder="Which street cart has the best snacks today? Which shop has fresh curd?" className="w-full resize-none bg-transparent text-sm text-[#22252A] outline-none placeholder:text-slate-400" />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
        <div className="flex flex-wrap gap-1.5">
          {KINDS.map(([k, l, Icon]) => (
            <button type="button" key={k} data-testid={`community-kind-${k}`} onClick={() => setKind(k)} className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors ${kind === k ? "bg-[#E59500] text-[#22252A]" : "border border-[#CFD6D4] bg-[#E8ECEB] text-[#4E5659] hover:bg-[#FDF3DC] hover:text-[#E59500]"}`}><Icon className="h-3.5 w-3.5" />{l}</button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-3"><span className="text-xs tabular-nums text-slate-400">{280 - text.length}</span>
          <Btn data-testid="community-post-btn" onClick={submit} disabled={busy || !text.trim()} className="h-11"><Send className="h-4 w-4" />{busy ? "Posting…" : "Post"}</Btn></div>
      </div>
    </div>
  );
};

const PostCard = ({ p, onLike }) => {
  const [, kl, KIcon] = KINDS.find((x) => x[0] === p.kind) || KINDS[0];
  return (
    <article data-testid={`post-${p.id}`} className="animate-in fade-in slide-in-from-bottom-1 rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] p-4 shadow-card duration-300">
      <div className="flex items-center gap-3">
        <Monogram name={p.author} className="h-9 w-9 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-[#22252A]">{p.author}</p>
          <p className="truncate text-xs text-[#6D7578]">{[p.area, when(p.createdAt)].filter(Boolean).join(" · ")}</p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-md bg-[#FDF3DC] px-2 py-0.5 text-[11px] font-semibold text-[#E59500]"><KIcon className="h-3 w-3" />{kl}</span>
      </div>
      <p className="mt-3 whitespace-pre-line text-[15px] leading-6 text-[#22252A]">{p.text}</p>
      {p.storeName && <p className="mt-2 text-xs font-medium text-[#6D7578]">@ {p.storeName}</p>}
      <button type="button" data-testid={`post-like-${p.id}`} onClick={() => onLike(p)} className={`mt-3 -ml-2 inline-flex min-h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold transition-colors ${p.liked ? "bg-rose-50 text-rose-600" : "text-[#4E5659] hover:bg-[#FDF3DC] hover:text-[#E59500]"}`}>
        <Heart className={`h-4 w-4 transition-transform active:scale-125 ${p.liked ? "fill-rose-600" : ""}`} />{p.likes}
      </button>
    </article>
  );
};

export default function Community() {
  const { isAuthed } = useAuth();
  const { location, setLocationOpen } = useShop();
  const region = useRegion();
  const hasLoc = location?.lat != null;
  const feed = useLoad(
    () => api.community(hasLoc ? { lat: location.lat, lng: location.lng } : {}).then((d) => asList(d, "posts").map(toPost)),
    [location?.lat, location?.lng, hasLoc],
    true,
    15000,
  );
  const area = location?.label?.split(",")[0] || region.city || null;

  const post = async (body) => {
    try {
      const d = await api.createPost({ ...body, ...(hasLoc ? { lat: location.lat, lng: location.lng } : {}) });
      feed.setData((x) => [toPost({ ...body, created_at: new Date().toISOString(), author_name: "You", ...(d?.post || d) }), ...(x || [])]);
      toast.success("Posted to your neighbourhood");
      return true;
    } catch (e) { toast.error(errorMessage(e)); return false; }
  };
  const like = (p) => {
    if (!isAuthed) return toast("Sign in to like posts");
    feed.setData((x) => x.map((y) => (y.id === p.id ? { ...y, liked: !y.liked, likes: y.likes + (y.liked ? -1 : 1) } : y)));
    api.likePost(p.id).catch((e) => { feed.reload(); toast.error(errorMessage(e)); });
  };

  return (
    <div data-testid="page-community" className="mx-auto max-w-2xl px-4 pb-32 pt-8 sm:px-6 lg:pb-16">
      <p className="notranslate text-xs font-semibold uppercase tracking-[0.2em] text-indigo-600">{region.community}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#22252A] sm:text-4xl">Your neighbourhood, talking.</h1>
      <p className="mt-2 text-sm text-[#6D7578]">Tips, asks and deals from people within a few kilometres{area ? ` of ${area}` : ""}. Updates live.</p>
      <div className="mt-8 space-y-4">
        {!hasLoc && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] p-4 shadow-card">
            <p className="text-sm text-[#4E5659]">Set your area to filter posts from neighbours within 10 km.</p>
            <Btn data-testid="community-set-location" onClick={() => setLocationOpen(true)} className="h-11"><MapPin className="h-4 w-4" />Set location</Btn>
          </div>
        )}
        {isAuthed ? <Composer onPost={post} area={area} /> : (
          <div data-testid="community-signin" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#CFD6D4] bg-[#F7F8F7] p-4 shadow-card">
            <p className="text-sm text-[#4E5659]">Sign in to post and like.</p>
            <Link to="/login" data-testid="community-signin-btn" className="inline-flex h-11 items-center rounded-xl bg-[#22252A] px-4 text-sm font-semibold text-[#E8ECEB] hover:bg-[#2E333A]">Sign in</Link>
          </div>
        )}
        {feed.loading ? <ListSkeleton rows={3} /> : feed.error ? <ErrorState testid="community-error" message={feed.error} onRetry={feed.reload} />
          : !feed.data?.length ? <EmptyState testid="community-empty" title={`${region.greet}! Be the first to post`} text="Share a tip about your favourite street cart or ask what's fresh today." />
          : feed.data.map((p) => <PostCard key={p.id} p={p} onLike={like} />)}
        <p className="flex items-center justify-center gap-1.5 pt-2 text-xs text-slate-400"><Users className="h-3.5 w-3.5" />Be kind. Neighbours read this.</p>
      </div>
    </div>
  );
}
