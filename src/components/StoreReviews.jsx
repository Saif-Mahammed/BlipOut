import { useState } from "react";
import { toast } from "sonner";
import { Star } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useAuth } from "@/context/AuthContext";
import { api, asList, errorMessage } from "@/lib/api";
import useLoad from "@/lib/useLoad";
import { when, ListSkeleton } from "@/components/Dash";
import { Btn, ErrorState } from "@/components/Primitives";

const toReview = (r = {}) => ({ id: String(r.id ?? r._id ?? Math.random()), rating: Number(r.rating ?? r.stars ?? 0), comment: r.comment ?? r.text ?? "", author: r.author?.name ?? r.author_name ?? r.user?.name ?? "Neighbour", createdAt: r.created_at ?? null });

const Stars = ({ value, size = "h-3.5 w-3.5" }) => (
  <span className="inline-flex">{[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`${size} ${n <= value ? "fill-amber-400 text-amber-400" : "text-slate-300"}`} />)}</span>
);

export const RatingChip = ({ s, onClick }) => (
  <button type="button" data-testid={`store-rating-${s.id}`} onClick={onClick} className="inline-flex min-h-8 items-center gap-1 rounded-md px-1.5 hover:bg-[#FDF3DC] hover:text-[#573700]">
    <Star className="h-3.5 w-3.5 fill-[#C2620C] text-[#C2620C]" />
    <span className="font-medium text-[#22252A]">{s.rating != null ? s.rating.toFixed(1) : "New"}</span>
    <span className="underline-offset-2 hover:underline">{s.reviewCount ? `(${s.reviewCount})` : "· Rate"}</span>
  </button>
);

export default function StoreReviews({ store, open, onOpenChange }) {
  const { isAuthed } = useAuth();
  const list = useLoad(() => api.storeReviews(store.id).then((d) => asList(d, "reviews").map(toReview)), [store.id], open);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      const d = await api.addReview(store.id, { rating: stars, comment: comment.trim() });
      list.setData((x) => [toReview({ rating: stars, comment, author_name: "You", created_at: new Date().toISOString(), ...(d?.review || {}) }), ...(x || [])]);
      setStars(0); setComment(""); toast.success("Thanks! Your rating helps the neighbourhood");
    } catch (e) { toast.error(errorMessage(e)); }
    setBusy(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="reviews-modal" className="max-h-[85vh] overflow-y-auto rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="notranslate">{store.name}</DialogTitle>
          <DialogDescription className="flex items-center gap-2"><Stars value={Math.round(store.rating || 0)} />{store.rating != null ? `${store.rating.toFixed(1)} average` : "No ratings yet"}</DialogDescription>
        </DialogHeader>
        {isAuthed ? (
          <div className="rounded-xl border border-[#CFD6D4] bg-[#E8ECEB] p-3">
            <div className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => (
              <button type="button" key={n} data-testid={`review-star-${n}`} onClick={() => setStars(n)} aria-label={`${n} stars`} className="grid h-11 w-11 place-items-center rounded-xl transition-transform hover:scale-105 hover:bg-[#DDE3E1] active:scale-95">
                <Star className={`h-7 w-7 ${n <= stars ? "fill-[#C2620C] text-[#C2620C]" : "text-[#C6B9A6]"}`} />
              </button>))}</div>
            <textarea data-testid="review-comment" value={comment} onChange={(e) => setComment(e.target.value)} rows={2} maxLength={240} placeholder="What did you love? (optional)" className="mt-2 w-full resize-none rounded-lg border border-[#CFD6D4] bg-[#F7F8F7] p-2.5 text-sm outline-none focus:border-[#4E5659]" />
            <Btn data-testid="review-submit" disabled={!stars || busy} onClick={submit} className="mt-2 w-full">{busy ? "Posting…" : "Post rating"}</Btn>
          </div>
        ) : <p className="rounded-xl bg-[#E8ECEB] p-3 text-sm text-[#4E5659]">Sign in to rate this store.</p>}
        <div className="space-y-3">
          {list.loading ? <ListSkeleton rows={2} h="h-16" /> : list.error ? <ErrorState testid="reviews-error" message={list.error} onRetry={list.reload} />
            : !list.data?.length ? <p data-testid="reviews-empty" className="py-4 text-center text-sm text-[#6D7578]">Be the first to rate.</p>
            : list.data.map((r) => (
              <div key={r.id} data-testid={`review-${r.id}`} className="border-b border-slate-100 pb-3 last:border-0">
                <div className="flex items-center justify-between"><p className="text-sm font-semibold text-[#22252A]">{r.author}</p><Stars value={r.rating} /></div>
                {r.comment && <p className="mt-1 text-sm text-[#4E5659]">{r.comment}</p>}
                <p className="mt-1 text-[11px] text-slate-400">{when(r.createdAt)}</p>
              </div>
            ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
