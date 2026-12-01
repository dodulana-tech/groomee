/**
 * Decides whether a WhatsApp tap counts. Keeps the demand numbers honest:
 * bots, link previews and prefetches, our own staff, repeat taps and floods
 * from one visitor are not counted. The visitor is identified only by a
 * daily-salted hash of IP + user agent, never stored in the clear.
 */
import crypto from "crypto";
import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";

// Crawlers, link-preview fetchers (WhatsApp, Facebook, Slack, Telegram…),
// headless browsers, uptime monitors and scripting clients.
const BOT_UA =
  /bot|crawl|spider|slurp|preview|facebookexternalhit|facebot|whatsapp|telegram|slack|discord|skype|linkedin|embedly|vkshare|pinterest|bitly|tumblr|headless|phantom|puppeteer|playwright|selenium|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|statuscake|curl|wget|python|httpx|aiohttp|axios|node-fetch|undici|go-http|java\/|okhttp|libwww|scrapy|feed|rss|validator|inspectiontool|google-read-aloud|mediapartners|apis-google|bingpreview|yandex|baidu|petal|semrush|ahrefs|mj12|dotbot|bytespider|gptbot|chatgpt-user|oai-searchbot|claudebot|claude-user|perplexity|ccbot|amazonbot|applebot|duckduck/i;

/** Repeat taps from the same visitor within this window reuse their enquiry. */
const REPEAT_MINS = 30;
/** More taps than this from one visitor in a day are a flood. */
const DAILY_CAP = 12;

export type TapVerdict =
  | { kind: "count"; visitorHash: string | null }
  | { kind: "repeat"; ref: string | null }
  | { kind: "skip"; reason: "bot" | "prefetch" | "staff" | "flood" | "test" };

function clientIp(req: NextRequest) {
  return (
    req.headers.get("cf-connecting-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    ""
  );
}

export function visitorHash(req: NextRequest, now = new Date()) {
  const ip = clientIp(req);
  if (!ip) return null;
  const day = new Date(now.getTime() + 3600_000).toISOString().slice(0, 10); // WAT day
  const salt = process.env.JWT_SECRET ?? process.env.CRON_SECRET ?? "groomee";
  return crypto
    .createHash("sha256")
    .update(`${salt}|${day}|${ip}|${req.headers.get("user-agent") ?? ""}`)
    .digest("hex")
    .slice(0, 32);
}

export function isBotRequest(req: NextRequest) {
  const ua = req.headers.get("user-agent") ?? "";
  return ua.length < 10 || BOT_UA.test(ua);
}

export async function tapFilter(req: NextRequest, source: string, now = new Date()): Promise<TapVerdict> {
  if (isBotRequest(req)) return { kind: "skip", reason: "bot" };
  const purpose = `${req.headers.get("purpose") ?? ""} ${req.headers.get("sec-purpose") ?? ""} ${req.headers.get("x-moz") ?? ""}`;
  if (/prefetch|prerender/i.test(purpose)) return { kind: "skip", reason: "prefetch" };
  if (source.startsWith("test")) return { kind: "skip", reason: "test" };

  try {
    const session = await getSessionFromRequest(req);
    if (session && (session.role === "ADMIN" || session.role === "PRO")) return { kind: "skip", reason: "staff" };
  } catch {
    // A bad cookie is just a visitor.
  }

  const hash = visitorHash(req, now);
  if (!hash) return { kind: "count", visitorHash: null };

  try {
    const dayStart = new Date(now.getTime() - 24 * 3600_000);
    const recent = await db.whatsAppClick.findMany({
      where: { visitorHash: hash, createdAt: { gte: dayStart } },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
      take: DAILY_CAP + 1,
    });
    if (recent.length >= DAILY_CAP) return { kind: "skip", reason: "flood" };
    if (recent[0] && now.getTime() - recent[0].createdAt.getTime() < REPEAT_MINS * 60_000) {
      const open = await db.enquiry.findFirst({
        where: { visitorHash: hash, createdAt: { gte: dayStart }, stage: { in: ["TAPPED", "NEW"] } },
        orderBy: { createdAt: "desc" },
        select: { ref: true },
      });
      return { kind: "repeat", ref: open?.ref ?? null };
    }
  } catch (err) {
    console.error("[tap-filter] lookup failed", err);
  }
  return { kind: "count", visitorHash: hash };
}
