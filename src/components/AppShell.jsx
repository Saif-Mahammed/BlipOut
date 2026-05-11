import { Bell, UserCircle } from "lucide-react";
import { BlipOutWordmark } from "@/components/brand/BlipOutWordmark";
import { useAppShellHeaderVisibility } from "@/hooks/useAppShellHeaderVisibility";

export function AppShellTopBar({ rightContent = null }) {
  const isHeaderVisible = useAppShellHeaderVisibility();

  return (
    <div
      className={`sticky top-0 z-40 border-b border-[#6c5ce7]/10 bg-white/92 px-4 py-3 shadow-sm backdrop-blur transition-transform duration-200 dark:border-white/10 dark:bg-[#120e20]/92 sm:hidden ${
        isHeaderVisible ? "translate-y-0" : "-translate-y-full"
      }`}
    >
      <div className="flex min-h-11 items-center justify-between gap-3">
        <BlipOutWordmark className="h-9" />
        <div className="flex items-center gap-2">
          {rightContent || (
            <>
              <button
                type="button"
                className="flex size-11 items-center justify-center rounded-full border border-[#1e1633]/10 bg-white text-[#1e1633] dark:border-white/10 dark:bg-white/8 dark:text-[#eee9ff]"
                aria-label="Notifications"
              >
                <Bell size={18} />
              </button>
              <button
                type="button"
                className="flex size-11 items-center justify-center rounded-full bg-[#f1eeff] text-[#6c5ce7] dark:bg-white/10 dark:text-[#b9adff]"
                aria-label="Account"
              >
                <UserCircle size={20} />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function MobileBottomNav({ items, activeId, onSelect, label = "Mobile navigation" }) {
  return (
    <nav
      aria-label={label}
      className="safe-area-inset-bottom fixed inset-x-0 bottom-0 z-50 border-t border-[#6c5ce7]/12 bg-white/95 px-3 pb-2 pt-2 shadow-[0_-18px_42px_rgba(30,22,51,0.12)] backdrop-blur dark:border-white/10 dark:bg-[#120e20]/95 sm:hidden"
    >
      <div className={`grid gap-1`} style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            className={`relative flex min-h-[56px] flex-col items-center justify-center rounded-2xl text-[10px] font-bold transition-colors ${
              activeId === item.id ? "text-[#1e1633] dark:text-[#eee9ff]" : "text-[#6f7291] dark:text-[#c9c1df]"
            }`}
            aria-current={activeId === item.id ? "page" : undefined}
          >
            <span className="relative z-10">{item.icon}</span>
            <span className="relative z-10 mt-1">{item.label}</span>
            {activeId === item.id ? (
              <span className="absolute bottom-1 h-1 w-7 rounded-full bg-[#6c5ce7]" />
            ) : null}
          </button>
        ))}
      </div>
    </nav>
  );
}
