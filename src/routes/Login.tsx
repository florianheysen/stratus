import { forgetShapes } from "skullet";
import { useEffect, useState, type ReactNode } from "react";
import { Navigate, useLocation, useNavigate, useSearchParams } from "react-router";
import { Button, Loader, SensitiveInput } from "@cloudflare/kumo";
import { Skeleton } from "skullet/react";
import { CheckIcon, CloudIcon, WarningIcon } from "@phosphor-icons/react";
import { useQueryClient } from "@tanstack/react-query";
import { onUnauthorized } from "../lib/cf";
import { useAuthConfig, useMe, useTeams } from "../lib/data";
import { BusyLabel, Logo } from "../components/ui";

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-kumo-elevated px-4 py-10">
      <div className="w-full max-w-[400px]">
        <div className="mb-6 flex items-center justify-center gap-2.5">
          <Logo size={28} />
          <span className="text-lg font-semibold tracking-tight text-kumo-strong">Stratus</span>
        </div>
        <div className="rounded-xl bg-kumo-base p-6 shadow-xs ring-1 ring-kumo-hairline">{children}</div>
        <p className="mt-6 text-center text-xs text-kumo-subtle">
          Stratus runs entirely in your own Cloudflare account. You can revoke the token anytime in{" "}
          <a className="text-kumo-link hover:underline" href="https://dash.cloudflare.com/profile/api-tokens" target="_blank" rel="noreferrer">your API tokens</a>.
        </p>
      </div>
    </div>
  );
}

export function LoginPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const me = useMe();
  const cfg = useAuthConfig();
  const next = params.get("next") ?? "/";
  const reconnect = params.has("reconnect");
  const [token, setToken] = useState("");
  const [opened, setOpened] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // "Sign in again" (e.g. after a missing permission): drop the current session first.
  useEffect(() => {
    if (!reconnect) return;
    forgetShapes();
    fetch("/api/auth/logout", { method: "POST", headers: { "x-stratus": "1" } }).finally(() => {
      qc.setQueryData(["me"], null);
      navigate(`/login?next=${encodeURIComponent(next)}`, { replace: true });
    });
  }, [reconnect, next, navigate, qc]);

  if (me.data && !reconnect) return <Navigate to={next} replace />;

  const connect = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/auth/token", { method: "POST", headers: { "content-type": "application/json", "x-stratus": "1" }, body: JSON.stringify({ token }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.detail ?? "Cloudflare didn't accept this token.");
      await qc.invalidateQueries({ queryKey: ["me"] });
      navigate(next, { replace: true });
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  };

  return (
    <Frame>
      <h1 className="text-center text-xl font-semibold tracking-tight text-kumo-strong">Connect your Cloudflare account</h1>
      <p className="mt-1 mb-6 text-center text-[13px] text-kumo-subtle">Two steps, about 20 seconds. Only needed once.</p>

      <ol className="flex flex-col gap-5">
        <li className="flex gap-3">
          <Step n={1} done={opened} />
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-medium text-kumo-strong">Create your Stratus token</div>
            <p className="mt-0.5 mb-2.5 text-xs text-kumo-subtle">Permissions are already selected. Scroll down, click <b>Continue to summary</b>, then <b>Create Token</b>, and copy it.</p>
            <Skeleton loading={cfg.isLoading}>
              <Button
                variant={opened ? "secondary" : "primary"}
                className="w-full justify-center"
                icon={CloudIcon}
                disabled={!cfg.data}
                onClick={() => { window.open(cfg.data!.tokenUrl, "_blank", "noopener"); setOpened(true); }}
              >
                {opened ? "Open Cloudflare again" : "Create token on Cloudflare"}
              </Button>
            </Skeleton>
          </div>
        </li>
        <li className="flex gap-3">
          <Step n={2} done={false} />
          <form className="min-w-0 flex-1" onSubmit={connect}>
            <div className="text-[13px] font-medium text-kumo-strong">Paste it here</div>
            <p className="mt-0.5 mb-2.5 text-xs text-kumo-subtle">It's stored only in your own Worker, never sent anywhere else.</p>
            <SensitiveInput aria-label="Cloudflare API token" placeholder="Paste your API token" value={token} onValueChange={(v) => { setToken(v); setError(null); }} />
            {error && (
              <div role="alert" className="mt-2 flex items-start gap-2 text-xs text-kumo-danger">
                <WarningIcon size={14} className="mt-px shrink-0" /> <span className="min-w-0 break-words">{error}</span>
              </div>
            )}
            <Button type="submit" variant="primary" className="mt-3 h-10 w-full justify-center text-[14px]" disabled={token.trim().length < 30 || busy}>
              <BusyLabel busy={busy}>Connect</BusyLabel>
            </Button>
          </form>
        </li>
      </ol>

      <p className="mt-6 text-center text-xs text-kumo-subtle">
        No account?{" "}
        <a className="text-kumo-link hover:underline" href="https://dash.cloudflare.com/sign-up" target="_blank" rel="noreferrer">Sign up for Cloudflare</a>
      </p>
    </Frame>
  );
}

function Step({ n, done }: { n: number; done: boolean }) {
  return (
    <span className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ring-1 ${done ? "bg-kumo-success/10 text-kumo-success ring-kumo-success/30" : "bg-kumo-recessed text-kumo-default ring-kumo-hairline"}`}>
      {done ? <CheckIcon size={12} weight="bold" /> : n}
    </span>
  );
}

/** Blocks the app until we know there's a session; sends signed-out users to /login. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const me = useMe();
  const loc = useLocation();
  const qc = useQueryClient();
  useEffect(() => {
    const on = () => qc.setQueryData(["me"], null);
    onUnauthorized.addEventListener("401", on);
    return () => onUnauthorized.removeEventListener("401", on);
  }, [qc]);
  if (me.isLoading) return <FullLoader />;
  if (!me.data) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  return <>{children}</>;
}

export function FullLoader({ label }: { label?: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-kumo-base text-[13px] text-kumo-subtle">
      <Loader />
      {label}
    </div>
  );
}

/** "/" → first account the user granted. */
export function RootRedirect() {
  const teams = useTeams();
  if (teams.isLoading) return <FullLoader label="Loading your accounts…" />;
  if (teams.error)
    return (
      <Frame>
        <div className="flex items-center gap-2 text-[15px] font-semibold text-kumo-strong"><WarningIcon size={18} /> Can't list your accounts</div>
        <p className="mt-2 text-[13px] text-kumo-subtle">{(teams.error as Error).message}</p>
        <p className="mt-2 text-[13px] text-kumo-subtle">Make sure the OAuth client includes the Account read scope, then sign in again.</p>
        <Button className="mt-4 w-full justify-center" onClick={() => (location.href = "/api/auth/login")}>Sign in again</Button>
      </Frame>
    );
  const first = teams.data?.[0];
  if (!first)
    return (
      <Frame>
        <div className="text-[15px] font-semibold text-kumo-strong">No account granted</div>
        <p className="mt-2 text-[13px] text-kumo-subtle">Sign in again and select at least one account on the Cloudflare consent screen.</p>
        <Button className="mt-4 w-full justify-center" onClick={() => (location.href = "/api/auth/login")}>Sign in again</Button>
      </Frame>
    );
  const last = localStorage.getItem("account");
  const target = teams.data!.find((t) => t.id === last) ?? first;
  return <Navigate to={`/${target.slug}`} replace />;
}
