import { useState, useEffect, useRef } from "react";
// eslint-disable-next-line no-unused-vars
import { motion, AnimatePresence } from "framer-motion";
import { X, Heart } from "lucide-react";

const DEMO_STORIES = {
  default: {
    storeId: "fresh-basket",
    storeName: "Fresh Basket Market",
    ownerName: "Ramesh bhai",
    ownerEmoji: "👨‍🌾",
    since: 2001,
    regulars: 147,
    tagline: "23 years of fresh produce, every morning.",
    highlights: [
      {
        id: "h1",
        emoji: "🌅",
        title: "4 AM Start",
        body: "Ramesh bhai reaches the mandi before sunrise — so your veggies are hand-picked fresh.",
      },
      {
        id: "h2",
        emoji: "🤝",
        title: "147 Regulars",
        body: "Families in this neighbourhood have trusted Fresh Basket for generations.",
      },
      {
        id: "h3",
        emoji: "💚",
        title: "No Middlemen",
        body: "Direct from local farms. Less transit, more freshness, better price for you.",
      },
    ],
  },
};

function StoryOverlay({ story, onClose }) {
  const [slide, setSlide] = useState(0);
  const [liked, setLiked] = useState(false);
  const total = story.highlights.length;
  const timerRef = useRef(null);

  const advance = () => {
    setSlide((s) => {
      if (s < total - 1) return s + 1;
      onClose();
      return s;
    });
  };

  useEffect(() => {
    timerRef.current = setTimeout(advance, 3800);
    return () => clearTimeout(timerRef.current);
  }, [slide]); // eslint-disable-line

  const h = story.highlights[slide];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.92, y: 24 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.92, y: 24 }}
        onClick={(e) => e.stopPropagation()}
        className="relative w-80 rounded-3xl overflow-hidden bg-gradient-to-br from-[#2b3939] to-[#1a2828] shadow-2xl"
      >
        {/* Progress bars */}
        <div className="flex gap-1 p-3 pb-0">
          {story.highlights.map((_, i) => (
            <div key={i} className="flex-1 h-0.5 rounded-full bg-white/20 overflow-hidden">
              <motion.div
                className="h-full bg-white rounded-full"
                initial={{ width: i < slide ? "100%" : "0%" }}
                animate={{ width: i === slide ? "100%" : i < slide ? "100%" : "0%" }}
                transition={i === slide ? { duration: 3.8, ease: "linear" } : { duration: 0 }}
              />
            </div>
          ))}
        </div>

        {/* Header */}
        <div className="flex items-center gap-2.5 px-4 pt-3 pb-4">
          <div className="w-9 h-9 rounded-full bg-[#a5633f]/30 flex items-center justify-center text-lg">
            {story.ownerEmoji}
          </div>
          <div>
            <p className="text-xs font-bold text-white">{story.storeName}</p>
            <p className="text-xs text-white/50">Since {story.since} · {story.regulars} regulars</p>
          </div>
          <button
            onClick={onClose}
            className="ml-auto w-7 h-7 rounded-full bg-white/10 flex items-center justify-center"
          >
            <X size={13} className="text-white" />
          </button>
        </div>

        {/* Story content */}
        <AnimatePresence mode="wait">
          <motion.div
            key={h.id}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.25 }}
            className="px-4 pb-6 min-h-[160px] flex flex-col justify-center"
          >
            <div className="text-5xl mb-4 text-center">{h.emoji}</div>
            <h3 className="text-base font-bold text-white mb-2 text-center">{h.title}</h3>
            <p className="text-sm text-white/70 text-center leading-relaxed">{h.body}</p>
          </motion.div>
        </AnimatePresence>

        {/* Footer */}
        <div className="px-4 pb-5 flex items-center justify-between">
          <p className="text-xs text-white/40 italic">"{story.tagline}"</p>
          <motion.button
            whileTap={{ scale: 0.8 }}
            onClick={() => setLiked((l) => !l)}
            className="ml-2 flex-shrink-0"
          >
            <Heart
              size={18}
              className={liked ? "text-red-400 fill-red-400" : "text-white/40"}
            />
          </motion.button>
        </div>

        {/* Tap zones */}
        <div className="absolute inset-0 flex pointer-events-none">
          <div
            className="w-1/2 h-full pointer-events-auto"
            onClick={(e) => {
              e.stopPropagation();
              clearTimeout(timerRef.current);
              setSlide((s) => Math.max(0, s - 1));
            }}
          />
          <div
            className="w-1/2 h-full pointer-events-auto"
            onClick={(e) => {
              e.stopPropagation();
              clearTimeout(timerRef.current);
              advance();
            }}
          />
        </div>
      </motion.div>
    </motion.div>
  );
}

export default function DukaanDiary({ stores = [] }) {
  const [open, setOpen] = useState(null);

  // Build story list: use real stores if available, else use default demo
  const storyList =
    stores.length > 0
      ? stores.map((s) => ({
          storeId: s.id,
          storeName: s.name,
          ownerName: s.owner_name || "Owner",
          ownerEmoji: "🏪",
          since: s.established_year || 2018,
          regulars: s.regulars_count || 40,
          tagline: s.tagline || "Your trusted neighbourhood store.",
          highlights: DEMO_STORIES.default.highlights,
        }))
      : [DEMO_STORIES.default];

  return (
    <>
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-3">
          <motion.span
            animate={{ rotate: [0, 5, -5, 0] }}
            transition={{ repeat: Infinity, duration: 3 }}
            className="text-xl"
          >
            📖
          </motion.span>
          <h2 className="text-base font-bold tracking-tight text-[#2b3939]">Dukaan Diary</h2>
          <span className="text-xs text-gray-400 font-normal">Stories from your street</span>
        </div>

        <div className="flex gap-3 overflow-x-auto pb-2" style={{ scrollbarWidth: "none" }}>
          {storyList.map((story, i) => (
            <motion.button
              key={story.storeId}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.07 }}
              whileTap={{ scale: 0.93 }}
              onClick={() => setOpen(story)}
              className="flex-shrink-0 flex flex-col items-center gap-1.5 cursor-pointer select-none"
            >
              {/* Ring */}
              <div className="p-0.5 rounded-full bg-gradient-to-br from-[#a5633f] via-amber-400 to-[#2b3939]">
                <div className="p-0.5 rounded-full bg-white">
                  <div className="w-14 h-14 rounded-full bg-gradient-to-br from-[#fffaf4] to-[#fdf0e0] flex items-center justify-center text-2xl">
                    {story.ownerEmoji}
                  </div>
                </div>
              </div>
              <p className="text-xs font-medium text-[#2b3939] max-w-[64px] text-center truncate">
                {story.storeName.split(" ")[0]}
              </p>
            </motion.button>
          ))}
        </div>
      </div>

      <AnimatePresence>
        {open && <StoryOverlay story={open} onClose={() => setOpen(null)} />}
      </AnimatePresence>
    </>
  );
}
