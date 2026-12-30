import { create } from "zustand";
type Scope = { id: string; name: string };
interface Workspace {
  center: Scope;
  select: (center: Scope) => void;
  reset: () => void;
}
const all = { id: "", name: "All centers" };
export const useWorkspace = create<Workspace>((set) => ({
  center: all,
  select: (center) => set({ center }),
  reset: () => set({ center: all }),
}));
