export const SPRING_SNAPPY = { type: "spring", stiffness: 420, damping: 32, mass: 0.7 };
export const SPRING_GENTLE = { type: "spring", stiffness: 260, damping: 28, mass: 0.9 };

export const fadeUp = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] },
};

export const panelSlideRight = {
  initial: { opacity: 0, x: 36 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: 36 },
  transition: SPRING_GENTLE,
};

export const panelSlideUp = {
  initial: { opacity: 0, y: 36 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: 36 },
  transition: SPRING_GENTLE,
};
