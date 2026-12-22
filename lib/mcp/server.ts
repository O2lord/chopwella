import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { McpUser } from "./auth";
import { LINKED_CARD_URI, linkedCard } from "./cards/linked";
import { BOARD_CARD_URI, boardCard } from "./cards/board";
import { CHANGE_CARD_URI, changeCard } from "./cards/change";
import { allows } from "./permissions";
import { adminTools, callAdminTool } from "./tools/admin";
import { MENU_CARD_URI, menuCard } from "./cards/menu";
import { ORDER_CARD_URI, orderCard } from "./cards/order";
import { callCustomerTool, customerTools } from "./tools/customer";
import { callKitchenTool, kitchenTools } from "./tools/kitchen";
import { callOrderingTool, orderingTools } from "./tools/ordering";
import { PLAN_CARD_URI, planCard } from "./cards/plan";
import { callPlanTool, planTools } from "./tools/plans";

// A small stateless MCP server: one JSON-RPC message in, one JSON answer out.
const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];
const CARD_TYPE = "text/html;profile=mcp-app";

type Message = { id?: string | number | null; method?: string; params?: Record<string, unknown> };

const tools = [
  {
    name: "whoami",
    title: "My Chopwella account",
    description: "Shows the Chopwella account that Claude is linked to: the person's name and roles.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true },
    _meta: { ui: { resourceUri: LINKED_CARD_URI }, "ui/resourceUri": LINKED_CARD_URI },
  },
  ...customerTools,
  ...orderingTools,
  ...planTools,
];

// Calls per person per minute. check_payment is tighter because it asks the payment provider.
async function allowed(userId: string, tool: string) {
  const db = createAdminClient();
  const limits: [string, number][] = [["all", 60]];
  if (tool === "check_payment" || tool === "check_plan_payment") limits.push([tool, 6]);
  for (const [bucket, limit] of limits) {
    const { data, error } = await db.rpc("mcp_allow", { p_user: userId, p_bucket: bucket, p_limit: limit });
    // A broken counter must not take the whole connector down.
    if (error) console.error("Rate limit check failed:", error.message);
    else if (!data) return false;
  }
  return true;
}

// Menu photos come from Supabase Storage.
const cards = [
  { uri: CHANGE_CARD_URI, name: "Confirm a change", html: changeCard, domains: () => [] as string[] },
  { uri: BOARD_CARD_URI, name: "Kitchen board", html: boardCard, domains: () => [] as string[] },
  { uri: LINKED_CARD_URI, name: "Linked account", html: linkedCard, domains: () => [] as string[] },
  { uri: MENU_CARD_URI, name: "Today's menu", html: menuCard, domains: () => [new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin] },
  { uri: ORDER_CARD_URI, name: "Order and payment", html: orderCard, domains: () => [] as string[], permissions: { clipboardWrite: {} } },
  { uri: PLAN_CARD_URI, name: "Meal plan", html: planCard, domains: () => [] as string[], permissions: { clipboardWrite: {} } },
];

export async function handleMessage(message: Message, user: McpUser) {
  const { id, method, params } = message ?? {};
  // Notifications have no id and get no answer.
  if (id === undefined || id === null) return null;
  const reply = (result: unknown) => ({ jsonrpc: "2.0" as const, id, result });
  const fail = (code: number, text: string) => ({ jsonrpc: "2.0" as const, id, error: { code, message: text } });

  switch (method) {
    case "initialize": {
      const asked = String(params?.protocolVersion);
      return reply({
        protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
        capabilities: { tools: {}, resources: {} },
        serverInfo: { name: "chopwella", version: "0.1.0" },
      });
    }
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: [...tools, ...kitchenTools, ...adminTools].filter((t) => allows(user, t.name)) });
    case "tools/call": {
      const name = String(params?.name);
      if (!(await allowed(user.id, name))) {
        return reply({ content: [{ type: "text", text: "Too many requests. Wait a minute and try again." }], isError: true });
      }
      if (name === "whoami") {
        return reply({
          content: [{ type: "text", text: `Linked to Chopwella as ${user.name} (${user.roleNames.join(", ")}).` }],
          structuredContent: { name: user.name, role: user.roleNames.join(", ") },
        });
      }
      const ordering = orderingTools.some((t) => t.name === name);
      const kitchen = kitchenTools.some((t) => t.name === name);
      const admin = adminTools.some((t) => t.name === name);
      const planning = planTools.some((t) => t.name === name);
      if (!admin && !kitchen && !ordering && !planning && !customerTools.some((t) => t.name === name)) return fail(-32602, "Unknown tool.");
      if (!allows(user, name)) return reply({ content: [{ type: "text", text: "Your role does not allow that." }], isError: true });
      try {
        const args = (params?.arguments ?? {}) as Record<string, unknown>;
        if (admin) return reply(await callAdminTool(name, args, user));
        if (kitchen) return reply(await callKitchenTool(name, args, user));
        if (planning) return reply(await callPlanTool(name, args, user));
        return reply(await (ordering ? callOrderingTool(name, args, user) : callCustomerTool(name, user)));
      } catch (error) {
        console.error(`MCP tool ${name} failed`, error);
        return reply({ content: [{ type: "text", text: "Chopwella could not do that just now. Try again." }], isError: true });
      }
    }
    case "resources/list":
      return reply({ resources: cards.map((c) => ({ uri: c.uri, name: c.name, mimeType: CARD_TYPE })) });
    case "resources/read": {
      const card = cards.find((c) => c.uri === params?.uri);
      if (!card) return fail(-32602, "Unknown resource.");
      return reply({
        contents: [{
          uri: card.uri,
          mimeType: CARD_TYPE,
          text: card.html,
          _meta: { ui: { csp: { resourceDomains: ["https://cdn.jsdelivr.net", ...card.domains()] }, permissions: "permissions" in card ? card.permissions : undefined } },
        }],
      });
    }
    default:
      return fail(-32601, "Method not found.");
  }
}
