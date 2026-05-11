import { Bell, UserCircle } from "lucide-react";
import { BlipOutWordmark } from "@/components/brand/BlipOutWordmark";
import { useAppShellHeaderVisibility } from "@/hooks/useAppShellHeaderVisibility";

export function AppShellTopBar({ rightContent = null }) {
  const isHeaderVisible = useAppShellHeaderVisibility();

  return (
    <div
      className={`sticky top-0 z-40 border-b border-[#4f46e5]/10 bg-white/92 px-4 py-3 shadow-sm backdrop-blur transition-transform duration-200 sm:hidden ${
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
                className="flex size-11 items-center justify-center rounded-full border border-[#131b2e]/10 bg-white text-[#131b2e]"
                aria-label="Notifications"
              >
                <Bell size={18} />
              </button>
              <button
                type="button"
                className="flex size-11 items-center justify-center rounded-full bg-[#e2e7ff] text-[#4f46e5]"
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
      className="safe-area-inset-bottom fixed inset-x-0 bottom-0 z-50 border-t border-[#4f46e5]/12 bg-white/95 px-3 pb-2 pt-2 shadow-[0_-18px_42px_rgba(30,22,51,0.12)] backdrop-blur sm:hidden"
    >
      <div className={`grid gap-1`} style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            className={`relative flex min-h-[56px] flex-col items-center justify-center rounded-2xl text-[10px] font-bold transition-colors ${
              activeId === item.id ? "text-[#131b2e]" : "text-[#464555]"
            }`}
            aria-current={activeId === item.id ? "page" : undefined}
          >
            <span className="relative z-10">{item.icon}</span>
            <span className="relative z-10 mt-1">{item.label}</span>
            {activeId === item.id ? (
              <span className="absolute bottom-1 h-1 w-7 rounded-full bg-[#4f46e5]" />
            ) : null}
          </button>
        ))}
      </div>
    </nav>
  );
}
