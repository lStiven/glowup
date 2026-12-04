export const EASE_FLUID = [0.22, 1, 0.36, 1] as const;

export const SPRING_PILL = {
  type: 'spring' as const,
  stiffness: 440,
  damping: 36,
  mass: 0.8,
};

export const SPRING_SHEET = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 34,
};
