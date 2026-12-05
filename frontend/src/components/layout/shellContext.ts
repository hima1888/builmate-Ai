import { createContext, useContext } from "react";

export interface ShellState {
  sidebarOpen: boolean;
  openSidebar: () => void;
}

export const ShellContext = createContext<ShellState>({ sidebarOpen: true, openSidebar: () => {} });

export const useShell = () => useContext(ShellContext);
