import { useEffect, useRef, useState } from "react";

export function useAppShellHeaderVisibility() {
  const [isHeaderVisible, setIsHeaderVisible] = useState(true);
  const lastScrollYRef = useRef(0);

  useEffect(() => {
    const updateHeader = () => {
      const nextY = window.scrollY || 0;
      setIsHeaderVisible(nextY < 24 || nextY < lastScrollYRef.current);
      lastScrollYRef.current = nextY;
    };

    window.addEventListener("scroll", updateHeader, { passive: true });
    updateHeader();
    return () => window.removeEventListener("scroll", updateHeader);
  }, []);

  return isHeaderVisible;
}
