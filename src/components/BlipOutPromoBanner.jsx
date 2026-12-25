import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ShieldCheck, PhoneCall, MapPin, Store, Play, Pause, Volume2, VolumeX } from "lucide-react";

const PERKS = [
  { icon: Store, text: "Real nearby shops & live street carts" },
  { icon: ShieldCheck, text: "Protected payments & auto-refunds" },
  { icon: MapPin, text: "Live order tracking & OTP handover" },
  { icon: PhoneCall, text: "Direct in-app calls on active orders" },
];

export default function BlipOutPromoBanner({ embedded = false }) {
  const videoRef = useRef(null);
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(true);
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || videoFailed) return;
    el.muted = true;
    const p = el.play();
    if (p && typeof p.catch === "function") {
      p.catch(() => setPlaying(false));
    }
  }, [videoFailed]);

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    } else {
      el.pause();
      setPlaying(false);
    }
  };

  const toggleMute = () => {
    const el = videoRef.current;
    if (!el) return;
    const next = !muted;
    el.muted = next;
    setMuted(next);
    if (el.paused) {
      el.play().then(() => setPlaying(true)).catch(() => null);
    }
  };

  return (
    <section
      aria-label="About BlipOut"
      data-testid="blipout-promo-banner"
      className={embedded ? "mb-5" : "mx-auto mt-8 max-w-7xl px-3 sm:px-6 lg:px-8"}
    >
      <div className="overflow-hidden rounded-xl border border-[#CFD6D4] bg-[#F7F8F7] shadow-card">
        <div className="grid items-stretch lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div className="flex flex-col justify-center p-5 sm:p-7">
            <div className="flex items-center gap-2">
              <span className="rounded bg-[#22252A] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#E59500]">
                by BlipOut
              </span>
              <span className="text-[11px] font-medium text-[#6D7578]">Your neighborhood in one app</span>
            </div>
            <h2 className="mt-2.5 font-display text-xl font-semibold leading-snug text-[#22252A] sm:text-2xl">
              Shop local without stepping out — or pick up in minutes.
            </h2>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-[#4E5659]">
              BlipOut connects you straight to trusted shops, fresh produce stalls, and live street carts within 10 km—no inflated menus, no guesswork on stock.
            </p>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {PERKS.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-2 text-xs font-medium text-[#353B3E]">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded bg-[#FDF3DC] text-[#7A4E00]">
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span>{text}</span>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <Link
                to="/categories"
                className="inline-flex h-10 items-center rounded-lg bg-[#E59500] px-4 text-xs font-bold text-[#22252A] transition-colors hover:bg-[#C98200] sm:text-sm"
              >
                Explore all categories
              </Link>
              <Link
                to="/login?mode=signup&as=shop"
                className="inline-flex h-10 items-center rounded-lg border border-[#BCC5C2] bg-[#E8ECEB] px-4 text-xs font-semibold text-[#22252A] transition-colors hover:bg-[#DDE3E1] sm:text-sm"
              >
                List your store
              </Link>
            </div>
          </div>

          {/* Embedded Autoplay Promo Video */}
          <div className="relative aspect-video w-full overflow-hidden bg-[#22252A] lg:aspect-auto lg:min-h-[290px]">
            {videoFailed ? (
              <img
                src="/images/store-fallback.jpg"
                alt="Fresh groceries from local BlipOut stores"
                className="h-full w-full object-cover"
              />
            ) : (
              <>
                <video
                  ref={videoRef}
                  src="/videos/blipout-promo.mp4"
                  poster="/images/store-fallback.jpg"
                  autoPlay
                  muted={muted}
                  loop
                  playsInline
                  preload="metadata"
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onError={() => setVideoFailed(true)}
                  onClick={togglePlay}
                  aria-label="BlipOut neighborhood shopping film"
                  className="h-full w-full cursor-pointer object-cover"
                />
                {!playing && (
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label="Play BlipOut video"
                    className="absolute inset-0 flex items-center justify-center bg-[#22252A]/35 transition-opacity"
                  >
                    <span className="grid h-14 w-14 place-items-center rounded-full bg-[#E59500] text-[#22252A] shadow-lg">
                      <Play className="ml-0.5 h-6 w-6 fill-[#22252A]" />
                    </span>
                  </button>
                )}
                <div className="absolute bottom-3 right-3 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={playing ? "Pause video" : "Play video"}
                    className="grid h-9 w-9 place-items-center rounded-md bg-[#22252A]/80 text-[#F7F8F7] backdrop-blur transition hover:bg-[#22252A]"
                  >
                    {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={muted ? "Unmute video" : "Mute video"}
                    className="grid h-9 w-9 place-items-center rounded-md bg-[#22252A]/80 text-[#F7F8F7] backdrop-blur transition hover:bg-[#22252A]"
                  >
                    {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
