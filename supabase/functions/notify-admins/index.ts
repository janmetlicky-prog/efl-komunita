import "@supabase/functions-js/edge-runtime.d.ts"

// Odesílá notifikace adminům přes Resend.
// Klíč je uložený jako Supabase secret RESEND_API_KEY, nikdy ne ve frontendu.
// Příjemci jsou pevně tady, takže funkci nejde zneužít k posílání komukoli.

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") || "";
const FROM = "Komunita Essence for Life <komunita@essenceforlife.cz>";
const ADMIN_EMAILS = ["adela@essenceforlife.cz", "honza@essenceforlife.cz", "darja@essenceforlife.cz"];
const APP_URL = "https://komunita.essenceforlife.cz/";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function esc(v: unknown, max = 500): string {
  return String(v ?? "").slice(0, max)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
}

const button = `<a href="${APP_URL}" style="display:inline-block;background:#1A6B6E;color:white;padding:.75rem 1.5rem;border-radius:8px;text-decoration:none;font-size:.9rem;margin-top:.5rem">Otevřít komunitu →</a>`;
const footer = `<p style="color:#aaa;font-size:.75rem;margin-top:1rem;text-align:center">Essence for Life — Cestovní komunita</p>`;

function buildNewIntent(d: any) {
  const dest = esc(d.destination, 120);
  return {
    subject: `✈️ Nový sen v komunitě: ${String(d.destination ?? "").slice(0, 120)}`,
    html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:2rem">
      <h2 style="color:#1A6B6E">✈️ Nový cestovatelský sen</h2>
      <p><strong>${esc(d.name, 120)}</strong> sdílel/a nový sen:</p>
      <div style="background:#f9f9f9;border:1px solid #e2eff0;border-radius:8px;padding:1rem;margin:1rem 0">
        <h3 style="color:#1A6B6E;margin:0 0 .5rem">${dest}</h3>
        ${d.travel_date ? `<p style="color:#6B9497;font-size:.85rem;margin:.25rem 0">📅 ${esc(d.travel_date, 40)}</p>` : ""}
        <p style="color:#1C3A3C;font-size:.9rem;margin:.5rem 0 0">${esc(d.description, 2000)}</p>
      </div>${button}${footer}</div>`,
  };
}

function buildMilestone(d: any) {
  const count = Number(d.count) || 0;
  return {
    subject: `🔥 ${String(d.destination ?? "").slice(0, 120)} — ${count} zájemců v komunitě!`,
    html: `<div style="font-family:'DM Sans',sans-serif;max-width:600px;margin:0 auto;padding:2rem">
      <div style="background:#1A6B6E;padding:1.5rem 2rem;border-radius:12px 12px 0 0">
        <h2 style="color:#C0E0E1;margin:0;font-size:1.2rem">🔥 Milestone v komunitě!</h2>
      </div>
      <div style="background:#f9f9f9;padding:1.5rem 2rem;border-radius:0 0 12px 12px;border:1px solid #e2eff0">
        <p style="color:#1C3A3C;font-size:1rem">Sen o <strong>${esc(d.destination, 120)}</strong> dosáhl <strong>${count} zájemců</strong>!</p>
        <div style="background:white;border:1px solid #e2eff0;border-radius:8px;padding:1rem;margin:1rem 0">
          <p style="margin:0;color:#6B9497;font-size:.85rem">📅 ${esc(d.travel_date || "termín neurčen", 40)}</p>
          <p style="margin:.5rem 0 0;color:#1C3A3C;font-size:.9rem">${esc(d.description, 2000)}</p>
        </div>
        <p style="color:#6B9497;font-size:.85rem">Čas připravit skupinovou nabídku! 🚀</p>${button}
      </div>${footer}</div>`,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);
  if (!RESEND_API_KEY) return json({ error: "RESEND_API_KEY not set" }, 500);

  let d: any;
  try { d = await req.json(); } catch { return json({ error: "invalid json" }, 400); }

  let mail;
  if (d?.type === "new_intent") mail = buildNewIntent(d);
  else if (d?.type === "milestone") mail = buildMilestone(d);
  else return json({ error: "unknown type" }, 400);

  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM, to: ADMIN_EMAILS, subject: mail.subject, html: mail.html }),
  });
  const out = await r.text();
  return json({ ok: r.ok, status: r.status, resend: r.ok ? JSON.parse(out) : out }, r.ok ? 200 : 502);
});
