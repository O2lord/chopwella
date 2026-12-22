// Preview, payment and tracking. Change the version in the URI when the card changes, as Claude can keep an old copy.
export const ORDER_CARD_URI = "ui://chopwella/order-v1";

export const orderCard = `<!doctype html>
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
  button { margin-top: 10px; width: 100%; padding: 10px; border: 0; border-radius: 8px; background: #16a34a; color: #fff; font: inherit; font-weight: 600; }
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
  const app = new App({ name: "chopwella-order", version: "1.0.0" });
  let timer, clock, message = "";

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

  function draw({ preview, order }) {
    clearTimeout(timer);
    clearInterval(clock);
    const parts = [];
    if (preview) {
      parts.push(el("h1", "Your order"),
        ...preview.lines.map((l) => el("p", l.qty + " × " + l.name + " · " + naira(l.price))),
        el("p", "To " + preview.to));
      if (preview.discount) parts.push(el("p", "Discount −" + naira(preview.discount)));
      parts.push(el("p", "Delivery " + naira(preview.fee)), el("p", naira(preview.total), "big"),
        button("Confirm", () => call("place_order", preview.confirm)));
    } else if (order) {
      const p = order.payment;
      const open = !["delivered", "expired", "cancelled"].includes(order.status);
      parts.push(el("h1", "Order " + order.code + (order.daily_no ? " · #" + order.daily_no : "")),
        el("p", "Status: " + order.status.replaceAll("_", " ")),
        ...order.order_items.map((i) => el("p", i.qty + " × " + i.name)));
      if (order.status === "awaiting_payment" && p?.status === "pending") {
        const left = el("p", "");
        const tick = () => {
          const s = Math.max(0, Math.round((Date.parse(p.expires_at) - Date.now()) / 1000));
          left.textContent = s ? "Pay within " + Math.floor(s / 60) + "m " + (s % 60) + "s" : "Time is up. Tap I have paid if you sent it.";
        };
        tick();
        clock = setInterval(tick, 1000);
        parts.push(el("p", "Transfer exactly"), el("p", naira(order.total - order.credit_used), "big"), el("p", p.account_number, "big"),
          el("p", p.bank_name + ", " + p.account_name), left,
          button("Copy account number", async (node) => {
            try { await navigator.clipboard.writeText(p.account_number); node.textContent = "Copied"; }
            catch { node.textContent = "Select the number above to copy"; }
          }),
          button("I have paid", () => call("check_payment", { code: order.code })));
      } else {
        parts.push(el("p", "Total " + naira(order.total)));
        if (p?.status === "needs_review") parts.push(el("p", "Your payment needs checking. Contact Chopwella."));
        else if (order.status === "awaiting_payment") {
          parts.push(button("Set up payment", () => call("check_payment", { code: order.code })));
        }
        if (order.status === "en_route") {
          parts.push(button("I have received my food", () => call("confirm_delivery", { code: order.code })));
        }
      }
      if (open) timer = setTimeout(() => call("get_order", { code: order.code }), 8000);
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
