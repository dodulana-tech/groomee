"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export type DeskEnquiry = {
  id: string;
  ref: string;
  stage: "TAPPED" | "NEW" | "REPLIED" | "QUOTED" | "BOOKED" | "LOST";
  stageLabel: string;
  source: string;
  service: string | null;
  area: string | null;
  city: string | null;
  details: string | null;
  channel: string | null;
  isAi: boolean;
  name: string | null;
  phone: string | null;
  quotedAmount: number | null;
  lostReason: string | null;
  assignedTo: string | null;
  createdAt: string;
  messagedAt: string | null;
  firstReplyAt: string | null;
  booking: { id: string; reference: string; paid: boolean; status: string; total: number } | null;
  notes: { id: string; text: string; kind: string; by: string; at: string }[];
};

const SLA_MINS = 15;
const naira = (n: number) => "₦" + Math.round(n).toLocaleString("en-NG");
const digits = (p: string) => p.replace(/\D/g, "");

function ago(iso: string) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

const STAGE_TONE: Record<DeskEnquiry["stage"], string> = {
  TAPPED: "bg-gray-100 text-gray-600",
  NEW: "bg-amber-100 text-amber-800",
  REPLIED: "bg-sky-100 text-sky-800",
  QUOTED: "bg-violet-100 text-violet-800",
  BOOKED: "bg-green-100 text-green-800",
  LOST: "bg-gray-100 text-gray-500",
};

