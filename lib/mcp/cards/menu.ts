// Today's menu. Change the version in the URI when the card changes, as Claude can keep an old copy.
export const MENU_CARD_URI = "ui://chopwella/menu-v1";

export const menuCard = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="color-scheme" content="light dark">
<style>
  body { margin: 0; padding: 12px; font: 14px system-ui, sans-serif; background: transparent; }
  h1 { margin: 0 0 8px; font-size: 18px; }
  .item { display: flex; gap: 12px; padding: 10px 0; border-top: 1px solid #8884; }
  img { width: 56px; height: 56px; border-radius: 8px; object-fit: cover; }
  h2 { margin: 0 0 4px; font-size: 14px; }
  p { margin: 0; opacity: .75; }
  .out { text-decoration: line-through; }
</style>
</head>
<body>
<h1 id="title">Loading menu…</h1>
<div id="items"></div>
<script type="module">
  import { App } from "https://cdn.jsdelivr.net/npm/@modelcontextprotocol/ext-apps@1.7.5/+esm";
  // textContent only, so names from the database are never read as HTML.
  const el = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const app = new App({ name: "chopwella-menu", version: "1.0.0" });
  app.ontoolresult = ({ structuredContent }) => {
    if (!structuredContent) return;
    const { open, items } = structuredContent;
    document.getElementById("title").textContent =
      !items.length ? "Nothing is on the menu yet" : open ? "Today's menu" : "Today's menu (kitchen closed)";
    document.getElementById("items").replaceChildren(...items.map((item) => {
      const row = el("div", "", "item");
      if (item.image) {
        const img = el("img");
        img.src = item.image;
        img.alt = "";
        row.append(img);
      }
      const body = el("div");
      body.append(el("h2", item.name), ...item.sizes.map((s) =>
        el("p", s.name + " · ₦" + s.price.toLocaleString("en-NG") + (s.soldOut ? " (sold out)" : ""), s.soldOut ? "out" : "")));
      row.append(body);
      return row;
    }));
  };
  await app.connect();
</script>
</body>
</html>`;
