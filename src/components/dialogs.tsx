import { createContext, useCallback, useContext, useEffect, useRef, useState, type ComponentType, type FormEvent, type ReactNode } from "react";
import { Button, Dialog, Input, cn, useKumoToastManager } from "@cloudflare/kumo";
import { CheckIcon, CopyIcon, WarningIcon, XIcon } from "@phosphor-icons/react";
import { BusyLabel } from "./ui";

/* ───────────────────────── Modal frame ───────────────────────── */

type Size = "sm" | "base" | "lg" | "xl";

/**
 * Every modal in Stratus uses this frame: header (title, description, close),
 * scrollable body, footer with actions. On phones it becomes a bottom sheet (index.css).
 */
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  icon,
  tone = "default",
  size = "base",
  children,
  footer,
  onSubmit,
  bodyClassName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  icon?: ComponentType<{ size?: number; className?: string; weight?: "fill" | "regular" }>;
  tone?: "default" | "danger";
  size?: Size;
  children?: ReactNode;
  footer?: ReactNode;
  onSubmit?: (e: FormEvent) => void;
  bodyClassName?: string;
}) {
  const Icon = icon;
  const Wrapper = onSubmit ? "form" : "div";
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog size={size === "xl" ? "lg" : size} className={cn("flex flex-col p-0", size === "base" && "sm:w-[440px]!", size === "xl" && "sm:w-[640px]!")}>
        <Wrapper onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-start gap-3 px-5 pt-5 pb-1 sm:px-6 sm:pt-6">
            {Icon && (
              <span className={cn("mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg ring-1", tone === "danger" ? "bg-kumo-danger/10 text-kumo-danger ring-kumo-danger/25" : "bg-kumo-recessed text-kumo-default ring-kumo-hairline")}>
                <Icon size={18} />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <Dialog.Title className="text-[15px] font-semibold text-kumo-strong">{title}</Dialog.Title>
              {description && <Dialog.Description className="mt-1 text-[13px] leading-5 text-kumo-subtle">{description}</Dialog.Description>}
            </div>
            <Dialog.Close
              render={(p) => (
                <button {...p} type="button" aria-label="Close" className="-mt-1 -mr-2 flex size-9 shrink-0 items-center justify-center rounded-lg text-kumo-subtle transition-colors hover:bg-kumo-tint hover:text-kumo-default active:bg-kumo-recessed outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50">
                  <XIcon size={16} />
                </button>
              )}
            />
          </div>
          {children && <div className={cn("min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6", bodyClassName)}>{children}</div>}
          {footer && (
            <div className="flex flex-col-reverse gap-2 border-t border-kumo-hairline bg-kumo-elevated px-5 py-3 sm:flex-row sm:items-center sm:justify-end sm:px-6 [&>*]:max-sm:w-full [&>*]:max-sm:justify-center">
              {footer}
            </div>
          )}
        </Wrapper>
      </Dialog>
    </Dialog.Root>
  );
}

/** Small async helper: dummy data, so actions "take" a moment like a real API call. */
export const latency = (ms = 650) => new Promise((r) => setTimeout(r, ms));

/* ───────────────────────── Form dialog ───────────────────────── */

export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  icon,
  tone,
  size,
  submitLabel,
  canSubmit = true,
  onSubmit,
  children,
  extraFooter,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  icon?: ComponentType<{ size?: number; className?: string }>;
  tone?: "default" | "danger";
  size?: Size;
  submitLabel: string;
  canSubmit?: boolean;
  /** Resolve to close the dialog; return false to keep it open. */
  onSubmit: () => Promise<void | boolean> | void | boolean;
  children?: ReactNode;
  extraFooter?: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (!open) { setBusy(false); setError(null); } }, [open]);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!canSubmit || busy) return;
    setBusy(true);
    setError(null);
    let keep = false;
    try {
      keep = (await onSubmit()) === false;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      keep = true;
    }
    setBusy(false);
    if (!keep) onOpenChange(false);
  };
  return (
    <Modal
      open={open}
      onOpenChange={(o) => !busy && onOpenChange(o)}
      title={title}
      description={description}
      icon={icon}
      tone={tone}
      size={size}
      onSubmit={submit}
      footer={
        <>
          {extraFooter && <div className="mr-auto max-sm:order-last">{extraFooter}</div>}
          <Button type="button" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
          <Button type="submit" variant={tone === "danger" ? "destructive" : "primary"} disabled={!canSubmit || busy} className="min-w-28 justify-center">
            <BusyLabel busy={busy}>{submitLabel}</BusyLabel>
          </Button>
        </>
      }
    >
      {children}
      {error && (
        <div role="alert" className="mt-4 flex items-start gap-2 rounded-lg bg-kumo-danger/8 px-3 py-2.5 text-[13px] text-kumo-danger ring-1 ring-kumo-danger/30">
          <WarningIcon size={16} className="mt-0.5 shrink-0" />
          <span className="min-w-0 break-words">{error}</span>
        </div>
      )}
    </Modal>
  );
}

/* ───────────────────────── Confirm ───────────────────────── */

export interface ConfirmOptions {
  title: ReactNode;
  description?: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  /** Ask the user to type this exact text (for irreversible deletes). */
  typeToConfirm?: string;
  /** Extra content between description and input, e.g. a list of what goes away. */
  body?: ReactNode;
  icon?: ComponentType<{ size?: number; className?: string }>;
  /** Runs while the button spins; its toast is shown after. */
  onConfirm?: () => void | Promise<void>;
  success?: { title: string; description?: string };
}