async function act(id: string, body: Record<string, unknown>) {
  const res = await fetch(`/api/admin/demand/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok || !d.success) throw new Error(d.error ?? "Couldn't save. Try again.");
}

function Card({ e, canAct, lostReasons }: { e: DeskEnquiry; canAct: boolean; lostReasons: string[] }) {
  const router = useRouter();
  const [mode, setMode] = useState<null | "messaged" | "quote" | "lost" | "note" | "link">(null);
  const [phone, setPhone] = useState(e.phone ?? "");
  const [name, setName] = useState(e.name ?? "");
  const [amount, setAmount] = useState(e.quotedAmount ? String(e.quotedAmount) : "");
  const [reason, setReason] = useState(lostReasons[0]);
  const [other, setOther] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const overdue = e.stage === "NEW" && !e.firstReplyAt && e.messagedAt && Date.now() - new Date(e.messagedAt).getTime() > SLA_MINS * 60000;

  async function run(body: Record<string, unknown>) {
    setBusy(true);
    setErr("");
    try {
      await act(e.id, body);
      setMode(null);
      router.refresh();
    } catch (x: any) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  }

  const btn = "rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:border-gray-300 disabled:opacity-50";
  const primary = "rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50";
  const input = "rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm";
  const bookHref = `/admin/bookings/new?enquiry=${e.id}`;

  return (
    <div className={`rounded-2xl border bg-white p-4 shadow-sm ${overdue ? "border-red-300 ring-1 ring-red-200" : "border-gray-100"}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-bold text-gray-900">{e.ref}</span>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STAGE_TONE[e.stage]}`}>{e.stageLabel}</span>
            {overdue && <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700">Reply now</span>}
            {e.isAi && <span className="rounded-full bg-fuchsia-100 px-2 py-0.5 text-[11px] font-semibold text-fuchsia-800">From AI</span>}
            {e.source === "manual" && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-600">Logged by hand</span>}
          </div>
          <p className="mt-1 text-sm font-semibold text-gray-900">
            {[e.service ?? "Service not chosen", e.area ?? (e.city ? e.city[0].toUpperCase() + e.city.slice(1) : null)].filter(Boolean).join(" · ")}
          </p>
          {e.details && <p className="mt-0.5 text-sm text-gray-600">{e.details}</p>}
          <p className="mt-1 text-xs text-gray-400">
            Tapped {ago(e.createdAt)}
            {e.messagedAt && ` · chat ${ago(e.messagedAt)}`}
            {e.channel && ` · via ${e.channel}`}
            {e.assignedTo && ` · ${e.assignedTo} has it`}
          </p>
        </div>
        <div className="text-right">
          {e.phone ? (
            <>
              <p className="text-sm font-semibold text-gray-900">{e.name ?? "Customer"}</p>
              <a href={`https://wa.me/${digits(e.phone)}`} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-green-700 hover:underline">
                {e.phone} ↗
              </a>
            </>
          ) : (
            <p className="text-xs text-gray-400">No chat matched yet</p>
          )}
          {e.quotedAmount && <p className="mt-1 text-xs text-gray-500">Quoted {naira(e.quotedAmount)}</p>}
          {e.booking && (
            <Link href={`/admin/bookings/${e.booking.id}`} className="mt-1 block text-xs font-semibold text-brand-deep hover:underline">
              {e.booking.reference} · {e.booking.paid ? `paid ${naira(e.booking.total)}` : "awaiting payment"}
            </Link>
          )}
          {e.lostReason && <p className="mt-1 text-xs text-gray-500">Lost: {e.lostReason}</p>}
        </div>
      </div>

      {canAct && (
        <div className="mt-3 flex flex-wrap gap-2">
          {e.stage === "TAPPED" && <button className={primary} onClick={() => setMode("messaged")}>Chat received</button>}
          {e.stage === "NEW" && <button className={primary} disabled={busy} onClick={() => run({ action: "replied" })}>I&apos;ve replied</button>}
          {["NEW", "REPLIED", "QUOTED"].includes(e.stage) && (
            <button className={btn} onClick={() => setMode("quote")}>{e.stage === "QUOTED" ? "Change quote" : "Sent a price"}</button>
          )}
          {["NEW", "REPLIED", "QUOTED"].includes(e.stage) && <Link className={e.stage === "QUOTED" ? primary : btn} href={bookHref}>Create booking</Link>}
          {["REPLIED", "QUOTED"].includes(e.stage) && <button className={btn} onClick={() => setMode("link")}>Link existing booking</button>}
          {!["BOOKED", "LOST"].includes(e.stage) && <button className={btn} onClick={() => setMode("lost")}>Lost</button>}
          {e.stage === "LOST" && <button className={btn} disabled={busy} onClick={() => run({ action: "reopen" })}>Reopen</button>}
          {!e.assignedTo && e.stage !== "TAPPED" && <button className={btn} disabled={busy} onClick={() => run({ action: "assign" })}>Take it</button>}
          <button className={btn} onClick={() => setMode("note")}>Add note</button>
        </div>
      )}

      {mode === "messaged" && (
        <form className="mt-3 flex flex-wrap items-center gap-2" onSubmit={(x) => { x.preventDefault(); run({ action: "messaged", phone, name: name || undefined }); }}>
          <input className={input} placeholder="WhatsApp number" value={phone} onChange={(x) => setPhone(x.target.value)} inputMode="tel" autoFocus />
          <input className={input} placeholder="Name (optional)" value={name} onChange={(x) => setName(x.target.value)} />
          <button className={primary} disabled={busy}>Save</button>
          <button type="button" className={btn} onClick={() => setMode(null)}>Cancel</button>
        </form>
      )}
      {mode === "quote" && (
        <form className="mt-3 flex flex-wrap items-center gap-2" onSubmit={(x) => { x.preventDefault(); run({ action: "quoted", amount: Number(amount.replace(/\D/g, "")) }); }}>
          <input className={input} placeholder="Total quoted (₦)" value={amount} onChange={(x) => setAmount(x.target.value)} inputMode="numeric" autoFocus />
          <button className={primary} disabled={busy || !Number(amount.replace(/\D/g, ""))}>Save quote</button>
          <button type="button" className={btn} onClick={() => setMode(null)}>Cancel</button>
        </form>
      )}
      {mode === "lost" && (
        <form className="mt-3 flex flex-wrap items-center gap-2" onSubmit={(x) => { x.preventDefault(); run({ action: "lost", reason: reason === "Other" ? other : reason }); }}>
          <select className={input} value={reason} onChange={(x) => setReason(x.target.value)}>
            {[...lostReasons, "Other"].map((r) => <option key={r}>{r}</option>)}
          </select>
          {reason === "Other" && <input className={input} placeholder="What happened?" value={other} onChange={(x) => setOther(x.target.value)} />}
          <button className={primary} disabled={busy || (reason === "Other" && other.trim().length < 4)}>Mark lost</button>
          <button type="button" className={btn} onClick={() => setMode(null)}>Cancel</button>
        </form>
      )}
      {mode === "link" && (
        <form className="mt-3 flex flex-wrap items-center gap-2" onSubmit={(x) => { x.preventDefault(); run({ action: "link", reference: text }); }}>
          <input className={input} placeholder="Booking reference" value={text} onChange={(x) => setText(x.target.value)} autoFocus />
          <button className={primary} disabled={busy || text.trim().length < 3}>Link</button>
          <button type="button" className={btn} onClick={() => setMode(null)}>Cancel</button>
        </form>
      )}
      {mode === "note" && (
        <form className="mt-3 flex flex-wrap items-center gap-2" onSubmit={(x) => { x.preventDefault(); run({ action: "note", text }); }}>
          <input className={`${input} min-w-[16rem] flex-1`} placeholder="e.g. Wants Saturday, sending pro photos" value={text} onChange={(x) => setText(x.target.value)} autoFocus />
          <button className={primary} disabled={busy || !text.trim()}>Save note</button>
          <button type="button" className={btn} onClick={() => setMode(null)}>Cancel</button>
        </form>
      )}
      {err && <p className="mt-2 text-xs font-medium text-red-600">{err}</p>}

      {e.notes.length > 0 && (
        <ul className="mt-3 space-y-1 border-t border-gray-50 pt-2">
          {e.notes.map((n) => (
            <li key={n.id} className="text-xs text-gray-500">
              <span className="text-gray-700">{n.text}</span> · {n.by}, {ago(n.at)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function RefLookup() {
  const router = useRouter();
  const [ref, setRef] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function go(x: React.FormEvent) {
    x.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const res = await fetch(`/api/admin/demand?ref=${encodeURIComponent(ref)}`);
      const d = await res.json();
      if (!d.success) throw new Error(d.error);
      router.push(`/admin/demand?q=${encodeURIComponent(d.data.ref)}`);
    } catch (e: any) {
      setErr(e.message ?? "Not found.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={go} className="flex flex-wrap items-center gap-2">
      <input value={ref} onChange={(x) => setRef(x.target.value)} placeholder="Ref from the chat, e.g. G-7K2Q" className="w-60 rounded-lg border border-gray-200 px-3 py-2 font-mono text-sm uppercase" />
      <button disabled={busy || ref.trim().length < 4} className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Find</button>
      {err && <span className="text-xs font-medium text-red-600">{err}</span>}
    </form>
  );
}

function LogEnquiry({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const [f, setF] = useState({ phone: "", name: "", service: "", area: "", details: "", channel: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(x: React.FormEvent) {
    x.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/admin/demand", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
      const d = await res.json();
      if (!d.success) throw new Error(d.error);
      onDone();
      router.push(`/admin/demand?q=${encodeURIComponent(d.data.ref)}`);
    } catch (e: any) {
      setErr(e.message ?? "Couldn't save.");
    } finally {
      setBusy(false);
    }
  }
  const input = "rounded-lg border border-gray-200 px-3 py-2 text-sm";
  return (
    <form onSubmit={save} className="mt-3 grid gap-2 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:grid-cols-3">
      <input className={input} placeholder="WhatsApp number *" value={f.phone} onChange={(x) => setF({ ...f, phone: x.target.value })} inputMode="tel" required />
      <input className={input} placeholder="Name" value={f.name} onChange={(x) => setF({ ...f, name: x.target.value })} />
      <input className={input} placeholder="Service, e.g. Knotless braids" value={f.service} onChange={(x) => setF({ ...f, service: x.target.value })} />
      <input className={input} placeholder="Area, e.g. Gwarinpa" value={f.area} onChange={(x) => setF({ ...f, area: x.target.value })} />
      <select className={input} value={f.channel} onChange={(x) => setF({ ...f, channel: x.target.value })}>
        <option value="">How did they find us?</option>
        <option value="instagram">Instagram</option>
        <option value="tiktok">TikTok</option>
        <option value="referral">Friend / referral</option>
        <option value="returning">Returning customer</option>
        <option value="google">Google</option>
        <option value="chatgpt">ChatGPT / AI</option>
        <option value="other">Other</option>
      </select>
      <input className={input} placeholder="Details (date, people, style)" value={f.details} onChange={(x) => setF({ ...f, details: x.target.value })} />
      <div className="flex items-center gap-2 sm:col-span-3">
        <button disabled={busy} className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Save enquiry</button>
        <button type="button" onClick={onDone} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700">Cancel</button>
        {err && <span className="text-xs font-medium text-red-600">{err}</span>}
      </div>
    </form>
  );
}

export default function DemandDesk({
  enquiries,
  canAct,
  tabs,
  activeTab,
  query,
  lostReasons,
}: {
  enquiries: DeskEnquiry[];
  canAct: boolean;
  tabs: { key: string; label: string; count: number; href: string }[];
  activeTab: string | null;
  query: string;
  lostReasons: string[];
  days: number;
}) {
  const [logging, setLogging] = useState(false);
  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <RefLookup />
        {canAct && !logging && (
          <button onClick={() => setLogging(true)} className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700">
            + Log a chat without a ref
          </button>
        )}
      </div>
      {logging && <LogEnquiry onDone={() => setLogging(false)} />}

      <nav className="mt-4 flex flex-wrap gap-2">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={t.href}
            className={`rounded-full px-3 py-1.5 text-sm font-semibold ${t.key === activeTab ? "bg-gray-900 text-white" : "bg-white text-gray-600 border border-gray-200"}`}
          >
            {t.label} <span className="ml-1 opacity-60">{t.count}</span>
          </Link>
        ))}
        {query && <span className="rounded-full bg-amber-50 px-3 py-1.5 text-sm text-amber-800">Search: {query}</span>}
      </nav>

      <div className="mt-4 space-y-3">
        {enquiries.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center text-sm text-gray-400">
            {query ? "Nothing matches that search." : "Nothing here right now."}
          </p>
        ) : (
          enquiries.map((e) => <Card key={e.id} e={e} canAct={canAct} lostReasons={lostReasons} />)
        )}
      </div>
    </section>
  );
}
