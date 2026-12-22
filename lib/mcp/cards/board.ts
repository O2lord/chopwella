// Kitchen board for chefs and admins. Change the version in the URI when the card changes.
export const BOARD_CARD_URI = "ui://chopwella/board-v1";

export const boardCard = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="color-scheme" content="light dark">
<style>
  body { margin: 0; padding: 12px; font: 14px system-ui, sans-serif; background: transparent; }
  h2 { margin: 14px 0 0; padding-top: 6px; border-top: 4px solid; font-size: 15px; }
  .order { padding: 8px 0; border-bottom: 1px solid #8884; }
  p { margin: 2px 0; }
  .no { font-size: 22px; font-weight: 800; }
  .dim { opacity: .7; }
  button { margin: 6px 6px 0 0; padding: 8px 12px; border: 0; border-radius: 8px; background: #d97706; color: #fff; font: inherit; font-weight: 600; }
  button:disabled { opacity: .5; }
</style>
</head>
<body>
<div id="board">Loading…</div>
<script type="module">
  import { App } from "https://cdn.jsdelivr.net/npm/@modelcontextprotocol/ext-apps@1.7.5/+esm";
  const board = document.getElementById("board");
  const columns = [["paid", "New", "#dc2626"], ["preparing", "Preparing", "#f59e0b"], ["ready", "Ready", "#16a34a"], ["en_route", "Out for delivery", "#2563eb"]];
  const el = (tag, text, className) => {
    const node = document.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const app = new App({ name: "chopwella-board", version: "1.0.0" });
  let timer;

  const call = async (name, args) => {
    clearTimeout(timer);
    try {
      const result = await app.callServerTool({ name, arguments: args });
      if (result.structuredContent) draw(result.structuredContent);
      if (result.isError) { board.prepend(el("p", result.content?.[0]?.text ?? "Try again.")); refresh(); }
    } catch {
      board.prepend(el("p", "Could not reach Chopwella."));
      refresh();
    }
  };
  const refresh = () => { clearTimeout(timer); timer = setTimeout(() => call("kitchen_orders", {}), 15000); };
  const button = (label, args) => {
    const node = el("button", label);
    node.onclick = async () => { node.disabled = true; await call("advance_order", args); node.disabled = false; };
    return node;
  };

  function draw({ orders, riders }) {
    board.replaceChildren(...columns.flatMap(([status, title, colour]) => {
      const list = orders.filter((o) => o.status === status);
      const head = el("h2", title + " (" + list.length + ")");
      head.style.borderColor = colour;
      return [head, ...list.map((o) => {
        const node = el("div", "", "order");
        node.append(el("p", "#" + o.daily_no, "no"), el("p", o.code, "dim"),
          el("p", o.order_items.map((i) => i.qty + " × " + i.name).join(", ")),
          el("p", o.phone + " " + o.landmark, "dim"));
        if (status === "paid") node.append(button("Start preparing", { order: o.code, to: "preparing" }));
        if (status === "preparing") node.append(button("Mark ready", { order: o.code, to: "ready" }));
        if (status === "ready") {
          node.append(...(riders.length
            ? riders.map((r) => button("Send with " + (r.full_name ?? "rider"), { order: o.code, to: "en_route", rider_id: r.id }))
            : [el("p", "No riders yet.")]));
        }
        return node;
      })];
    }));
    refresh();
  }

  app.ontoolresult = (result) => {
    if (result.structuredContent) draw(result.structuredContent);
    else board.textContent = result.content?.[0]?.text ?? "Nothing to show.";
  };
  await app.connect();
</script>
</body>
</html>`;
