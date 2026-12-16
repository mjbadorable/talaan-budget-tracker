// Talaan iPhone Home Screen Widget (for the free "Scriptable" iOS app)
// 1. Install "Scriptable" from the App Store (free).
// 2. Tap "+" -> paste this entire script -> set MOBILE_API_TOKEN below.
// 3. Long-press your iPhone Home Screen -> "+" -> Scriptable (Small or Medium)
//    -> Edit Widget -> Script: Talaan.

const CONVEX_SITE_URL = "https://affable-parrot-853.ap-southeast-2.convex.site";
const MOBILE_API_TOKEN = "PASTE_YOUR_MOBILE_API_TOKEN_HERE";
const APP_URL = "https://talaan-budget-tracker.vercel.app/";

async function fetchSummary() {
  const req = new Request(`${CONVEX_SITE_URL}/api/widget-summary`);
  req.headers = {
    Authorization: `Bearer ${MOBILE_API_TOKEN}`,
  };
  return await req.loadJSON();
}

function createWidget(data) {
  const w = new ListWidget();
  w.url = APP_URL;
  w.backgroundColor = Color.dynamic(new Color("#FAF9F6"), new Color("#141413"));
  w.setPadding(14, 16, 14, 16);

  const fg = Color.dynamic(new Color("#141413"), new Color("#F3F2EE"));
  const muted = Color.dynamic(new Color("#64625C"), new Color("#98968F"));

  // Header
  const header = w.addStack();
  header.centerAlignContent();
  const brand = header.addText("TALAAN");
  brand.font = Font.boldSystemFont(10);
  brand.textColor = muted;
  header.addSpacer();
  const dot = header.addText("●");
  dot.font = Font.systemFont(9);
  dot.textColor = new Color("#10B981");

  w.addSpacer(6);

  if (data.error) {
    const err = w.addText("Check MOBILE_API_TOKEN");
    err.font = Font.mediumSystemFont(12);
    err.textColor = new Color("#E11D48");
    return w;
  }

  // Safe to Spend Hero
  const label = w.addText("Safe to Spend");
  label.font = Font.mediumSystemFont(11);
  label.textColor = muted;

  const hero = w.addText(data.safeToSpend || "₱0.00");
  hero.font = Font.boldSystemFont(22);
  hero.textColor =
    typeof data.safeToSpendCents === "number" && data.safeToSpendCents < 0
      ? new Color("#E11D48")
      : fg;
  hero.minimumScaleFactor = 0.7;
  hero.lineLimit = 1;

  w.addSpacer(8);

  // Next Due Footer
  if (data.nextDue) {
    const dueLabel = w.addText(
      data.nextDue.status === "overdue"
        ? `OVERDUE · ${data.nextDue.title}`
        : `Next · ${data.nextDue.title}`
    );
    dueLabel.font = Font.semiboldSystemFont(11);
    dueLabel.textColor =
      data.nextDue.status === "overdue"
        ? new Color("#E11D48")
        : data.nextDue.status === "due_soon"
          ? new Color("#D97706")
          : fg;
    dueLabel.lineLimit = 1;

    const dueSub = w.addText(`${data.nextDue.amount} · ${data.nextDue.dueDate}`);
    dueSub.font = Font.regularSystemFont(10);
    dueSub.textColor = muted;
    dueSub.lineLimit = 1;
  } else {
    const clear = w.addText("No upcoming dues");
    clear.font = Font.mediumSystemFont(11);
    clear.textColor = new Color("#10B981");
  }

  return w;
}

let data;
try {
  data = await fetchSummary();
} catch {
  data = { error: "Offline" };
}

const widget = createWidget(data);
if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentSmall();
}
Script.complete();
