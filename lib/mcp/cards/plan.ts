// Meal plan preview, payment and skipping. Change the version in the URI when the card changes, as Claude can keep an old copy.
export const PLAN_CARD_URI = "ui://chopwella/plan-v1";

export const planCard = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="color-scheme" content="light dark">
<style>
  body { margin: 0; padding: 12px; font: 14px system-ui, sans-serif; background: transparent; }
  .card { border: 1px solid #8884; border-radius: 12px; padding: 16px; max-width: 340px; }
  h1 { margin: 0 0 8px; font-size: 18px; }
  p { margin: 4px 0; }
  .big { font-size: 24px; font-weight: 700; user-select: all; }
  .list { max-height: 260px; overflow-y: auto; margin: 8px 0; }
  .meal { border-bottom: 1px solid #8884; padding: 6px 0; }
  button { margin-top: 10px; width: 100%; padding: 10px; border: 0; border-radius: 8px; background: #16a34a; color: #fff; font: inherit; font-weight: 600; }
  .meal button { width: auto; margin-top: 4px; padding: 4px 10px; background: #8884; color: inherit; }
  button:disabled { opacity: .5; }
</style>
</head>
<body>
<div class="card" id="card">Loading…</div>
<script type="module">
  import { App } from "https://cdn.jsdelivr.net/npm/@modelcontextprotocol/ext-apps@1.7.5/+esm";
  const card = document.getElementById("card");
  const naira = (n) => "₦" + n.toLocaleString("en-NG");
  const el = (tag, text, className) => {
    const node = document.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const app = new App({ name: "chopwella-plan", version: "1.0.0" });
  let timer, message = "";

  // Every button is disabled after one tap until the answer arrives.
  const button = (label, run) => {
    const node = el("button", label);
    node.onclick = async () => { node.disabled = true; await run(node); node.disabled = false; };
    return node;
  };
  const call = async (name, args) => {
    try {
      const result = await app.callServerTool({ name, arguments: args });
      message = result.isError ? result.content?.[0]?.text ?? "Try again." : "";
      if (result.structuredContent) draw(result.structuredContent);
      else if (message) card.append(el("p", message));
    } catch {
      card.append(el("p", "Could not reach Chopwella. Try again."));
    }
  };
  const list = (rows, code) => {
    const box = el("div", "", "list");
    for (const m of rows) {
      const row = el("div", "", "meal");
      row.append(el("p", m.date + ", " + m.time), el("p", m.food));
      if (m.state) row.append(el("p", m.state));
      if (m.canSkip) {
        let sure = false;
        // Skipping cannot be undone, so it takes a second tap.
        row.append(button("Skip", async (node) => {
          if (!sure) { sure = true; node.textContent = "Tap again to skip"; return; }
          await call("skip_meal", { code, meal_id: m.id });
        }));
      }
      box.append(row);
    }
    return box;
  };

  function draw({ preview, plan }) {
    clearTimeout(timer);
    const parts = [];
    if (preview) {
      parts.push(el("h1", preview.name), el("p", preview.rows.length + " meals to " + preview.to), list(preview.rows));
      if (preview.discount) parts.push(el("p", "Discount −" + naira(preview.discount)));
      parts.push(el("p", "Delivery " + naira(preview.delivery)), el("p", naira(preview.total), "big"));
      if (preview.due !== preview.total) parts.push(el("p", "To transfer after credit: " + naira(preview.due)));
      parts.push(button("Confirm", () => call("create_meal_plan", preview.confirm)));
    } else if (plan) {
      const p = plan.payment;
      parts.push(el("h1", plan.name || "Plan " + plan.code),
        el("p", "Plan " + plan.code + " · " + plan.status.replaceAll("_", " ")));
      if (plan.status === "awaiting_payment" && p?.status === "pending") {
        parts.push(el("p", "Transfer exactly"), el("p", naira(plan.due), "big"), el("p", p.account_number, "big"),
          el("p", p.bank_name + ", " + p.account_name),
          button("Copy account number", async (node) => {
            try { await navigator.clipboard.writeText(p.account_number); node.textContent = "Copied"; }
            catch { node.textContent = "Select the number above to copy"; }
          }),
          button("I have paid", () => call("check_plan_payment", { code: plan.code })));
      } else {
        parts.push(el("p", "Total " + naira(plan.total)));
        if (p?.status === "needs_review") parts.push(el("p", "Your payment needs checking. Contact Chopwella."));
        else if (plan.status === "awaiting_payment") {
          parts.push(button("Set up payment", () => call("check_plan_payment", { code: plan.code })));
        }
      }
      parts.push(list(plan.meals, plan.code));
      if (plan.status === "awaiting_payment") timer = setTimeout(() => call("get_meal_plan", { code: plan.code }), 8000);
    }
    if (message) parts.push(el("p", message));
    card.replaceChildren(...parts);
  }

  app.ontoolresult = (result) => {
    if (result.structuredContent) draw(result.structuredContent);
    else card.textContent = result.content?.[0]?.text ?? "Nothing to show.";
  };
  await app.connect();
</script>
</body>
</html>`;
