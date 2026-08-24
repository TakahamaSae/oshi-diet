import { useAuth } from "@/_core/hooks/useAuth";
import { useEffect } from "react";
import React from "react";
import Auth from "./Auth";

export default function Onboarding() {
  const { isAuthenticated, loading } = useAuth();

  useEffect(() => {
    if (loading || !isAuthenticated || typeof window === "undefined") return;
    window.location.assign("/");
  }, [isAuthenticated, loading]);

  if (loading || isAuthenticated) {
    return <div className="min-h-screen grid place-items-center bg-[var(--theme-page)] text-sm text-slate-500">認証状態を確認しています…</div>;
  }

  return <Auth />;
}
