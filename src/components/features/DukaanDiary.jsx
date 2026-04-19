import { useEffect, useMemo, useState } from "react";
// eslint-disable-next-line no-unused-vars
import { motion } from "framer-motion";
import {
  ActivitySquare,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Clock3,
  ShieldCheck,
  Store,
  X,
} from "lucide-react";

const STORE_STATUS_STORAGE_KEY = "blipout_store_status_updates";

const DEMO_STORIES = {
  default: {
    storeId: "fresh-basket",
    storeName: "Fresh Basket Market",
    ownerName: "Ramesh bhai",
    ownerEmoji: "FB",
    since: 2001,
    regulars: 147,
    tagline: "23 years of fresh produce, every morning.",
    highlights: [
      {
        id: "h1",
        emoji: "AM",
        title: "4 AM Start",
        body: "Ramesh bhai reaches the mandi before sunrise — so your veggies are hand-picked fresh.",
      },
      {
        id: "h2",
        emoji: "RG",
        title: "147 Regulars",
        body: "Families in this neighbourhood have trusted Fresh Basket for generations.",
      },
      {
        id: "h3",
        emoji: "LF",
        title: "No Middlemen",
        body: "Direct from local farms. Less transit, more freshness, better price for you.",
      },
    ],
  },
};

export default function DukaanDiary({ stores = [] }) {
  const [statusUpdateMap, setStatusUpdateMap] = useState({});
  const [selectedStoryIndex, setSelectedStoryIndex] = useState(null);

  useEffect(() => {
    const syncStatusUpdates = () => {
      if (typeof window === "undefined") {
        return;
      }

      try {
        const raw = window.localStorage.getItem(STORE_STATUS_STORAGE_KEY);
        setStatusUpdateMap(raw ? JSON.parse(raw) : {});
      } catch {
        setStatusUpdateMap({});
      }
    };

    syncStatusUpdates();
    window.addEventListener("blipout-demo-sync", syncStatusUpdates);

    return () => window.removeEventListener("blipout-demo-sync", syncStatusUpdates);
  }, []);

  const storyList = useMemo(() => {
    const resolvedStories =
      stores.length > 0
        ? stores.map((s, index) => {
            const savedStatus = statusUpdateMap[String(s.id)] || statusUpdateMap[String(s.backendStoreId || "")];
            const fallbackHighlight =
              DEMO_STORIES.default.highlights[index % DEMO_STORIES.default.highlights.length];

            return {
              storeId: s.id,
              backendStoreId: s.backendStoreId || null,
              storeName: s.name,
              ownerName: s.owner_name || "Owner",
              ownerEmoji: String(s.name || "BL")
                .split(" ")
                .slice(0, 2)
                .map((part) => part.charAt(0).toUpperCase())
                .join("")
                .slice(0, 2) || "BL",
              since: s.established_year || 2018,
              regulars: s.regulars_count || 40,
              tagline: s.tagline || "Your trusted neighbourhood store.",
              status: savedStatus?.status || (
                index === 0
                  ? "Busy now"
                  : index === 1
                    ? "Restocked"
                    : index === 2
                      ? "Fast delivery"
                      : "Steady orders"
              ),
              highlights: [
                {
                  id: `${s.id}-live`,
                  emoji: "UP",
                  title: savedStatus?.title || fallbackHighlight.title,
                  body: savedStatus?.body || fallbackHighlight.body,
                },
                ...DEMO_STORIES.default.highlights,
              ],
            };
          })
        : [{ ...DEMO_STORIES.default, status: "Busy now" }];

    return resolvedStories;
  }, [statusUpdateMap, stores]);

  const selectedStory =
    selectedStoryIndex === null ? null : storyList[selectedStoryIndex] || null;

  return (
    <div>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <motion.div
            animate={{ scale: [1, 1.08, 1] }}
            transition={{ repeat: Infinity, duration: 2.4 }}
            className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#eef3ff] text-[#6c5ce7]"
          >
            <ActivitySquare size={18} />
          </motion.div>
          <h2 className="text-base font-bold tracking-tight text-[#1e1633]">Street Status</h2>
          <span className="text-xs font-normal text-[#6f7291]">What locals should see first</span>
        </div>
        <div className="inline-flex w-fit items-center gap-2 rounded-full bg-[#f4f1ff] px-3 py-1 text-[11px] font-medium text-[#6f7291]">
          <span className="h-2 w-2 rounded-full bg-[#2ecc71]" />
          Live neighbourhood signals
        </div>
      </div>

      <div className="flex gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        {storyList.slice(0, 6).map((story, i) => {
          const primaryHighlight = story.highlights?.[i % story.highlights.length];
          return (
            <motion.div
              key={story.storeId}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="min-w-[228px] flex-1 cursor-pointer rounded-[22px] border border-[#d8d3ff] bg-[linear-gradient(180deg,#ffffff_0%,#f7f5ff_100%)] p-3.5 shadow-sm transition-transform hover:-translate-y-0.5"
              onClick={() => setSelectedStoryIndex(i)}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#f1eeff] text-[11px] font-semibold tracking-[0.12em] text-[#6c5ce7]">
                    {story.ownerEmoji}
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-[#1e1633]">{story.storeName}</h3>
                    <p className="text-xs text-[#8a8fab]">Since {story.since}</p>
                  </div>
                </div>
                <span className="rounded-full bg-[#ece8ff] px-2.5 py-1 text-[11px] font-semibold text-[#5b4bd6]">
                  {story.status}
                </span>
              </div>

              <div className="mt-3 rounded-2xl border border-[#ece8ff] bg-white/85 p-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#8a8fab]">
                  <ShieldCheck size={12} className="text-[#2ecc71]" />
                  Status update
                </div>
                <p className="mt-1.5 text-sm font-semibold leading-tight text-[#1e1633]">
                  {primaryHighlight?.title || story.tagline}
                </p>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#6f7291]">
                  {primaryHighlight?.body || story.tagline}
                </p>
              </div>

              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="text-[#6f7291]">{story.regulars} regulars nearby</span>
                <span className="inline-flex items-center gap-1 font-semibold text-[#6c5ce7]">
                  View status
                  <ArrowUpRight size={12} />
                </span>
              </div>
            </motion.div>
          );
        })}
      </div>

      {selectedStory ? (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center bg-[#1e1633]/70 p-4"
          onClick={() => setSelectedStoryIndex(null)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 10 }}
            transition={{ duration: 0.2 }}
            className="relative flex max-h-[88vh] w-full max-w-[440px] flex-col overflow-hidden rounded-[32px] bg-white shadow-[0_28px_80px_rgba(16,14,27,0.28)]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="absolute left-0 right-0 top-0 z-10 flex gap-1 px-5 pt-4">
              {selectedStory.highlights.slice(0, 4).map((highlight, index) => (
                <span
                  key={highlight.id}
                  className={`h-1.5 flex-1 rounded-full ${
                    index === 0 ? "bg-white" : "bg-white/40"
                  }`}
                />
              ))}
            </div>

            <div className="relative bg-[linear-gradient(180deg,#6c5ce7_0%,#4936c4_100%)] px-5 pb-6 pt-8 text-white">
              <button
                type="button"
                onClick={() => setSelectedStoryIndex(null)}
                className="absolute right-4 top-4 rounded-full bg-white/14 p-2 transition-colors hover:bg-white/22"
                aria-label="Close status"
              >
                <X size={18} />
              </button>
              <div className="mt-3 flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/14 text-sm font-semibold tracking-[0.12em] text-white">
                  {selectedStory.ownerEmoji}
                </div>
                <div>
                  <p className="text-base font-semibold">{selectedStory.storeName}</p>
                  <div className="mt-1 flex items-center gap-3 text-xs text-white/80">
                    <span className="inline-flex items-center gap-1">
                      <Store size={12} />
                      Since {selectedStory.since}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock3 size={12} />
                      Updated now
                    </span>
                  </div>
                </div>
              </div>
              <div className="mt-5 inline-flex items-center rounded-full bg-white/14 px-3 py-1 text-xs font-semibold">
                {selectedStory.status}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-5">
              {selectedStory.highlights.slice(0, 4).map((highlight, index) => (
                <div
                  key={highlight.id}
                  className={`rounded-[24px] px-4 py-4 ${
                    index === 0
                      ? "bg-[#f5f3ff] border border-[#6c5ce7]/10"
                      : "mt-3 bg-[#fafafe] border border-[#1e1633]/6"
                  }`}
                >
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8a8fab]">
                    Status update
                  </p>
                  <h3 className="mt-2 text-lg font-semibold text-[#1e1633]">
                    {highlight.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-[#6f7291]">
                    {highlight.body}
                  </p>
                </div>
              ))}
            </div>

            <div className="border-t border-[#6c5ce7]/10 bg-white px-5 py-4">
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedStoryIndex((prev) =>
                      prev === null ? 0 : (prev - 1 + storyList.length) % storyList.length
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-full border border-[#6c5ce7]/10 px-4 py-2 text-sm font-semibold text-[#1e1633] transition-colors hover:bg-[#f5f3ff]"
                >
                  <ArrowLeft size={16} />
                  Prev
                </button>
                <span className="text-xs text-[#8a8fab]">
                  {selectedStory.regulars} regulars nearby
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedStoryIndex((prev) =>
                      prev === null ? 0 : (prev + 1) % storyList.length
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-full bg-[#6c5ce7] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#5b4bd6]"
                >
                  Next
                  <ArrowRight size={16} />
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      ) : null}
    </div>
  );
}
