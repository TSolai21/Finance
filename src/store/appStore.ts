import { useWorkspace } from "./workspace";
import { create } from "zustand";
import { supabase } from "@/lib/supabase";

interface AppState {
  user: any | null;
  profile: any | null;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  setUser: (user: any | null) => void;
  setProfile: (profile: any | null) => void;
  signOut: () => Promise<void>;
}

export const useAppStore = create<AppState>((set) => ({
  user: null,
  profile: null,
  sidebarOpen: true,
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  setUser: (user) =>
    set((prev) => {
      if (prev.user?.id !== user?.id) {
        useWorkspace.getState().reset();
        return { user, profile: null };
      }
      return { user };
    }),
  setProfile: (profile) => set({ profile }),
  signOut: async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    useWorkspace.getState().reset();
    set({ user: null, profile: null });
  },
}));
