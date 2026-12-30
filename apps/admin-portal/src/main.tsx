import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { version as appVersion } from "../../../package.json";
import {
  Activity,
  ArrowUpLeft,
  Bell,
  Boxes,
  ChevronDown,
  ChevronLeft,
  CircleHelp,
  CloudUpload,
  CreditCard,
  Database,
  FileText,
  GitBranch,
  Headphones,
  RadioTower,
  SlidersHorizontal,
  LockKeyhole,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  Shield,
  Sun,
  X,
  CheckCircle2,
  Search,
  ExternalLink,
  Plus,
} from "lucide-react";
import "@fontsource/vazirmatn/400.css";
import "@fontsource/vazirmatn/500.css";
import "@fontsource/vazirmatn/600.css";
import "@fontsource/vazirmatn/700.css";
import "../../../packages/design-system/src/tokens.css";
import "../../../packages/design-system/src/index";
import "./style.css";
import { catalog, type Operation, type Field } from "./catalog";
import { VaultPanel } from "./vault-panel";
import { AppearanceControl,useAppearance } from "./appearance";
const icons = {
  notification: Bell,
  gateway: GitBranch,
  files: Database,
  audit: Activity,
  workflow: Boxes,
  payment: CreditCard,
  billing: FileText,
  ticketing: Headphones,
  events: RadioTower,
  configuration: SlidersHorizontal,
  vault: LockKeyhole,
};
type ServiceKey = keyof typeof icons;
const keyList = Object.keys(catalog) as ServiceKey[];
type Session = {
  tenant: string;
  name: string;
  connected: Record<string, { permissions: string[]; expires: number }>;
};
type Tenant = { id: string; label: string; services: string[] };
type State = { tenants: Tenant[]; session: Session | null };
const fa = (n: number) => n.toLocaleString("fa-IR");
const labelMap: Record<string, string> = {
  id: "شناسه",
  code: "کد",
  name: "نام",
  title: "عنوان",
  version: "نسخه",
  product: "محصول",
  environment: "محیط",
  resource: "منبع Imbria",
  kind: "نوع",
  rolloutPercent: "درصد انتشار",
  settingType: "نوع مقدار",
  settingValue: "مقدار تنظیم",
  sourceVersion: "نسخه مبدا",
  reason: "دلیل",
  bucket: "گروه انتشار",
  status: "وضعیت",
  channel: "کانال",
  recipient: "گیرنده",
  createdAt: "تاریخ ایجاد",
  created_at: "تاریخ ایجاد",
  dueAt: "موعد",
  priority: "اولویت",
  amount: "مبلغ",
  price: "مبلغ",
  reference: "مرجع",
  currency: "ارز",
  size: "حجم",
  filename: "فایل",
  contentType: "نوع فایل",
  outcome: "نتیجه",
  severity: "شدت",
  source: "منبع",
  action: "عملیات",
  state: "وضعیت",
  key: "کلید",
  method: "متد",
  upstream: "مقصد",
  enabled: "فعال",
  customerRef: "مشتری",
  entitlement: "وضعیت اشتراک",
  subscriptionId: "شناسه اشتراک",
  entitlementId: "شناسه تخصیص",
  attempts: "تعداد تلاش",
  deliveredAt: "زمان تحویل",
  lastError: "آخرین خطا",
  eventId: "شناسه رویداد",
  eventType: "نوع رویداد",
  type: "نوع",
  endpointKey: "مقصد مجاز",
  mode: "روش دریافت",
  replayCount: "دفعات بازپخش",
  totalAttempts: "کل تلاش‌ها",
  occurredAt: "زمان وقوع",
  publishedAt: "زمان انتشار",
  subjectRef: "مرجع موضوع",
};
const translations: Record<string, string> = {
  queued: "در صف",
  sandbox_delivered: "تحویل آزمایشی",
  sandbox_failed: "ناموفق آزمایشی",
  open: "باز",
  in_progress: "در حال بررسی",
  waiting_customer: "منتظر مشتری",
  resolved: "حل‌شده",
  closed: "بسته",
  active: "فعال",
  completed: "تمام‌شده",
  succeeded: "موفق",
  failed: "ناموفق",
  success: "موفق",
  issued: "صادر شده",
  free: "رایگان",
  payment_pending: "در انتظار پرداخت",
  not_requested: "تخصیص درخواست نشده",
  pending: "در انتظار پردازش",
  leased: "در حال ارسال",
  delivered: "تحویل ثبت شد",
  dead: "نیازمند بررسی",
  pull: "صندوق دریافت",
  flag: "قابلیت",
  setting: "تنظیم",
  dev: "توسعه",
  sandbox: "آزمایشی",
  production: "عملیاتی",
  boolean: "منطقی",
  integer: "عدد صحیح",
  string: "متن",
  string_list: "فهرست متن",
  set: "ثبت نسخه",
  rollback: "بازگشت نسخه",
  missing: "تعریف نشده",
  disabled: "غیرفعال",
  excluded: "مستثنا",
  not_allowlisted: "خارج از فهرست مجاز",
  constraint_mismatch: "شرایط برقرار نیست",
  outside_cohort: "خارج از گروه انتشار",
  configuration_error: "خطای تنظیم",
  release_rollback: "بازگشت انتشار",
  webhook: "وب‌هوک",
  receiver_recovered: "بازیابی گیرنده",
  configuration_restored: "اصلاح پیکربندی",
  operator_reviewed: "بررسی مدیر",
  "subscription.created": "ایجاد اشتراک",
  "subscription.disabled": "غیرفعال‌کردن اشتراک",
  "delivery.replayed": "بازپخش تحویل",
  normal: "عادی",
  high: "زیاد",
  low: "کم",
  urgent: "فوری",
  true: "بله",
  false: "خیر",
};
function route() {
  const v = location.hash.replace(/^#\/?/, "");
  return keyList.includes(v as ServiceKey) ? (v as ServiceKey) : "overview";
}
function display(value: any) {
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") return JSON.stringify(value);
  const s = String(value);
  if (translations[s]) return translations[s];
  if (typeof value === "string" && /^\d{4}-\d\d-\d\dT/.test(s)) {
    const d = new Date(s);
    if (!isNaN(d.getTime()))
      return d.toLocaleString("fa-IR", {
        dateStyle: "short",
        timeStyle: "short",
        hourCycle: "h23",
      });
  }
  return s;
}
function Badge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: string;
}) {
  return React.createElement("wcp-badge", { tone }, children);
}
function Empty({ children }: { children: React.ReactNode }) {
  return React.createElement("wcp-empty", null, children);
}
function Skeleton() {
  return React.createElement("wcp-skeleton");
}
function Alert({
  children,
  tone = "danger",
}: {
  children: React.ReactNode;
  tone?: string;
}) {
  return React.createElement("wcp-alert", { tone }, children);
}
function init(fields: Field[]) {
  return Object.fromEntries(
    fields.map((f) => [
      f.key,
      f.initial === "@uuid"
        ? crypto.randomUUID()
        : f.initial === "@now"
          ? new Date().toISOString()
          : (f.initial ?? ""),
    ]),
  );
}
function useRoute() {
  const [active, setActive] = useState(route);
  useEffect(() => {
    const h = () => setActive(route());
    window.addEventListener("hashchange", h);
    return () => window.removeEventListener("hashchange", h);
  }, []);
  return active;
}
function ConfigurationDeliverySummary({ data }: { data: any }) {
  const states = [
    { key: "pending", label: "در صف", hint: "آماده ارسال یا تلاش مجدد" },
    { key: "leased", label: "در حال ارسال", hint: "رزرو شده توسط پردازشگر" },
    { key: "delivered", label: "تحویل‌شده", hint: "ثبت‌شده در Event Bus" },
    { key: "dead", label: "ناموفق نهایی", hint: "نیازمند بررسی اپراتور" },
  ] as const;
  if (typeof data?.enabled !== "boolean" ||
      !states.every(({key}) => Number.isSafeInteger(data?.counts?.[key]) && data.counts[key]>=0))
    return <Alert>پاسخ وضعیت ارسال نامعتبر است.</Alert>;
  return <section aria-label="خلاصه وضعیت ارسال">
    <Badge tone={data.enabled ? "success" : "neutral"}>
      {data.enabled ? "مسیر ارسال فعال" : "مسیر ارسال غیرفعال"}
    </Badge>
    <p>وضعیت مسیر، به معنی فعال بودن پردازشگر یا تحویل همه رویدادها نیست.</p>
    <div className="stats delivery-stats">
      {states.map(({key,label,hint})=><article key={key} aria-label={label}>
        <span>{label}</span>
        <strong>{fa(data.counts[key])}</strong>
        <small>{hint}</small>
      </article>)}
    </div>
    {data.counts.dead>0&&<Alert>رویدادهای ناموفق نهایی به بررسی نیاز دارند؛ ارسال مجدد خودکار انجام نمی‌شود.</Alert>}
  </section>;
}
function Table({ data }: { data: any }) {
  const [detail, setDetail] = useState<any>();
  const [search, setSearch] = useState("");
  useEffect(() => {
    if (!detail) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDetail(undefined);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [detail]);
  const rows = Array.isArray(data)
    ? data
    : Array.isArray(data?.items)
      ? data.items
      : Array.isArray(data?.events)
        ? data.events
        : Array.isArray(data?.jobs)
          ? data.jobs
          : Array.isArray(data?.rows)
            ? data.rows
            : data && typeof data === "object"
              ? [data]
              : [];
  const filtered = rows.filter((x: any) =>
    JSON.stringify(x).toLowerCase().includes(search.toLowerCase()),
  );
  const columns = useMemo(() => {
    const keys = Array.from(
      new Set(rows.flatMap((r: any) => Object.keys(r ?? {}))),
    ) as string[];
    return [
      ...keys.filter((k) => k !== "id" && labelMap[k]),
      ...keys.filter((k) => k !== "id" && !labelMap[k]),
      ...(keys.includes("id") ? ["id"] : []),
    ].slice(0, 7);
  }, [data]);
  if (!rows.length)
    return (
      <Empty>برای شروع یک رکورد ایجاد کنید یا فیلترها را تغییر دهید.</Empty>
    );
  return (
    <>
      <div className="table-tools">
        <label className="search">
          <Search size={16} />
          <input
            aria-label="جست‌وجوی جدول"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جست‌وجو در نتایج"
          />
        </label>
        <span>{fa(filtered.length)} مورد</span>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {columns.map((k) => (
                <th key={k}>{labelMap[k] ?? k}</th>
              ))}
              <th>جزئیات</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r: any, i: number) => (
              <tr key={r?.id ?? i}>
                {columns.map((k) => (
                  <td
                    key={k}
                    className={k === "id" ? "mono" : ""}
                    title={k === "settingValue" && typeof r?.[k] === "string" ? r[k] : display(r?.[k])}
                  >
                    {["status", "state", "outcome", "priority", "enabled"].includes(
                      k,
                    ) ? (
                      <Badge
                        tone={
                          [
                            "succeeded",
                            "success",
                            "active",
                            "resolved",
                            "true",
                            "sandbox_delivered",
                            "delivered",
                          ].includes(String(r[k]))
                            ? "success"
                            : [
                                  "failed",
                                  "sandbox_failed",
                                  "urgent",
                                  "denied",
                                  "dead",
                                ].includes(String(r[k]))
                              ? "danger"
                              : "warning"
                        }
                      >
                        {display(r[k])}
                      </Badge>
                    ) : (
                      k === "settingValue" && typeof r?.[k] === "string" ? r[k] : display(r?.[k])
                    )}
                  </td>
                ))}
                <td>
                  <button
                    className="icon-btn"
                    aria-label="نمایش جزئیات"
                    onClick={() => setDetail(r)}
                  >
                    <ArrowUpLeft size={17} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {detail && (
        <div className="overlay" onClick={() => setDetail(undefined)}>
          <section
            role="dialog"
            aria-modal="true"
            aria-label="جزئیات رکورد"
            className="drawer"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="drawer-head">
              <h2>جزئیات رکورد</h2>
              <button
                className="icon-btn"
                onClick={() => setDetail(undefined)}
                aria-label="بستن جزئیات"
              >
                <X />
              </button>
            </div>
            <pre dir="ltr">{JSON.stringify(detail, null, 2)}</pre>
          </section>
        </div>
      )}
    </>
  );
}
async function fileBody(file: File) {
  if (file.size > 256 * 1024)
    throw Error("فایل باید کمتر از ۲۵۶ کیلوبایت باشد.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return {
    filename: file.name.normalize("NFC"),
    contentType: file.type || "application/octet-stream",
    base64: btoa(binary),
  };
}
function OperationPanel({
  service,
  operation,
  refresh,
  onComplete,
}: {
  service: ServiceKey;
  operation: Operation;
  refresh: number;
  onComplete: () => void;
}) {
  const [values, setValues] = useState(init(operation.fields));
  const [file, setFile] = useState<File | null>(null);
  const [data, setData] = useState<any>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pageParams, setPageParams] = useState<Record<string, string>>({});
  const generation = useRef(0);
  const auto = operation.method === "GET" && !operation.fields.length;
  useEffect(() => {
    generation.current++;
    setValues(init(operation.fields));
    setFile(null);
    setData(undefined);
    setError("");
    setSuccess(false);
    setConfirm(false);
    setPageParams({});
    setBusy(false);
    if (auto) void run(init(operation.fields));
    return () => {
      generation.current++;
    };
  }, [service, operation, refresh]);
  async function run(v = values, cursor: Record<string, string> = {}) {
    const thisRun = ++generation.current;
    setBusy(true);
    setError("");
    setSuccess(false);
    try {
      let path = operation.path === "/" ? "" : operation.path;
      const body: Record<string, unknown> = {};
      const params = new URLSearchParams(cursor);
      setPageParams(cursor);
      for (const field of operation.fields) {
        const value = v[field.key] ?? "";
        if (field.type === "file") {
          if (!file) throw Error("فایل را انتخاب کنید.");
          Object.assign(body, await fileBody(file));
          continue;
        }
        if (field.path) {
          if (!/^[A-Za-z0-9._~-]{1,160}$/.test(value))
            throw Error("شناسه یا نسخه معتبر وارد کنید.");
          path = path.replace("{" + field.key + "}", encodeURIComponent(value));
          continue;
        }
        if (value === "" && field.optional) continue;
        if (value === "") throw Error(field.label + " الزامی است.");
        const cast =
          field.type === "number"
            ? Number(value)
            : field.type === "json"
              ? JSON.parse(value)
              : field.type === "boolean"
                ? value === "true"
                : value;
        if (operation.method === "GET" || operation.method === "DELETE")
          params.set(field.key, String(cast));
        else body[field.key] = cast;
      }
      const r = await fetch(
        "/bff/api/" + service + path + (params.size ? "?" + params : ""),
        {
          method: operation.method,
          headers:
            operation.method === "GET" || operation.method === "DELETE"
              ? {}
              : { "content-type": "application/json" },
          body:
            operation.method === "GET" || operation.method === "DELETE"
              ? undefined
              : JSON.stringify(body),
        },
      );
      if (thisRun !== generation.current) return;
      if (!r.ok) {
        const result = await r.json().catch(() => ({}));
        if (r.status === 401)
          throw Error("نشست سرویس منقضی شده. دوباره متصل شوید.");
        if (r.status === 403)
          throw Error("دسترسی لازم برای این عملیات را ندارید.");
        throw Error(
          "خطای " + fa(r.status) + "؛ " + (result.title || "درخواست انجام نشد"),
        );
      }
      if (operation.download) {
        const url = URL.createObjectURL(await r.blob());
        const a = document.createElement("a");
        a.href = url;
        const raw = r.headers
          .get("content-disposition")
          ?.match(/filename\*=UTF-8''([^;]+)$/)?.[1];
        let filename = "download";
        if (raw) {
          try {
            filename =
              decodeURIComponent(raw)
                .replace(/[\\/\x00-\x1f]/g, "_")
                .slice(0, 128) || "download";
          } catch {}
        }
        a.download = filename;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      } else if (r.status !== 204) {
        setData(await r.json());
      } else setData(undefined);
      if (operation.method !== "GET" || operation.download) {
        setSuccess(true);
        onComplete();
      }
    } catch (e) {
      if (thisRun === generation.current)
        setError(e instanceof Error ? e.message : "درخواست انجام نشد.");
    } finally {
      if (thisRun === generation.current) setBusy(false);
    }
  }
  const nextPage: Record<string, string> | undefined =
    operation.method !== "GET" || !data
      ? undefined
      : data.nextCursor
        ? {
            [service === "audit" ? "cursor" : "after"]: String(data.nextCursor),
          }
        : data.nextOffset !== undefined && data.nextOffset !== null
          ? { offset: String(data.nextOffset) }
          : data.next && typeof data.next === "object"
            ? Object.fromEntries(
                Object.entries(data.next).map(([k, v]) => [k, String(v)]),
              )
            : service === "files" && data.items?.length === data.limit
              ? { offset: String(data.offset + data.limit) }
              : service === "notification" &&
                  operation.path === "/messages" &&
                  Array.isArray(data) &&
                  data.length >= 30
                ? { before: data.at(-1).createdAt, beforeId: data.at(-1).id }
                : undefined;
  return (
    <section className="workspace-card">
      <div className="section-heading">
        <div>
          <h2>{operation.title}</h2>
          <p>
            {operation.description ||
              "اطلاعات از سرویس مستقل و با دسترسی سازمان شما دریافت می‌شود."}
          </p>
        </div>
        <span className="method">{operation.method}</span>
      </div>
      {operation.fields.length > 0 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (operation.danger && !confirm) {
              setConfirm(true);
              return;
            }
            void run();
          }}
        >
          <div className="fields">
            {operation.fields.map((field) => (
              <label
                key={field.key}
                className={
                  field.type === "json" ||
                  field.type === "textarea" ||
                  field.type === "file"
                    ? "wide"
                    : ""
                }
              >
                <span>
                  {field.label}
                  {field.optional ? " (اختیاری)" : ""}
                </span>
                {field.type === "file" ? (
                  <input
                    type="file"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                    required
                  />
                ) : field.type === "select" || field.type === "boolean" ? (
                  <select
                    aria-label={field.label + (field.optional ? " (اختیاری)" : "")}
                    value={values[field.key] ?? ""}
                    onChange={(e) =>
                      setValues({ ...values, [field.key]: e.target.value })
                    }
                  >
                    {field.choices?.map((c) => (
                      <option key={c} value={c}>
                        {translations[c] ?? c}
                      </option>
                    ))}
                  </select>
                ) : field.type === "json" || field.type === "textarea" ? (
                  <textarea
                    rows={field.type === "json" ? 5 : 3}
                    dir={field.type === "json" ? "ltr" : "auto"}
                    required={!field.optional}
                    value={values[field.key] ?? ""}
                    onChange={(e) =>
                      setValues({ ...values, [field.key]: e.target.value })
                    }
                  />
                ) : (
                  <input
                    type={field.type === "number" ? "number" : "text"}
                    dir={field.path || field.type === "number" ? "ltr" : "auto"}
                    value={values[field.key] ?? ""}
                    required={!field.optional}
                    onChange={(e) =>
                      setValues({ ...values, [field.key]: e.target.value })
                    }
                  />
                )}
              </label>
            ))}
          </div>
          {confirm && (
            <Alert>
              این عملیات قابل بازگشت نیست. برای تأیید دوباره دکمه را بزنید.
            </Alert>
          )}
          <button
            type="submit"
            disabled={busy}
            className={operation.danger ? "danger-btn" : "primary-btn"}
          >
            {busy
              ? "در حال اجرا..."
              : confirm
                ? "تأیید نهایی"
                : operation.download
                  ? "دانلود"
                  : operation.method === "GET"
                    ? "نمایش"
                    : "ثبت درخواست"}
          </button>
        </form>
      )}
      {!operation.fields.length && !auto && (
        <button
          className="primary-btn"
          disabled={busy}
          onClick={() => void run()}
        >
          {busy ? "در حال اجرا..." : "اجرا"}
        </button>
      )}
      {error && <Alert>{error}</Alert>}
      {success && <Alert tone="success">عملیات با موفقیت انجام شد.</Alert>}
      {busy && (
        <div className="skeletons">
          <Skeleton />
          <Skeleton />
          <Skeleton />
        </div>
      )}
      {!busy &&
        data !== undefined &&
        (operation.method === "GET" ? (
          <>
            {service === "configuration" && operation.path.endsWith("/change-deliveries") ? <ConfigurationDeliverySummary data={data} /> : <Table data={data} />}
            {(nextPage || Object.keys(pageParams).length > 0) && (
              <div className="pagination">
                <button
                  className="secondary-btn"
                  disabled={!Object.keys(pageParams).length || busy}
                  onClick={() => void run(values, {})}
                >
                  صفحه اول
                </button>
                <button
                  className="secondary-btn"
                  disabled={!nextPage || busy}
                  onClick={() => nextPage && void run(values, nextPage)}
                >
                  صفحه بعد
                </button>
              </div>
            )}
          </>
        ) : (
          <details open>
            <summary>پاسخ سرویس</summary>
            <pre dir="ltr">{JSON.stringify(data, null, 2)}</pre>
          </details>
        ))}
    </section>
  );
}
function App() {
  const active = useRoute();
  const [state, setState] = useState<State>();
  const [error, setError] = useState("");
  const [tenant, setTenant] = useState("");
  const [mobile, setMobile] = useState(false);
  const [small, setSmall] = useState(
    () => matchMedia("(max-width: 850px)").matches,
  );
  useEffect(() => {
    const q = matchMedia("(max-width: 850px)");
    const update = () => {
      setSmall(q.matches);
      if (!q.matches) setMobile(false);
    };
    q.addEventListener("change", update);
    return () => q.removeEventListener("change", update);
  }, []);
  const appearance = useAppearance();
  const theme = appearance.appearance.theme;
  const [selected, setSelected] = useState(0);
  const [action, setAction] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [clock, setClock] = useState(Date.now());
  useEffect(() => {
    const tick = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);
  const reload = () =>
    fetch("/bff/session", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const v = (await r.json()) as State;
        setState(v);
        setTenant(v.session?.tenant ?? v.tenants[0]?.id ?? "");
      })
      .catch(() => setError("ارتباط با پنل برقرار نشد."));
  useEffect(() => {
    void reload();
    if (new URLSearchParams(location.search).has("error")) {
      setError("ورود کامل نشد. دوباره تلاش کنید.");
      history.replaceState(null, "", location.pathname + location.hash);
    }
  }, []);
  useEffect(() => {
    setSelected(0);
    setAction(false);
    setMobile(false);
  }, [active]);
  const session = state?.session;
  const tenantInfo = state?.tenants.find((t) => t.id === tenant);
  const connected = (k: string) =>
    session?.tenant === tenant && session.connected[k]?.expires * 1000 > clock;
  const available = (k: string) => tenantInfo?.services.includes(k);
  const connect = (k: string) =>
    "/bff/connect/" + encodeURIComponent(tenant) + "/" + k;
  const count = keyList.filter(connected).length;
  async function logout() {
    await fetch("/bff/logout", { method: "POST" });
    location.hash = "/overview";
    await reload();
  }
  const service = active === "overview" ? null : catalog[active];
  const serviceAccess =
    active === "overview" ? undefined : session?.connected[active];
  const authorized = (op: Operation) =>
    serviceAccess?.permissions.includes(op.permission);
  const ops = service
    ? (action ? service.actions : service.views).filter(authorized)
    : [];
  const operation = ops[Math.min(selected, ops.length - 1)];
  return (
    <div className="app-shell">
      <aside
        inert={small && !mobile}
        className={"sidebar " + (mobile ? "mobile-open" : "")}
      >
        <div className="brand">
          <div className="brand-mark">
            <Boxes size={25} />
          </div>
          <div>
            <strong>CorePlatform</strong>
            <small>پلتفرم زیرساخت مشترک</small>
          </div>
        </div>
        <div className="sidebar-label">فضای کاری</div>
        <a
          className={"nav " + (active === "overview" ? "active" : "")}
          href="#/overview"
          aria-current={active === "overview" ? "page" : undefined}
        >
          <LayoutDashboard size={20} /> نمای کلی
        </a>
        <div className="sidebar-label">زیرساخت محصولات</div>
        {keyList.slice(0, 6).map((k) => {
          const Icon = icons[k];
          return (
            <a
              key={k}
              href={"#/" + k}
              aria-current={active === k ? "page" : undefined}
              className={"nav " + (active === k ? "active" : "")}
            >
              <Icon size={20} />
              {catalog[k].name}
              {connected(k) && <i className="nav-dot" />}
            </a>
          );
        })}
        <div className="sidebar-label">قابلیت‌های کسب‌وکار</div>
        {keyList.slice(6).map((k) => {
          const Icon = icons[k];
          return (
            <a
              key={k}
              href={"#/" + k}
              aria-current={active === k ? "page" : undefined}
              className={"nav " + (active === k ? "active" : "")}
            >
              <Icon size={20} />
              {catalog[k].name}
              {connected(k) && <i className="nav-dot" />}
            </a>
          );
        })}
        <div className="sidebar-footer">
          <div className="health-dot" />
          <div>
            <strong>Imbria SSO</strong>
            <small>هویت و دسترسی مرکزی</small>
          </div>
        </div>
      </aside>
      {mobile && (
        <button
          className="backdrop"
          onClick={() => setMobile(false)}
          aria-label="بستن منو"
        />
      )}
      <main>
        <header>
          <div className="breadcrumbs">
            <button
              className="icon-btn menu-btn"
              aria-label="باز کردن منو"
              aria-expanded={mobile}
              onClick={() => setMobile(true)}
            >
              <Menu />
            </button>
            <span>مدیریت پلتفرم</span>
            <ChevronLeft size={15} />
            <strong>{service?.name ?? "نمای کلی"}</strong>
          </div>
          <div className="header-actions">
            <label className="tenant-select">
              <Shield size={17} />
              <select
                aria-label="سازمان"
                value={tenant}
                onChange={(e) => {
                  setTenant(e.target.value);
                  setAction(false);
                  setSelected(0);
                }}
              >
                {state?.tenants.map((t) => (
                  <option value={t.id} key={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} />
            </label>
            <button
              className="icon-btn"
              aria-label="تغییر پوسته"
              onClick={() => appearance.setTheme(theme === "dark" ? "light" : "dark")}
            >
              {theme === "dark" ? <Sun size={20} /> : <Moon size={20} />}
            </button>
            <AppearanceControl settings={appearance}/>
            {session && (
              <button
                className="icon-btn"
                aria-label="خروج از پنل"
                onClick={() => void logout()}
              >
                <LogOut size={20} />
              </button>
            )}
            <span className="avatar" title={session?.name ?? "مهمان"}>
              {session?.name?.slice(0, 1) ?? "W"}
            </span>
          </div>
        </header>
        <div className="main-content">
          {error && <Alert>{error}</Alert>}
          {!state && !error ? (
            <div className="skeletons">
              <Skeleton />
              <Skeleton />
              <Skeleton />
            </div>
          ) : active === "overview" ? (
            <>
              <div className="hero">
                <div className="eyebrow">
                  <span className="live-dot" /> پلتفرم توسعه سازمانی
                </div>
                <h1>
                  {session
                    ? `خوش آمدید، ${session.name}`
                    : "زیرساخت یکپارچه، مدیریت مستقل"}
                </h1>
                <p>
                  سرویس‌های مشترک شرکت را از یک پنل کنترل کنید. هویت و دسترسی هر
                  سرویس به‌صورت مستقل توسط Imbria تأیید می‌شود.
                </p>
                <div className="hero-actions">
                  {!session && tenantInfo?.services[0] && (
                    <a
                      className="primary-btn"
                      href={connect(tenantInfo.services[0])}
                    >
                      ورود با Imbria <ArrowUpLeft size={18} />
                    </a>
                  )}
                  <Badge tone="warning">محیط آزمایشی</Badge>
                </div>
              </div>
              <div className="stats">
                <article>
                  <span>سرویس‌های پلتفرم</span>
                  <strong>{fa(keyList.length)}</strong>
                  <small>قابلیت مستقل</small>
                </article>
                <article>
                  <span>متصل در نشست شما</span>
                  <strong>{fa(count)}</strong>
                  <small>توکن مجزا برای هر سرویس</small>
                </article>
                <article>
                  <span>سازمان انتخاب‌شده</span>
                  <strong className="stat-text">
                    {tenantInfo?.label ?? "—"}
                  </strong>
                  <small>جداسازی داده‌ها</small>
                </article>
              </div>
              <div className="section-heading">
                <div>
                  <h2>سرویس‌ها</h2>
                  <p>برای مشاهده و مدیریت، یک سرویس را انتخاب کنید.</p>
                </div>
                <button className="secondary-btn" onClick={() => void reload()}>
                  <RefreshCw size={17} /> به‌روزرسانی
                </button>
              </div>
              <div className="service-grid">
                {keyList.map((k) => {
                  const Icon = icons[k],
                    s = catalog[k];
                  return (
                    <a
                      className={
                        "service-card " + (!available(k) ? "unavailable" : "")
                      }
                      key={k}
                      href={"#/" + k}
                    >
                      <div className="card-top">
                        <div className="service-icon">
                          <Icon size={25} />
                        </div>
                        <Badge tone={connected(k) ? "success" : "neutral"}>
                          {connected(k)
                            ? "متصل"
                            : available(k)
                              ? "نیاز به اتصال"
                              : "پیکربندی نشده"}
                        </Badge>
                      </div>
                      <h3>{s.name}</h3>
                      <span dir="ltr" className="english">
                        {s.en}
                      </span>
                      <p>{s.description}</p>
                      <div className="card-link">
                        مدیریت سرویس <ArrowUpLeft size={16} />
                      </div>
                    </a>
                  );
                })}
              </div>
            </>
          ) : (
            service && (
              <>
                <div className="section-heading service-title">
                  <div>
                    <span className="eyebrow" dir="ltr">
                      {service.en}
                    </span>
                    <h1>{service.name}</h1>
                    <p>{service.description}</p>
                  </div>
                  <Badge tone={connected(active) ? "success" : "neutral"}>
                    {connected(active) ? "متصل به Imbria" : "نیاز به اتصال"}
                  </Badge>
                </div>
                {!connected(active) ? (
                  <div className="workspace-card connect-card">
                    <Shield size={38} />
                    <h2>دسترسی مستقل به سرویس</h2>
                    <p>
                      توکن این سرویس با توکن سرویس‌های دیگر متفاوت است. اگر در
                      همین سازمان ورود کرده‌اید، SSO بدون ورود دوباره شما را
                      متصل می‌کند.
                    </p>
                    {available(active) ? (
                      <a className="primary-btn" href={connect(active)}>
                        اتصال با Imbria <ExternalLink size={17} />
                      </a>
                    ) : (
                      <Alert>
                        این سرویس برای سازمان انتخاب‌شده پیکربندی نشده است.
                      </Alert>
                    )}
                  </div>
                ) : active === "vault" ? (
                  <VaultPanel key={tenant} scopeKey={tenant+"|"+serviceAccess?.expires} allowed={serviceAccess?.permissions.includes("vault.metadata")===true}/>
                ) : (
                  <>
                    <div className="tabs">
                      <button
                        className={!action ? "active" : ""}
                        onClick={() => {
                          setAction(false);
                          setSelected(0);
                        }}
                      >
                        نمایش و جست‌وجو
                      </button>
                      <button
                        className={action ? "active" : ""}
                        onClick={() => {
                          setAction(true);
                          setSelected(0);
                        }}
                      >
                        <Plus size={16} /> عملیات
                      </button>
                      <button
                        className="refresh"
                        aria-label="به‌روزرسانی"
                        onClick={() => setRefresh((x) => x + 1)}
                      >
                        <RefreshCw size={17} />
                      </button>
                    </div>
                    {ops.length ? (
                      <>
                        <div className="operations">
                          {ops.map((o, i) => (
                            <button
                              key={o.title}
                              className={operation === o ? "selected" : ""}
                              onClick={() => setSelected(i)}
                            >
                              {o.title}
                            </button>
                          ))}
                        </div>
                        {operation && (
                          <OperationPanel
                            key={active + operation.title + tenant}
                            service={active as ServiceKey}
                            operation={operation}
                            refresh={refresh}
                            onComplete={() => {}}
                          />
                        )}
                      </>
                    ) : (
                      <Empty>برای این بخش دسترسی ثبت نشده است.</Empty>
                    )}
                  </>
                )}
              </>
            )
          )}
        </div>
        <footer>
          CorePlatform · اتصال امن به Imbria{" "}
          <span>نسخه {appVersion.replace(/[0-9]/g, digit => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)])} · محیط آزمایشی</span>
        </footer>
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
