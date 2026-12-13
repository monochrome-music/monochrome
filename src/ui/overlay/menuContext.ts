import { createContext } from 'react';

export const MenuContext = createContext<{ close: () => void }>({ close: () => {} });
