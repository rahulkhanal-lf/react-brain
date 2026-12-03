import { createContext, use, type Context } from 'react';

export function createStrictContext<T>(name: string): readonly [Context<T | null>, (consumer: string) => T] {
  const StrictContext = createContext<T | null>(null);
  StrictContext.displayName = name;

  function useStrictContext(consumer: string): T {
    const value = use(StrictContext);
    if (value === null) throw new Error(`<${consumer}> must be rendered inside <${name}>.`);
    return value;
  }

  return [StrictContext, useStrictContext] as const;
}
