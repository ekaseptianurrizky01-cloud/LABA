"use client";

import { useEffect, useState } from "react";
import type { AuthUser, PlatformConfigDTO } from "../types";
import LandingPage from "../components/LandingPage";
import PlanPicker from "../components/PlanPicker";
import PosWorkspace from "../components/PosWorkspace";
import AdminCommander from "../components/AdminCommander";
import { LabaLogo } from "../components/Icons";

export default function HomePage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [platform, setPlatform] = useState<PlatformConfigDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [dbError, setDbError] = useState("");

  async function refreshSession(): Promise<AuthUser | null> {
    try {
      const r = await fetch("/api/auth/me", { cache: "no-store" });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        const suffix = data.code ? ` (Kode: ${data.code})` : "";
        setDbError((data.error || "Database belum dapat diakses") + suffix);
        setUser(null);
        return null;
      }
      setUser(data.user || null);
      setPlatform(data.platform || null);
      setDbError("");
      return data.user || null;
    } catch (e) {
      setDbError(e instanceof Error ? e.message : "Koneksi terputus");
      return null;
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refreshSession();
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setUser(null);
  }

  if (loading) {
    return (
      <main className="loading-screen">
        <div className="loading-box">
          <LabaLogo width={116} height={28} />
          <div className="spinner" />
          <p className="muted">Menyiapkan LABA…</p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <LandingPage
        platform={platform}
        initialDbError={dbError}
        onSuccess={async (loggedInUser) => {
          setLoading(true);
          const sessionUser = await refreshSession();
          if (loggedInUser && !sessionUser) {
            setDbError(
              "Login diterima, tetapi browser/preview ini memblokir cookie sesi (mis. VS Code Simple Browser iframe). Buka aplikasi langsung di tab Chrome/browser penuh.",
            );
          }
        }}
      />
    );
  }

  if (user.role === "super_admin") {
    return <AdminCommander user={user} onLogout={handleLogout} />;
  }

  // Pengguna baru langsung diarahkan memilih paket Basic gratis atau Pro via Saweria.
  if (!user.planSelected && user.role === "owner" && platform) {
    return (
      <PlanPicker
        mode="onboarding"
        currentPlan={user.plan}
        businessName={user.businessName || "Usaha Anda"}
        username={user.username}
        platform={platform}
        requests={[]}
        onRefreshStatus={async () => {
          await refreshSession();
        }}
        onLogout={handleLogout}
        onSelectBasic={async () => {
          const r = await fetch("/api", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "select_plan", plan: "basic" }),
          });
          if (!r.ok) return false;
          await refreshSession();
          return true;
        }}
        onSubmitUpgrade={async (payload) => {
          const r = await fetch("/api", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "subscription_request",
              ...payload,
            }),
          });
          return r.ok;
        }}
      />
    );
  }

  return (
    <PosWorkspace
      user={user}
      onUserRefresh={async () => {
        await refreshSession();
      }}
      onLogout={handleLogout}
    />
  );
}
