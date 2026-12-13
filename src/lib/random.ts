export const shuffled = <T>(items: readonly T[]): T[] => [...items].sort(() => 0.5 - Math.random());
