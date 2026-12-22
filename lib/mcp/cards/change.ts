// Confirm card for admin money changes. Change the version in the URI when the card changes.
export const CHANGE_CARD_URI = "ui://chopwella/change-v1";

export const changeCard = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="color-scheme" content="light dark">
<style>
  body { margin: 0; padding: 12px; font: 14px system-ui, sans-serif; background: transparent; }
  h2 { margin: 0 0 8px; font-size: 16px; }
  .row { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; border-bottom: 1px solid #8884; }
  .old { opacity: .6; text-decoration: line-through; margin-right: 8px; }
  button { margin-top: 10px; padding: 10px 16px; border: 0; border-radius: 8px; background: #d97706; color: #fff; font: inherit; font-weight: 600; }
  button:disabled { opacity: .5; }
</style>
</head>
<body>
<div id="change">Loading…</div>
<script type="module">
  import { App } from "https://cdn.jsdelivr.net/npm/@modelcontextprotocol/ext-apps@1.7.5/+esm";
  const box = document.getElementById("change");
  const el = (tag, text, className) => {
    const node = document.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const app = new App({ name: "chopwella-change", version: "1.0.0" });

  app.ontoolresult = (result) => {
    const data = result.structuredContent;
    if (!data?.confirm) { box.textContent = result.content?.[0]?.text ?? "Nothing to show."; return; }
    const rows = data.rows.map((r) => {
      const row = el("div", "", "row");
      const values = el("span", "");
      if (r.old !== null) values.append(el("span", r.old, "old"));
      values.append(el("strong", r.new));
      row.append(el("span", r.label), values);
      return row;
    });
    const button = el("button", "Confirm change");
    const note = el("p", "Nothing has changed yet.");
    button.onclick = async () => {
      button.disabled = true;
      try {
        const done = await app.callServerTool({ name: "apply_change", arguments: data.confirm });
        note.textContent = done.content?.[0]?.text ?? "Done.";
        if (done.isError) button.disabled = false;
      } catch {
        note.textContent = "Could not reach Chopwella. Check before trying again.";
        button.disabled = false;
      }
    };
    box.replaceChildren(el("h2", data.title), ...rows, button, note);
  };
  await app.connect();
</script>
</body>
</html>`;
