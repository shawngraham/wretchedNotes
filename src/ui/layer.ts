import {createContext} from 'react';
/** 0 = the screen itself; each modal sheet provides a higher number to the buttons inside it. */
export const LayerContext = createContext(0);
