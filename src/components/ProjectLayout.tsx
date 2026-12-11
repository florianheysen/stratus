import { useState } from "react";
import { Outlet, useLocation, useParams } from "react-router";
import { Button, DropdownMenu, LinkButton, Loader, cn, useKumoToastManager } from "@cloudflare/kumo";
import { useQueryClient } from "@tanstack/react-query";
import { FormDialog } from "./dialogs";
import { ArrowUpRightIcon, CaretDownIcon, CodeIcon, CloudIcon } from "@phosphor-icons/react";
import { patchSettings, useDomains, useProject, useScriptSettings, type Project } from "../lib/data";
import { NavTabs } from "./ui";
import { NotFound } from "../routes/NotFound";

/** Project chrome: segmented tabs + actions on the right (Cloudflare worker detail header). */
export function ProjectLayout() {
  const { team, project, deployment } = useParams();
  const { pathname } = useLocation();
  const q = useProject(project);
  const p = q.project;
  const domains = useDomains().data ?? [];
  const [config, setConfig] = useState(false);
  if (q.isLoading) return <div className="flex justify-center py-24"><Loader /></div>;
  if (!p) return <NotFound />;

  const base = `/${team}/${p.name}`;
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
  const hosts = [...domains.filter((d) => d.project === p.name).map((d) => d.name), p.domain].filter((v, i, a) => a.indexOf(v) === i);

  return (
    <>
      {!deployment && (
        <div className="sticky top-[58px] z-[5] hidden border-b border-kumo-hairline bg-kumo-canvas/85 backdrop-blur lg:block">
          <div className="mx-auto flex max-w-[1200px] items-center gap-3 px-6 py-2.5 lg:px-8">
            <div className="min-w-0 overflow-x-auto">
              <NavTabs items={tabs} active={seg} />
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <LinkButton size="sm" href={`https://dash.cloudflare.com/${team}/workers/services/view/${p.name}/production`} external icon={CloudIcon} className="hidden xl:inline-flex">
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
      {config && <ConfigDialog p={p} account={team!} open={config} onOpenChange={setConfig} />}
    </>
  );
}

/** Edit the Worker's runtime settings as JSON (compatibility, observability, placement…). */
function ConfigDialog({ p, account, open, onOpenChange }: { p: Project; account: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const toast = useKumoToastManager();
  const qc = useQueryClient();
  const settings = useScriptSettings(p.name);
  const initial = settings.data
    ? JSON.stringify(
        {
          compatibility_date: settings.data.compatibility_date,
          compatibility_flags: settings.data.compatibility_flags ?? [],
          usage_model: settings.data.usage_model,
          logpush: settings.data.logpush ?? false,
          observability: settings.data.observability ?? { enabled: false },
          placement: settings.data.placement ?? {},
        },
        null,
        2,
      ) + "\n"
    : "";
  const [text, setText] = useState<string | null>(null);
  const value = text ?? initial;
  let error = "";
  try { if (value) JSON.parse(value); } catch (e) { error = (e as Error).message.replace(/^JSON\.parse: /, ""); }
  const lines = value.split("\n").length;
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      icon={CodeIcon}
      title={`${p.name} settings`}
      description="Runtime settings of the Worker. Saving applies them right away, without a new version. Bindings are edited in Settings."
      submitLabel="Save settings"
      canSubmit={!!value && !error && value !== initial}
      extraFooter={<span className={cn("text-xs", error ? "text-kumo-danger" : "text-kumo-subtle")}>{error ? "Invalid JSON" : value === initial ? "No changes" : "Unsaved changes"}</span>}
      onSubmit={async () => {
        await patchSettings(account, p.name, JSON.parse(value));
        await qc.invalidateQueries({ queryKey: [account] });
        toast.add({ title: "Settings saved", description: p.name, variant: "success" });
      }}
    >
      {settings.isLoading ? (
        <div className="flex justify-center py-10"><Loader /></div>
      ) : (
        <div className="flex overflow-hidden rounded-lg bg-kumo-recessed font-mono text-xs leading-5 ring-1 ring-kumo-hairline focus-within:ring-2 focus-within:ring-kumo-focus/50">
          <div aria-hidden className="select-none border-r border-kumo-hairline px-2.5 py-3 text-right text-kumo-inactive">
            {Array.from({ length: lines }, (_, i) => <div key={i}>{i + 1}</div>)}
          </div>
          <textarea
            aria-label="Worker settings"
            value={value}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            rows={Math.max(12, lines)}
            className="min-w-0 flex-1 resize-none bg-transparent px-3 py-3 whitespace-pre text-kumo-strong outline-none"
          />
        </div>
      )}
      {(error || settings.error) && <p className="mt-2 font-mono text-xs text-kumo-danger">{error || (settings.error as Error).message}</p>}
    </FormDialog>
  );
}
