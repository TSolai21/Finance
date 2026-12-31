"use client";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAppStore } from "@/store/appStore";
import { Layout } from "@/components/layout/Layout";
import Login from "./login/page";
import { useRouter, usePathname } from "next/navigation";

export function ClientLayout({ children }: { children: React.ReactNode }) {
  const user = useAppStore((state) => state.user);
  const setUser = useAppStore((state) => state.setUser);
  const [loading, setLoading] = useState(true);

  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, [setUser]);

  useEffect(() => {
    if (!loading && user && pathname === "/login") {
      router.replace("/");
    }
  }, [user, loading, pathname, router]);

  if (loading) {
    return (
      <div className="splash21" role="status">
        <BrandLogo size="lg" />
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  if (pathname === "/login") {
    return (
      <div className="splash21" role="status">
        <BrandLogo size="lg" />
      </div>
    );
  }

  return <Layout>{children}</Layout>;
}
