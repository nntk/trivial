import type { ReactNode } from 'react';
import { TrivialAppContext, type TrivialAppContextValue } from './useTrivialAppContext';

export function TrivialAppProvider({
  value,
  children
}: {
  value: TrivialAppContextValue;
  children: ReactNode;
}) {
  return <TrivialAppContext.Provider value={value}>{children}</TrivialAppContext.Provider>;
}
