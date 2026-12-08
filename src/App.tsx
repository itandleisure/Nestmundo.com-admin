import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import Login from "./Login";
import Mfa from "./Mfa";
import Dashboard from "./Dashboard";
import Versie from "./Versie";

type Stage = "loading" | "login" | "mfa" | "ready";

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [stage, setStage] = useState<Stage>("loading");

  const evaluate = useCallback(async (s: Session | null) => {
    setSession(s);
    if (!s) return setStage("login");
    // Tweestapsverificatie staat aan of uit via public.platform_settings (zie de migratie in de app-repo).
    const { data: nodig } = await supabase.rpc("admin_mfa_required");
    if (nodig === false) return setStage("ready");
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    setStage(data?.currentLevel === "aal2" ? "ready" : "mfa");
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => evaluate(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { evaluate(s); });
    return () => sub.subscription.unsubscribe();
  }, [evaluate]);

  const logout = () => supabase.auth.signOut();

  return (
    <>
      <header className="top">
        <span className="brand"><img src="/logo-donker.svg" alt="Nestmundo" className="brand-logo" /> beheer</span>
        {session && <div className="row top-user"><span className="top-email">{session.user.email}</span><button className="link" onClick={logout}>Uitloggen</button></div>}
      </header>
      {stage === "loading" && <div className="wrap"><p className="muted">Even laden…</p></div>}
      {stage === "login" && <Login />}
      {stage === "mfa" && <Mfa onDone={() => supabase.auth.getSession().then(({ data }) => evaluate(data.session))} />}
      {stage === "ready" && <Dashboard />}
      {stage !== "loading" && <Versie />}
    </>
  );
}
