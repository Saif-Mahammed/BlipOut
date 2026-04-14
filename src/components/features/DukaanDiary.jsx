import { useMemo } from "react";
// eslint-disable-next-line no-unused-vars
import { motion } from "framer-motion";
import { ActivitySquare, ArrowUpRight, ShieldCheck } from "lucide-react";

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
  const storyList = useMemo(
    () =>
      (stores.length > 0
        ? stores.map((s, index) => ({
            storeId: s.id,
            storeName: s.name,
            ownerName: s.owner_name || "Owner",
            ownerEmoji: "BL",
            since: s.established_year || 2018,
            regulars: s.regulars_count || 40,
            tagline: s.tagline || "Your trusted neighbourhood store.",
            highlights: DEMO_STORIES.default.highlights,
            status:
              index === 0
                ? "Busy now"
                : index === 1
                  ? "Restocked"
                  : index === 2
                    ? "Fast delivery"
                    : "Steady orders",
          }))
        : [{ ...DEMO_STORIES.default, status: "Busy now" }]),
    [stores]
  );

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
              className="min-w-[228px] flex-1 rounded-[22px] border border-[#d8d3ff] bg-[linear-gradient(180deg,#ffffff_0%,#f7f5ff_100%)] p-3.5 shadow-sm"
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
                  View store
                  <ArrowUpRight size={12} />
                </span>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
