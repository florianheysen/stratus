import { useState, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Badge, Button, Loader, Tabs } from "@cloudflare/kumo";
import { ArrowClockwiseIcon, ArrowLeftIcon, ArrowSquareOutIcon, ArrowUUpLeftIcon, RocketLaunchIcon, TreeStructureIcon } from "@phosphor-icons/react";
import { cf } from "../lib/cf";
import { useDeployments, useLogs, type Binding } from "../lib/data";
import { Avatar, ErrorState, ExternalLink, KeyValue, LoadingRows, Page, PageTitle, Panel, StatusDot } from "../components/ui";
import { Preview } from "./ProjectOverview";
import { NotFound } from "./NotFound";
import { useActions } from "../components/actions";

interface VersionDetail {
  id: string;
  number?: number;
  resources?: {
    bindings?: Binding[];
    script?: { etag?: string; handlers?: string[] };
    script_runtime?: { compatibility_date?: string; compatibility_flags?: string[]; usage_model?: string; limits?: { cpu_ms?: number } };
  };
}

export function DeploymentDetail() {
  const { team, project, deployment } = useParams();
  const actions = useActions();
  const [tab, setTab] = useState("deployment");
  const list = useDeployments(project);
  const d = list.data?.find((x) => x.id === deployment);
  const detail = useQuery({
    queryKey: [team, "version", project, deployment],
    enabled: !!d,
    queryFn: () => cf<VersionDetail>(`/accounts/${team}/workers/scripts/${project}/versions/${deployment}`),
  });

  if (list.isLoading) return <Page><LoadingRows rows={4} /></Page>;
  if (list.error) return <Page><ErrorState error={list.error} onRetry={() => list.refetch()} /></Page>;
  if (!d) return <NotFound />;

  const rt = detail.data?.resources?.script_runtime;
  const bindings = detail.data?.resources?.bindings ?? [];

  return (
    <Page>
      <Link to={`/${team}/${project}/deployments`} className="mb-3 inline-flex items-center gap-1.5 text-[13px] text-kumo-subtle hover:text-kumo-default">
        <ArrowLeftIcon size={12} /> Deployments
      </Link>
      <PageTitle
        title={<span className="flex items-center gap-2">Version <span className="font-mono text-[18px] font-medium text-kumo-subtle">{d.id.slice(0, 8)}</span>{d.number ? <span className="text-[15px] font-normal text-kumo-subtle">v{d.number}</span> : null}</span>}
        description={d.commitMessage}
        actions={
          <>
            {d.environment === "Production" && !d.current && (
              <Button icon={ArrowUUpLeftIcon} onClick={() => actions.open("rollback", { project: d.project, target: d })}>Roll back to this</Button>
            )}
            {d.environment === "Preview" && <Button icon={RocketLaunchIcon} onClick={() => actions.open("promote", { deployment: d })}>Promote</Button>}
            {d.current && <Button icon={ArrowClockwiseIcon} onClick={() => actions.open("redeploy", { deployment: d })}>Redeploy</Button>}
            {d.url && <Button variant="primary" icon={ArrowSquareOutIcon} onClick={() => window.open(`https://${d.url}`, "_blank")}>Visit preview</Button>}
          </>
        }
      />
      <Tabs
        className="mb-6"
        value={tab}
        onValueChange={setTab}
        tabs={[
          { value: "deployment", label: "Version" },
          { value: "logs", label: "Runtime logs" },
          { value: "resources", label: "Bindings" },
          { value: "source", label: "Source" },
        ]}
      />

      {tab === "deployment" && (
        <div className="flex flex-col gap-6">
          <Panel title="Overview">
            <div className="grid gap-6 p-4 md:grid-cols-[300px_1fr]">
              <div className="overflow-hidden rounded-lg ring-1 ring-kumo-hairline"><Preview name={d.project} /></div>
              <dl className="grid content-start gap-x-6 gap-y-4 text-[13px] sm:grid-cols-2">
                <Field label="Status"><span className="flex items-center gap-2"><StatusDot state={d.state} /> {d.current && <Badge variant="blue">{d.percentage === 100 ? "Live" : `Live ${d.percentage}%`}</Badge>}</span></Field>
                <Field label="Deployed">{d.environment === "Production" ? "Yes" : "Never"}</Field>
                <Field label="Created"><span className="flex items-center gap-1.5"><Avatar name={d.author} size={16} /> {d.author} · {d.created}</span></Field>
                <Field label="Source">{d.source || "—"}</Field>
                <Field label="Preview URL">{d.url ? <ExternalLink href={`https://${d.url}`}>{d.url}</ExternalLink> : "—"}</Field>
                <Field label="Version ID"><span className="font-mono text-xs">{d.id}</span></Field>
              </dl>
            </div>
          </Panel>
          <Panel title="Runtime">
            {detail.isLoading ? (
              <div className="flex justify-center py-8"><Loader /></div>
            ) : detail.error ? (
              <p className="px-4 py-3 text-[13px] text-kumo-subtle">{(detail.error as Error).message}</p>
            ) : (
              <KeyValue
                rows={[
                  ["Compatibility date", <span className="font-mono text-xs">{rt?.compatibility_date ?? "—"}</span>],
                  ["Compatibility flags", rt?.compatibility_flags?.length ? <span className="font-mono text-xs">{rt.compatibility_flags.join(", ")}</span> : "—"],
                  ["Handlers", detail.data?.resources?.script?.handlers?.join(", ") || "—"],
                  ["CPU limit", rt?.limits?.cpu_ms ? `${rt.limits.cpu_ms} ms` : "Default"],
                  ["Tag", d.tag ?? "—"],
                ]}
              />
            )}
          </Panel>
        </div>
      )}
      {tab === "logs" && <VersionLogs project={d.project} />}
      {tab === "resources" && (
        <Panel title="Bindings" pill={`${bindings.length}`}>
          {detail.isLoading ? (
            <div className="flex justify-center py-8"><Loader /></div>
          ) : bindings.length === 0 ? (
            <div className="px-4 py-6 text-[13px] text-kumo-subtle">This version has no bindings.</div>
          ) : (
            <ul className="divide-y divide-kumo-hairline">
              {bindings.map((b) => (
                <li key={b.name} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
                  <TreeStructureIcon className="shrink-0 text-kumo-subtle" />
                  <span className="font-mono text-xs text-kumo-strong">{b.name}</span>
                  <span className="text-kumo-subtle">{b.type.replace(/_/g, " ")}</span>
                  <span className="ml-auto truncate font-mono text-xs text-kumo-subtle">
                    {b.type === "secret_text" ? "••••••" : String(b.text ?? b.bucket_name ?? b.namespace_id ?? b.id ?? b.service ?? b.class_name ?? "")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
      {tab === "source" && <VersionSource team={team!} project={d.project} isCurrent={!!d.current && d.percentage === 100} />}
    </Page>
  );
}

function VersionLogs({ project }: { project: string }) {
  const logs = useLogs({ script: project, minutes: 30 });
  return (
    <Panel title="Runtime logs" pill="Last 30 minutes" actions={<Button size="xs" icon={ArrowClockwiseIcon} onClick={() => logs.refetch()} disabled={logs.isFetching}>Refresh</Button>}>
      {logs.isLoading ? (
        <div className="flex justify-center py-8"><Loader /></div>
      ) : logs.error ? (
        <ErrorState error={logs.error} onRetry={() => logs.refetch()} className="m-4" />
      ) : logs.data!.length === 0 ? (
        <div className="px-4 py-6 text-[13px] text-kumo-subtle">No requests in the last 30 minutes. Logs need observability turned on for this Worker.</div>
      ) : (
        <pre className="max-h-[560px] overflow-auto px-4 py-3 font-mono text-xs leading-5">
          {logs.data!.map((l) => (
            <div key={l.id} className={l.level === "error" ? "text-kumo-danger" : l.level === "warning" ? "text-kumo-warning" : ""}>
              {l.time}  {l.status || "   "}  {l.method}  {l.path}  {l.duration}{l.message && l.message !== l.path ? `  ${l.message}` : ""}
            </div>
          ))}
        </pre>
      )}
    </Panel>
  );
}

function VersionSource({ team, project, isCurrent }: { team: string; project: string; isCurrent: boolean }) {
  const src = useQuery({
    queryKey: [team, "source", project],
    enabled: isCurrent,
    queryFn: async () => {
      const r = await fetch(`/api/cf/accounts/${team}/workers/scripts/${project}/content/v2`, { headers: { "x-stratus": "1" } });
      if (!r.ok) throw new Error(`Couldn't load the source (${r.status})`);
      return r.text();
    },
  });
  if (!isCurrent)
    return (
      <Panel title="Source">
        <div className="px-4 py-6 text-[13px] text-kumo-subtle">Cloudflare only serves the code of the version that's fully live. Promote or roll back to this version to read it here.</div>
      </Panel>
    );
  return (
    <Panel title="Source" pill="Live version">
      {src.isLoading ? (
        <div className="flex justify-center py-8"><Loader /></div>
      ) : src.error ? (
        <ErrorState error={src.error} className="m-4" />
      ) : (
        <pre className="max-h-[640px] overflow-auto bg-kumo-recessed px-4 py-3 font-mono text-xs leading-5 whitespace-pre text-kumo-strong">{src.data}</pre>
      )}
    </Panel>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="mb-1 text-xs text-kumo-subtle">{label}</dt>
      <dd className="min-w-0 truncate">{children}</dd>
    </div>
  );
}
