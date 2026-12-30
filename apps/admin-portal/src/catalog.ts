export type Field = {
  key: string;
  label: string;
  type?: "text" | "number" | "textarea" | "json" | "select" | "boolean" | "file" | "date";
  initial?: string;
  choices?: string[];
  optional?: boolean;
  path?: boolean;
};
export type Operation = {
  title: string;
  description: string;
  method: "GET" | "POST" | "PATCH" | "DELETE";
  path: string;
  permission: string;
  fields: Field[];
  danger?: boolean;
  download?: boolean;
};
export type Service = {
  name: string;
  en: string;
  description: string;
  accent: string;
  views: Operation[];
  actions: Operation[];
};
const f = (
  key: string,
  label: string,
  type: Field["type"] = "text",
  initial?: string,
  optional = false,
): Field => ({ key, label, type, initial, optional });
const sel = (
  key: string,
  label: string,
  choices: string[],
  initial = choices[0],
): Field => ({ key, label, type: "select", choices, initial });
const id = (key = "id", label = "شناسه"): Field => ({ key, label, path: true });
const idem = () =>
  f("idempotencyKey", "کلید جلوگیری از تکرار", "text", "@uuid");
const json = (key: string, label: string, initial: string) =>
  f(key, label, "json", initial);
const op = (
  title: string,
  method: Operation["method"],
  path: string,
  permission: string,
  fields: Field[] = [],
  description = "",
  danger = false,
  download = false,
): Operation => ({
  title,
  method,
  path,
  permission,
  fields,
  description,
  danger,
  download,
});
const configurationScope = (): Field[] => [
  id("product","کد محصول"),
  {key:"environment",label:"محیط",type:"select",choices:["dev","sandbox","production"],initial:"sandbox",path:true},
];
const configurationItem = (): Field[] => [...configurationScope(),id("key","کلید")];
const configBool = (): Field => ({key:"enabled",label:"فعال",type:"boolean",choices:["false","true"],initial:"false"});
const versionFields = (): Field[] => [idem(),f("expectedVersion","نسخه فعلی (۰ برای ایجاد)","number","0")];
const rollbackFields = (): Field[] => [
  ...configurationItem(), idem(), f("expectedVersion","نسخه فعلی","number","2"),
  f("targetVersion","نسخه مقصد","number","1"),
  sel("reason","دلیل بازگشت",["configuration_error","release_rollback","operator_reviewed"]),
];
const configPath="/products/{product}/environments/{environment}";
const graph = JSON.stringify(
  [
    {
      id: "review",
      terminal: false,
      dueInMinutes: 60,
      transitions: [
        { action: "accept", to: "approved", kind: "approve" },
        { action: "decline", to: "rejected", kind: "reject" },
      ],
    },
    { id: "approved", terminal: true, transitions: [] },
    { id: "rejected", terminal: true, transitions: [] },
  ],
  null,
  2,
);
export const catalog: Record<string, Service> = {
  notification: {
    name: "اعلان‌ها",
    en: "Notification Hub",
    description: "قالب پیام، صف ارسال و وضعیت تحویل در محیط آزمایشی",
    accent: "#55c7eb",
    views: [
      op("قالب‌ها", "GET", "/templates", "notification.templates.read"),
      op("تاریخچه ارسال", "GET", "/messages", "notification.read"),
      op(
        "صندوق آزمایشی",
        "GET",
        "/sandbox/inbox/{id}",
        "notification.sandbox.read",
        [id()],
      ),
    ],
    actions: [
      op("تعریف قالب", "POST", "/templates", "notification.templates.write", [
        f("code", "کد قالب"),
        sel("channel", "کانال", ["sms", "email", "push"]),
        f("subject", "موضوع ایمیل", "text", "", true),
        f("body", "متن پیام", "textarea", "سلام {{name}}"),
      ]),
      op("ثبت پیام", "POST", "/messages", "notification.send", [
        f("template", "کد قالب"),
        f("version", "نسخه", "number", "1"),
        f("recipient", "گیرنده آزمایشی", "text"),
        json("variables", "متغیرها", '{"name":"کاربر تست"}'),
        idem(),
        f("delaySeconds", "تأخیر (ثانیه)", "number", "0"),
      ]),
      op(
        "پردازش آزمایشی",
        "POST",
        "/sandbox/dispatch",
        "notification.sandbox.dispatch",
        [
          f("limit", "تعداد", "number", "20"),
          sel("outcome", "نتیجه", ["delivered", "failed"]),
        ],
        "هیچ پیام واقعی ارسال نمی‌شود.",
      ),
    ],
  },
  gateway: {
    name: "درگاه API",
    en: "API Gateway",
    description: "مدیریت مسیرهای نسخه‌دار و محدودیت درخواست",
    accent: "#9e8cff",
    views: [
      op("مسیرها", "GET", "/routes", "gateway.read"),
      op("جزئیات مسیر", "GET", "/routes/{key}/{version}", "gateway.read", [
        id("key", "کلید مسیر"),
        id("version", "نسخه"),
      ]),
    ],
    actions: [
      op("ایجاد مسیر", "POST", "/routes", "gateway.write", [
        f("key", "کلید مسیر"),
        f("version", "نسخه", "number", "1"),
        f("upstream", "نام مقصد مجاز"),
        sel("method", "متد", ["GET", "POST", "PUT", "PATCH", "DELETE"]),
        f("requestsPerMinute", "حد درخواست در دقیقه", "number", "60"),
        json("enabled", "فعال", "true"),
      ]),
      op(
        "ویرایش محدودیت",
        "PATCH",
        "/routes/{key}/{version}",
        "gateway.write",
        [
          id("key", "کلید مسیر"),
          id("version", "نسخه"),
          f("revision", "Revision", "number", "1"),
          f("requestsPerMinute", "حد درخواست در دقیقه", "number", "60"),
        ],
      ),
      op(
        "غیرفعال‌سازی مسیر",
        "DELETE",
        "/routes/{key}/{version}",
        "gateway.write",
        [
          id("key", "کلید مسیر"),
          id("version", "نسخه"),
          f("revision", "Revision", "number", "1"),
        ],
        "مسیر غیرفعال می‌شود.",
        true,
      ),
    ],
  },
  files: {
    name: "مدیریت فایل",
    en: "File Service",
    description: "ذخیره‌سازی خصوصی، سهمیه و لینک یک‌بارمصرف",
    accent: "#4cd5a5",
    views: [
      op("فایل‌ها", "GET", "/", "files.read"),
      op("سهمیه", "GET", "/quota", "files.read"),
      op("جزئیات فایل", "GET", "/{id}", "files.read", [id()]),
    ],
    actions: [
      op("بارگذاری فایل", "POST", "/", "files.write", [
        f("file", "انتخاب فایل (حداکثر 256 KiB)", "file"),
        idem(),
      ]),
      op(
        "دانلود فایل",
        "GET",
        "/{id}/content",
        "files.read",
        [id()],
        "",
        false,
        true,
      ),
      op("ساخت دسترسی موقت", "POST", "/{id}/grants", "files.share", [
        id(),
        f("expiresIn", "اعتبار (ثانیه)", "number", "120"),
      ]),
      op(
        "دریافت با لینک موقت",
        "POST",
        "/{id}/grants/redeem",
        "files.redeem",
        [id(), f("token", "کد یک‌بارمصرف")],
        "",
        false,
        true,
      ),
      op(
        "حذف فایل",
        "DELETE",
        "/{id}",
        "files.write",
        [id()],
        "محتوا حذف و سهمیه آزاد می‌شود.",
        true,
      ),
    ],
  },
  audit: {
    name: "ممیزی و پایش",
    en: "Audit & Observability",
    description: "رویدادهای تغییرناپذیر و جست‌وجو با شناسه رهگیری",
    accent: "#f2af75",
    views: [
      op("رویدادها", "GET", "/events", "audit.read"),
      op("آمار", "GET", "/stats", "audit.read"),
      op("رهگیری", "GET", "/traces/{correlationId}", "audit.read", [
        id("correlationId", "Correlation ID"),
      ]),
      op("درخواست", "GET", "/requests/{requestId}", "audit.read", [
        id("requestId", "Request ID"),
      ]),
    ],
    actions: [
      op("ثبت رویداد", "POST", "/events", "audit.ingest", [
        f("eventId", "شناسه رویداد", "text", "@uuid"),
        f("source", "منبع", "text", "portal"),
        f("action", "عملیات", "text", "request.completed"),
        sel("category", "نوع", [
          "operation",
          "security",
          "administration",
          "authentication",
          "business",
        ]),
        sel("severity", "شدت", ["info", "warn", "error", "critical"]),
        sel("outcome", "نتیجه", ["success", "failure", "denied", "unknown"]),
        f("occurredAt", "زمان ISO", "text", "@now"),
      ]),
    ],
  },
  events: {
    name: "رویدادها و وب‌هوک",
    en: "Event Bus & Webhooks",
    description: "انتشار پایدار، صندوق دریافت و وضعیت تحویل رویداد",
    accent: "#8be0cf",
    views: [
      op("رویدادها", "GET", "/records", "events.read"),
      op("جزئیات رویداد", "GET", "/records/{id}", "events.read", [id("id", "شناسه رویداد")]),
      op("اشتراک رویداد", "GET", "/subscriptions", "events.read"),
      op("مقصدهای مجاز", "GET", "/endpoints", "events.manage"),
      op("وضعیت تحویل", "GET", "/deliveries", "events.read"),
      op("صف ناموفق‌ها", "GET", "/deliveries", "events.read", [sel("state", "وضعیت", ["dead"])], "تحویل‌های متوقف‌شده برای بررسی و بازپخش مجاز."),
      op("جزئیات تحویل", "GET", "/deliveries/{id}", "events.read", [id("id", "شناسه تحویل")]),
      op("صندوق دریافت", "GET", "/subscriptions/{id}/inbox", "events.consume", [id("id", "شناسه اشتراک")]),
      op("سوابق مدیریتی", "GET", "/audit", "events.read"),
    ],
    actions: [
      op("انتشار رویداد", "POST", "/publish", "events.publish", [
        f("eventId", "شناسه یکتای رویداد", "text", "@uuid"),
        f("type", "نوع رویداد", "text", "order.created"),
        f("subjectRef", "مرجع موضوع", "text", undefined, true),
        f("occurredAt", "زمان وقوع ISO", "text", "@now"),
        json("data", "داده JSON (بدون اطلاعات حساس)", '{"orderRef":"example-1"}'),
      ]),
      op("اشتراک صندوق دریافت", "POST", "/subscriptions", "events.manage", [
        f("name", "نام اشتراک"),
        f("eventType", "نوع رویداد", "text", "order.created"),
        sel("mode", "روش دریافت", ["pull"]),
      ]),
      op("اشتراک وب‌هوک", "POST", "/subscriptions", "events.manage", [
        f("name", "نام اشتراک"),
        f("eventType", "نوع رویداد", "text", "order.created"),
        sel("mode", "روش دریافت", ["webhook"]),
        f("endpointKey", "کلید مقصد مجاز"),
      ], "مقصدها توسط مدیر زیرساخت تنظیم می‌شوند؛ وارد کردن URL آزاد امکان‌پذیر نیست."),
      op("غیرفعال‌کردن اشتراک", "POST", "/subscriptions/{id}/disable", "events.manage", [
        id("id", "شناسه اشتراک"),
      ], "تحویل‌های منتظر متوقف می‌شوند؛ ارسال در حال انجام ممکن است پایان یافته باشد.", true),
      op("تأیید دریافت", "POST", "/subscriptions/{id}/inbox/{delivery}/ack", "events.consume", [
        id("id", "شناسه اشتراک"),
        id("delivery", "شناسه تحویل"),
      ]),
      op("تلاش مجدد تحویل ناموفق", "POST", "/deliveries/{id}/replay", "events.replay", [
        id("id", "شناسه تحویل"), idem(),
        sel("reason", "دلیل بازپخش", ["receiver_recovered", "configuration_restored", "operator_reviewed"]),
      ], "فقط تحویل وب‌هوک ناموفق و اشتراک فعال قابل بازپخش است. این عملیات در سوابق ثبت می‌شود.", true),
    ],
  },
  configuration: {
    name: "تنظیمات و Feature Flag",
    en: "Feature Flags & Configuration",
    description: "کنترل قابلیت‌ها و تنظیمات غیرمحرمانه به تفکیک محصول و محیط",
    accent: "#b7a2ff",
    views: [
      op("محصول‌ها و محیط‌ها","GET","/products","configuration.read"),
      op("وضعیت ارسال رویداد تغییرات","GET",configPath+"/change-deliveries","configuration.read",configurationScope()),
      op("قابلیت‌ها","GET",configPath+"/flags","configuration.read",configurationScope()),
      op("تاریخچه قابلیت","GET",configPath+"/flags/{key}/history","configuration.read",configurationItem()),
      op("تنظیمات","GET",configPath+"/settings","configuration.read",configurationScope()),
      op("تاریخچه تنظیم","GET",configPath+"/settings/{key}/history","configuration.read",configurationItem()),
    ],
    actions: [
      op("تعریف یا ویرایش قابلیت","POST",configPath+"/flags/{key}/revisions","configuration.manage",[
        ...configurationItem(),...versionFields(),configBool(),
        f("rolloutPercent","درصد انتشار (۰ تا ۱۰۰)","number","0"),
        json("allowlist","فهرست مجاز شناسه‌های پایدار","[]"),
        json("denylist","فهرست مسدود شناسه‌های پایدار","[]"),
        f("channels","کانال‌های مجاز (JSON)","json",undefined,true),
        f("minClientVersion","حداقل نسخه برنامه (مثل 1.0.0)","text",undefined,true),
      ],"قابلیت به‌تنهایی مجوز دسترسی کاربر نیست؛ ACL و پلن مستقل اعمال می‌شوند."),
      op("پیش‌نمایش قابلیت","POST",configPath+"/flags/{key}/preview","configuration.read",[
        ...configurationItem(),f("subjectRef","شناسه پایدار (غیرحساس)","text","@uuid"),
        sel("channel","کانال",["web","mobile","service"]),
        f("clientVersion","نسخه برنامه","text","1.0.0",true),
      ],"شبیه‌سازی تصمیم انتشار برای شناسه مشخص؛ پیش‌نمایش مجوز امنیتی نیست."),
      op("بازگشت نسخه قابلیت","POST",configPath+"/flags/{key}/rollback","configuration.rollback",rollbackFields(),
        "نسخه جدید بر اساس نسخه قبلی ثبت می‌شود و تاریخچه حذف نمی‌شود.",true),
      op("تعریف یا ویرایش تنظیم","POST",configPath+"/settings/{key}/revisions","configuration.manage",[
        ...configurationItem(),...versionFields(),configBool(),
        sel("type","نوع مقدار",["boolean","integer","string","string_list"]),
        json("value","مقدار JSON غیرمحرمانه","false"),
      ],"نوع مقدار بعد از ایجاد تغییر نمی‌کند. رمز، توکن و کلیدها در این سرویس ذخیره نمی‌شوند."),
      op("بازگشت نسخه تنظیم","POST",configPath+"/settings/{key}/rollback","configuration.rollback",rollbackFields(),
        "تنظیم قبلی به‌صورت نسخه جدید و قابل ممیزی ثبت می‌شود.",true),
    ],
  },
  workflow: {
    name: "گردش کار",
    en: "Workflow Engine",
    description: "تعریف فرایند نسخه‌دار، کارهای جاری، تأیید و رد",
    accent: "#f9ce70",
    views: [
      op("تعریف‌ها", "GET", "/definitions", "workflow.read"),
      op("نمونه‌ها", "GET", "/instances", "workflow.read"),
      op("کارهای موعددار", "GET", "/work", "workflow.read"),
      op("تاریخچه", "GET", "/instances/{id}/history", "workflow.read", [id()]),
    ],
    actions: [
      op("تعریف فرایند", "POST", "/definitions", "workflow.define", [
        f("key", "کلید فرایند"),
        f("version", "نسخه", "number", "1"),
        f("name", "عنوان"),
        f("initial", "وضعیت شروع", "text", "review"),
        json("states", "نمودار وضعیت‌ها", graph),
      ]),
      op("شروع فرایند", "POST", "/instances", "workflow.start", [
        f("key", "کلید فرایند"),
        f("version", "نسخه", "number", "1"),
        f("reference", "شناسه مرجع"),
        idem(),
      ]),
      ...["approve", "reject", "transition"].map((a) =>
        op(
          a === "approve" ? "تأیید" : a === "reject" ? "رد" : "تغییر وضعیت",
          "POST",
          "/instances/{id}/" + a,
          "workflow." + a,
          [
            id(),
            f(
              "action",
              "نام Action",
              "text",
              a === "approve" ? "accept" : a === "reject" ? "decline" : "",
            ),
            f("expectedRevision", "Revision", "number", "0"),
            idem(),
            f("note", "توضیحات", "textarea", "", true),
          ],
        ),
      ),
    ],
  },
  payment: {
    name: "پرداخت",
    en: "Payment Hub",
    description: "ایجاد درخواست و تسویه آزمایشی بدون انتقال وجه",
    accent: "#5fa9ff",
    views: [
      op("درخواست‌های پرداخت", "GET", "/intents", "payment.read"),
      op("جزئیات پرداخت", "GET", "/intents/{id}", "payment.read", [id()]),
    ],
    actions: [
      op("ثبت درخواست پرداخت", "POST", "/intents", "payment.write", [
        idem(),
        f("amount", "مبلغ دقیق ریالی"),
        sel("currency", "ارز", ["IRR", "USD", "EUR"]),
        f("reference", "شناسه فاکتور"),
      ]),
      op(
        "نتیجه پرداخت آزمایشی",
        "POST",
        "/intents/{id}/sandbox-settlement",
        "payment.sandbox.settle",
        [id(), idem(), sel("outcome", "نتیجه", ["succeeded", "failed"])],
        "تنها در محیط Sandbox؛ هیچ پولی جابه‌جا نمی‌شود.",
      ),
    ],
  },
  billing: {
    name: "اشتراک و صورتحساب",
    en: "Subscription & Billing",
    description: "پلن، فاکتور، دوره اشتراک و کنترل مصرف",
    accent: "#c9a8ff",
    views: [
      op("پلن‌ها", "GET", "/plans", "billing.read"),
      op("اشتراک‌ها", "GET", "/subscriptions", "billing.read"),
      op("فاکتورها", "GET", "/invoices", "billing.read"),
      op("مصرف اشتراک", "GET", "/subscriptions/{id}/usage", "billing.read", [
        id(),
      ]),
      op("وضعیت تخصیص در Imbria", "GET", "/subscriptions/{id}/fulfillment", "billing.read", [
        id("id", "شناسه اشتراک"),
      ], "رسید تحویل پلن رایگان به Imbria؛ برای دسترسی جاری باید سیاست حساب کاربر جداگانه بررسی شود."),
    ],
    actions: [
      op("تعریف پلن", "POST", "/plans", "billing.write", [
        f("code", "کد پلن"),
        f("version", "نسخه", "number", "1"),
        f("name", "عنوان"),
        f("price", "مبلغ دقیق", "text", "0"),
        sel("currency", "ارز", ["IRR", "USD", "EUR"]),
        f("periodDays", "مدت (روز)", "number", "30"),
        json("quotas", "سهمیه‌ها", '{"api.calls":"1000"}'),
      ]),
      op("ایجاد اشتراک", "POST", "/subscriptions", "billing.write", [
        idem(),
        f("customerRef", "شناسه مشتری یا buyer:UUID:application"),
        f("planId", "شناسه پلن"),
        f("startsAt", "شروع ISO", "text", "@now"),
      ]),
      op(
        "ثبت مصرف",
        "POST",
        "/subscriptions/{id}/usage",
        "billing.usage.write",
        [
          id(),
          idem(),
          f("metric", "معیار", "text", "api.calls"),
          f("quantity", "مقدار", "text", "1"),
        ],
      ),
    ],
  },
  ticketing: {
    name: "پشتیبانی",
    en: "Ticketing",
    description: "صف درخواست، تخصیص کارشناس، پاسخ و SLA",
    accent: "#ff8eaf",
    views: [
      op("تیکت‌های من", "GET", "/tickets", "ticketing.read"),
      op("صف کارشناسان", "GET", "/support/tickets", "ticketing.support.read"),
      op("تاریخچه تیکت", "GET", "/tickets/{id}/history", "ticketing.read", [
        id(),
      ]),
      op(
        "تاریخچه پشتیبانی",
        "GET",
        "/support/tickets/{id}/history",
        "ticketing.support.read",
        [id()],
      ),
    ],
    actions: [
      op("ایجاد تیکت", "POST", "/tickets", "ticketing.write", [
        idem(),
        f("title", "عنوان"),
        f("message", "شرح", "textarea"),
        f("category", "دسته‌بندی", "text", "", true),
        sel("priority", "اولویت", ["normal", "low", "high", "urgent"]),
      ]),
      op("پاسخ مشتری", "POST", "/tickets/{id}/replies", "ticketing.write", [
        id(),
        idem(),
        f("message", "پاسخ", "textarea"),
      ]),
      op(
        "پذیرش تیکت",
        "POST",
        "/support/tickets/{id}/claim",
        "ticketing.support.assign",
        [id(), f("version", "نسخه", "number", "1")],
      ),
      op(
        "پاسخ کارشناس",
        "POST",
        "/support/tickets/{id}/replies",
        "ticketing.support.reply",
        [id(), idem(), f("message", "پاسخ", "textarea")],
      ),
      op(
        "تغییر وضعیت",
        "POST",
        "/support/tickets/{id}/status",
        "ticketing.support.transition",
        [
          id(),
          f("version", "نسخه", "number", "1"),
          sel("status", "وضعیت", [
            "in_progress",
            "waiting_customer",
            "resolved",
          ]),
        ],
      ),
      op(
        "آزادسازی تیکت",
        "POST",
        "/support/tickets/{id}/release",
        "ticketing.support.assign",
        [id(), f("version", "نسخه", "number", "1")],
      ),
      op("بازگشایی تیکت", "POST", "/tickets/{id}/reopen", "ticketing.write", [
        id(),
        f("version", "نسخه", "number", "1"),
      ]),
      op(
        "بستن تیکت",
        "POST",
        "/tickets/{id}/close",
        "ticketing.write",
        [id(), f("version", "نسخه", "number", "1")],
        "تیکت بسته می‌شود.",
        true,
      ),
    ],
  },
  vault: {
    name:"خزانه اسرار",en:"Secret Vault",accent:"teal",
    description:"مشاهدهٔ امن و فقط خواندنیِ فراداده و تاریخچهٔ نسخه‌های رمزنگاری‌شده در محیط‌های غیرعملیاتی.",
    views:[],actions:[],
  },
};
