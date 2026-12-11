import { useState } from "react";
import { Outlet, useLocation, useParams } from "react-router";
import { Button, DropdownMenu, LinkButton, Tooltip, cn, useKumoToastManager } from "@cloudflare/kumo";
import { Skeleton } from "skullet/react";
import { useQueryClient } from "@tanstack/react-query";
import { FormDialog } from "./dialogs";
import { ArrowUpRightIcon, CaretDownIcon, CodeIcon, CloudIcon, PushPinIcon } from "@phosphor-icons/react";
import { usePinned } from "../lib/pins";
import { patchSettings, useDomains, useProject, useScriptSettings, type ScriptSettings } from "../lib/data";
import { SAMPLE_SETTINGS } from "../lib/samples";
import { ErrorState, NavTabs } from "./ui";
import { NotFound } from "../routes/NotFound";

/** Project chrome: segmented tabs + actions on the right (Cloudflare worker detail header). */
export function ProjectLayout() {
  const { team, project = "", deployment } = useParams();
  const pins = usePinned(team);
  const pinned = pins.isPinned(project);
  const { pathname } = useLocation();
  const q = useProject(project);
  const p = q.project;
  const domains = useDomains().data ?? [];
  const [config, setConfig] = useState(false);
  // The chrome only needs the name from the URL, so it renders while the project loads; pages draw their own skeletons.
  if (!q.isLoading && !p) return <NotFound />;

  const base = `/${team}/${project}`;
  const seg = pathname.slice(base.length).split("/")[1] ?? "";
  const tabs = [
    { key: "", label: "Overview" },
    { key: "deployments", label: "Deployments" },
    { key: "analytics", label: "Analytics" },
    { key: "logs", label: "Logs" },
    { key: "domains", label: "Domains" },
    { key: "storage", label: "Storage" },
    { key: "settings", label: "Settings" },
  ].map((t) => ({ ...t, to: t.key ? `${base}/${t.key}` : base }));
  const hosts = [...new Set([...domains.filter((d) => d.project === project).map((d) => d.name), ...(p ? [p.domain] : [])])];

  return (
    <>
      {!deployment && (
        <div className="sticky top-[58px] z-[5] hidden border-b border-kumo-hairline bg-kumo-canvas/85 backdrop-blur lg:block">
          <div className="mx-auto flex max-w-[1200px] items-center gap-3 px-6 py-2.5 lg:px-8">
            <div className="min-w-0 overflow-x-auto">
              <NavTabs items={tabs} active={seg} />
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <Tooltip
                content={pinned ? "Unpin from sidebar" : "Pin to sidebar"}
                render={
                  <Button
                    size="sm"
                    variant="ghost"
                    shape="square"
                    aria-label={pinned ? "Unpin from sidebar" : "Pin to sidebar"}
                    aria-pressed={pinned}
                    onClick={() => pins.toggle(project)}
                    icon={<PushPinIcon weight={pinned ? "fill" : "regular"} className={pinned ? "text-kumo-brand" : undefined} />}
                  />
                }
              />
              <LinkButton size="sm" href={`https://dash.cloudflare.com/${team}/workers/services/view/${project}/production`} external icon={CloudIcon} className="hidden xl:inline-flex">
                Cloudflare
              </LinkButton>
              <Button size="sm" icon={CodeIcon} className="hidden xl:inline-flex" onClick={() => setConfig(true)}>Edit config</Button>
              <DropdownMenu>
                <DropdownMenu.Trigger
                  render={
                    <Button size="sm" variant="primary" icon={ArrowUpRightIcon}>
                      Visit <CaretDownIcon size={12} />
                    </Button>
                  }
                />
                <DropdownMenu.Content>
                  <DropdownMenu.Group>
                    <DropdownMenu.Label>Open domain</DropdownMenu.Label>
                    {hosts.map((h) => (
                      <DropdownMenu.LinkItem key={h} href={`https://${h}`} target="_blank">{h}</DropdownMenu.LinkItem>
                    ))}
                  </DropdownMenu.Group>
                </DropdownMenu.Content>
              </DropdownMenu>
            </div>
          </div>
        </div>
      )}
      <Outlet />
      {config && <ConfigDialog name={project} account={team!} open={config} onOpenChange={setConfig} />}
    </>
  );
}

/** Edit the Worker's runtime settings as JSON (compatibility, observability, placement…). */
const toJson = (s: ScriptSettings) =>
  JSON.stringify(
    {
      compatibility_date: s.compatibility_date,
      compatibility_flags: s.compatibility_flags ?? [],
      usage_model: s.usage_model,
      logpush: s.logpush ?? false,
      observability: s.observability ?? { enabled: false },
      placement: s.placement ?? {},
    },
    null,
    2,
  ) + "\n";

function ConfigDialog({ name, account, open, onOpenChange }: { name: string; account: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const toast = useKumoToastManager();
  const qc = useQueryClient();
  const settings = useScriptSettings(name);
  const initial = settings.data ? toJson(settings.data) : "";
  const [text, setText] = useState<string | null>(null);
  const value = text ?? initial;
  let error = "";
  try { if (value) JSON.parse(value); } catch (e) { error = (e as Error).message.replace(/^JSON\.parse: /, ""); }
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      icon={CodeIcon}
      title={`${name} settings`}
      description="Runtime settings of the Worker. Saving applies them right away, without a new version. Bindings are edited in Settings."
      submitLabel="Save settings"
      canSubmit={!!value && !error && value !== initial}
      extraFooter={<span className={cn("text-xs", error ? "text-kumo-danger" : "text-kumo-subtle")}>{error ? "Invalid JSON" : value === initial ? "No changes" : "Unsaved changes"}</span>}
      onSubmit={async () => {
        await patchSettings(account, name, JSON.parse(value));
        await qc.invalidateQueries({ queryKey: [account] });
        toast.add({ title: "Settings saved", description: name, variant: "success" });
      }}
    >
      {settings.error ? (
        <ErrorState error={settings.error} onRetry={() => settings.refetch()} />
      ) : (
        <Skeleton id="project:config:editor" data={settings.data} sample={SAMPLE_SETTINGS}>
          {(s) => <ConfigEditor value={text ?? toJson(s)} onChange={setText} />}
        </Skeleton>
      )}
      {error && <p className="mt-2 font-mono text-xs text-kumo-danger">{error}</p>}
    </FormDialog>
  );
}

function ConfigEditor({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const lines = value.split("\n").length;
  return (
    <div className="flex overflow-hidden rounded-lg bg-kumo-recessed font-mono text-xs leading-5 ring-1 ring-kumo-hairline focus-within:ring-2 focus-within:ring-kumo-focus/50">
      <div aria-hidden className="select-none border-r border-kumo-hairline px-2.5 py-3 text-right text-kumo-inactive">
        {Array.from({ length: lines }, (_, i) => <div key={i}>{i + 1}</div>)}
      </div>
      <textarea
        aria-label="Worker settings"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
        rows={Math.max(12, lines)}
        className="min-w-0 flex-1 resize-none bg-transparent px-3 py-3 whitespace-pre text-kumo-strong outline-none"
      />
    </div>
  );
}