const ConfirmCtx = createContext<(o: ConfirmOptions) => Promise<boolean>>(async () => false);
export const useConfirm = () => useContext(ConfirmCtx);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const toast = useKumoToastManager();
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [id, setId] = useState(0);
  const resolver = useRef<(v: boolean) => void>(() => {});

  const confirm = useCallback((o: ConfirmOptions) => {
    setOpts(o);
    setId((n) => n + 1);
    setTyped("");
    setOpen(true);
    return new Promise<boolean>((res) => { resolver.current = res; });
  }, []);

  const close = (ok: boolean) => {
    setOpen(false);
    resolver.current(ok);
  };

  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}
      {opts && (
        <FormDialog
          key={id}
          open={open}
          onOpenChange={(o) => !o && close(false)}
          title={opts.title}
          description={opts.description}
          icon={opts.icon ?? (opts.danger ? WarningIcon : undefined)}
          tone={opts.danger ? "danger" : "default"}
          submitLabel={opts.confirmLabel}
          canSubmit={!opts.typeToConfirm || typed === opts.typeToConfirm}
          onSubmit={async () => {
            await opts.onConfirm?.();
            if (opts.success) toast.add({ title: opts.success.title, description: opts.success.description, variant: "success" });
            close(true);
            return false; // already closed above
          }}
        >
          {(opts.body || opts.typeToConfirm) && (
            <div className="flex flex-col gap-4">
              {opts.body}
              {opts.typeToConfirm && (
                <Input
                  autoFocus
                  label={<>Type <span className="font-mono font-semibold text-kumo-strong">{opts.typeToConfirm}</span> to confirm</>}
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  className="font-mono"
                />
              )}
            </div>
          )}
        </FormDialog>
      )}
    </ConfirmCtx.Provider>
  );
}

/* ───────────────────────── Bits used inside dialogs ───────────────────────── */

/** Monospace value with a copy button that confirms in place. */
export function CopyField({ value, label, masked, className }: { value: string; label?: string; masked?: boolean; className?: string }) {
  const [copied, setCopied] = useState(false);
  const [shown, setShown] = useState(!masked);
  return (
    <div className={className}>
      {label && <div className="mb-1.5 text-[13px] font-medium text-kumo-default">{label}</div>}
      <div className="flex h-10 items-center gap-1 rounded-lg bg-kumo-recessed pr-1 pl-3 ring-1 ring-kumo-hairline">
        <code className="min-w-0 flex-1 truncate font-mono text-xs text-kumo-strong">{shown ? value : "•".repeat(Math.min(32, value.length))}</code>
        {masked && (
          <button type="button" onClick={() => setShown(!shown)} className="h-8 rounded-md px-2 text-xs font-medium text-kumo-subtle hover:bg-kumo-tint hover:text-kumo-default">
            {shown ? "Hide" : "Reveal"}
          </button>
        )}
        <button
          type="button"
          aria-label={`Copy ${label ?? "value"}`}
          onClick={() => {
            navigator.clipboard?.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1400);
          }}
          className={cn("flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors", copied ? "text-kumo-success" : "text-kumo-subtle hover:bg-kumo-tint hover:text-kumo-default")}
        >
          {copied ? <CheckIcon size={14} weight="bold" /> : <CopyIcon size={14} />}
          <span className="hidden sm:inline">{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
    </div>
  );
}

/** Large radio cards ("Choose a database type"). */
export function OptionCards<T extends string>({
  value,
  onChange,
  options,
  columns = 2,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; title: ReactNode; description?: ReactNode; icon?: ComponentType<{ size?: number; className?: string }>; badge?: ReactNode }[];
  columns?: 1 | 2 | 3;
  label?: string;
}) {
  return (
    <fieldset>
      {label && <legend className="mb-1.5 text-[13px] font-medium text-kumo-default">{label}</legend>}
      <div className={cn("grid gap-2", columns === 2 && "sm:grid-cols-2", columns === 3 && "sm:grid-cols-3")} role="radiogroup">
        {options.map((o) => {
          const on = o.value === value;
          const Icon = o.icon;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(o.value)}
              className={cn(
                "flex items-start gap-3 rounded-lg p-3 text-left ring-1 transition-[background-color,box-shadow] duration-150 outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50",
                on ? "bg-kumo-base shadow-xs ring-2 ring-kumo-brand" : "ring-kumo-hairline hover:bg-kumo-tint active:bg-kumo-recessed",
              )}
            >
              {Icon && <Icon size={18} className={cn("mt-0.5 shrink-0", on ? "text-kumo-brand" : "text-kumo-subtle")} />}
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 text-[13px] font-medium text-kumo-strong">{o.title}{o.badge}</span>
                {o.description && <span className="mt-0.5 block text-xs leading-4 text-kumo-subtle">{o.description}</span>}
              </span>
              <span className={cn("mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full ring-1", on ? "bg-kumo-brand ring-kumo-brand" : "ring-kumo-line")}>
                {on && <span className="size-1.5 rounded-full bg-white" />}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Bulleted "this will also delete…" list for destructive confirms. */
export function ConsequenceList({ items }: { items: ReactNode[] }) {
  return (
    <ul className="flex flex-col gap-1.5 rounded-lg bg-kumo-danger/5 p-3 text-[13px] text-kumo-default ring-1 ring-kumo-danger/20">
      {items.map((it, i) => (
        <li key={i} className="flex gap-2"><span className="mt-[7px] size-1 shrink-0 rounded-full bg-kumo-danger" />{it}</li>
      ))}
    </ul>
  );
}

/** Mock token / secret generator. */
export const randomToken = (prefix = "stk_", len = 40) =>
  prefix + Array.from(crypto.getRandomValues(new Uint8Array(len)), (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");

export const slugify = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
