// Shows who Claude is linked to. Change the version in the URI when the card changes, as Claude can keep an old copy.
export const LINKED_CARD_URI = "ui://chopwella/linked-v1";

export const linkedCard = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="color-scheme" content="light dark">
<style>
  body { margin: 0; padding: 12px; font: 14px system-ui, sans-serif; background: transparent; }
  .card { border: 1px solid #8884; border-radius: 12px; padding: 16px; max-width: 320px; }
  .status { font-size: 12px; font-weight: 600; color: #16a34a; }
  h1 { margin: 6px 0 2px; font-size: 18px; }
  p { margin: 0; opacity: .7; text-transform: capitalize; }
</style>
</head>
<body>
<div class="card">
  <div class="status" id="status">Checking link…</div>
  <h1 id="name">Chopwella</h1>
  <p id="role"></p>
</div>
<script type="module">
  import { App } from "https://cdn.jsdelivr.net/npm/@modelcontextprotocol/ext-apps@1.7.5/+esm";
  const set = (id, text) => { document.getElementById(id).textContent = text; };
  const app = new App({ name: "chopwella-linked", version: "1.0.0" });
  app.ontoolresult = ({ structuredContent }) => {
    if (!structuredContent) return;
    set("status", "✓ Linked");
    set("name", structuredContent.name);
    set("role", structuredContent.role);
  };
  await app.connect();
</script>
</body>
</html>`;
