import { httpRouter } from "convex/server";
import { httpActionGeneric } from "convex/server";
import { internal } from "./_generated/api";

const http = httpRouter();

function isAuthorized(request: Request): boolean {
  const expected = process.env.MOBILE_API_TOKEN?.trim();
  if (!expected) return false;
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";
  if (!token || token.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= token.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

http.route({
  path: "/api/widget-summary",
  method: "GET",
  handler: httpActionGeneric(async (ctx, request) => {
    if (!isAuthorized(request)) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }
    const summary = await ctx.runQuery(internal.mobile.getWidgetSummary, {});
    return new Response(JSON.stringify(summary), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    });
  }),
});

http.route({
  path: "/api/quick-log",
  method: "POST",
  handler: httpActionGeneric(async (ctx, request) => {
    if (!isAuthorized(request)) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }
    let body: { text?: string };
    try {
      body = (await request.json()) as { text?: string };
    } catch {
      return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }
    const text = (body.text ?? "").trim();
    if (!text) {
      return new Response(JSON.stringify({ error: "Missing text field" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (text.length > 200) {
      return new Response(
        JSON.stringify({ error: "Input exceeds 200 character limit" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }
      );
    }
    const result = await ctx.runMutation(
      internal.mobile.logQuickTextFromMobile,
      { text }
    );
    return new Response(JSON.stringify(result), {
      status: result.ok ? 200 : 400,
      headers: { "Content-Type": "application/json" },
    });
  }),
});

export default http;
