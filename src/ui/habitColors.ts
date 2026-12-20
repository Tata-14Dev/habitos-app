/** One color per habit (by its position in the list), readable on light and dark backgrounds. */
export const HABIT_COLORS = ['#5aa9f0', '#f0b545', '#f07f8b', '#43bfa8', '#8f9cf5', '#b38cf0', '#f39a76', '#79c96d']

/** The habit's own color if it has one, otherwise the one for its position. */
export const habitColor = (habit: { id: string; color?: string }, all: readonly { id: string }[]) =>
  habit.color ?? HABIT_COLORS[Math.max(0, all.findIndex((h) => h.id === habit.id)) % HABIT_COLORS.length]
