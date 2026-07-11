import "@supabase/functions-js/edge-runtime.d.ts"

const GITHUB_TOKEN = Deno.env.get("GITHUB_TOKEN") || "";
const DB_URL = "https://api.github.com/repos/janmetlicky-prog/efl-data/contents/data/db.json";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function parseTripDates(dateStr: string, year: number) {
  const s = (dateStr || "").trim().replace(/\s+/g, "").replace("–", "-");
  let m = s.match(/^(\d+)\.-(\d+)\.(\d+)\.?$/);
  if (m) return { dateFrom: `${m[1]}.${m[3]}.${year}`, dateTo: `${m[2]}.${m[3]}.${year}` };
  m = s.match(/^(\d+)\.(\d+)\.-(\d+)\.(\d+)\.?$/);
  if (m) return { dateFrom: `${m[1]}.${m[2]}.${year}`, dateTo: `${m[3]}.${m[4]}.${year}` };
  return { dateFrom: null, dateTo: null };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const resp = await fetch(DB_URL, {
      headers: {
        Authorization: `token ${GITHUB_TOKEN}`,
        Accept: "application/vnd.github.v3.raw",
      },
    });

    if (!resp.ok) {
      throw new Error(`GitHub API error: ${resp.status}`);
    }

    const db = await resp.json();
    const trips = (db.trips || [])
      .filter((t: any) => t.status === "active")
      .map((t: any) => {
        const dates = parseTripDates(t.date, t.year);
        return {
          id: t.id,
          name: t.name,
          destination: t.destination || "",
          instructor: t.instructor || "",
          dateFrom: dates.dateFrom,
          dateTo: dates.dateTo,
          hotelName: t.hotelName || "",
          nights: t.nights || "",
          price: t.price || "",
        };
      });

    return new Response(JSON.stringify(trips), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
