import assert from "node:assert/strict"
import { execSync } from "node:child_process"
import fs from "node:fs"
import http from "node:http"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { createRequire } from "node:module"
import { JSDOM, VirtualConsole } from "jsdom"

const require = createRequire(import.meta.url)
const { ResourceLoader } = require("jsdom") as {
  ResourceLoader: new () => { fetch(url: string, options?: unknown): Promise<Buffer> }
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

// Vercel turns each supported file under api/ into one serverless function.
// Underscore-prefixed paths are ignored, matching the platform rule.
function apiFunctionFiles(dir = path.join(root, "api"), prefix = ""): string[] {
  const files: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith("_") || entry.name.startsWith(".")) continue
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.isDirectory()) files.push(...apiFunctionFiles(path.join(dir, entry.name), rel))
    else if (/\.(ts|js|mjs)$/.test(entry.name) && !entry.name.endsWith(".d.ts")) files.push(rel)
  }
  return files
}

function ensureDatabase(): void {
  if (process.env.DATABASE_URL) return
  const role = execSync(`sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='ubuntu'"`, {
    encoding: "utf8",
  }).trim()
  if (role !== "1") execSync("sudo -u postgres createuser -s ubuntu")
  const db = execSync(`sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='hsd_test'"`, {
    encoding: "utf8",
  }).trim()
  if (db !== "1") execSync("sudo -u postgres createdb -O ubuntu hsd_test")
  process.env.DATABASE_URL = "postgres://ubuntu@/hsd_test?host=/var/run/postgresql"
}

function setAuthEnv(): void {
  process.env.AUTH_SECRET = "test-secret-test-secret-test-secret"
  process.env.EMAIL_DELIVERY = "console"
  process.env.EMAIL_FROM = "Hockey Skills & Drills <plans@example.com>"
  process.env.AUTH_RESEND_KEY = "re_test"
  process.env.AUTH_GOOGLE_ID = "google-client-id"
  process.env.AUTH_GOOGLE_SECRET = "google-client-secret"
  delete process.env.BASE_PATH
  delete process.env.CANONICAL_HOST
}

class CookieJar {
  private cookies = new Map<string, string>()

  header(): string {
    return [...this.cookies.entries()].map(([name, value]) => `${name}=${value}`).join("; ")
  }

  absorb(response: Response): void {
    const lines = response.headers.getSetCookie?.() ?? []
    for (const line of lines) {
      const pair = line.split(";")[0] || ""
      const eq = pair.indexOf("=")
      if (eq === -1) continue
      const name = pair.slice(0, eq).trim()
      const value = pair.slice(eq + 1)
      if (!value) this.cookies.delete(name)
      else this.cookies.set(name, value)
    }
  }

  names(): string[] {
    return [...this.cookies.keys()]
  }
}

async function finalUrl(jar: CookieJar, url: string): Promise<string> {
  let current = url
  for (let hop = 0; hop < 8; hop += 1) {
    const response = await fetch(current, {
      headers: { cookie: jar.header() },
      redirect: "manual",
    })
    jar.absorb(response)
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location")
      if (!location) return current
      current = new URL(location, current).href
      continue
    }
    return current
  }
  throw new Error("too many redirects")
}

async function follow(jar: CookieJar, url: string): Promise<Response> {
  let current = url
  for (let hop = 0; hop < 6; hop += 1) {
    const response = await fetch(current, {
      headers: { cookie: jar.header() },
      redirect: "manual",
    })
    jar.absorb(response)
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location")
      if (!location) return response
      current = new URL(location, current).href
      continue
    }
    return response
  }
  throw new Error("too many redirects")
}

async function csrf(origin: string, jar: CookieJar): Promise<string> {
  const response = await fetch(`${origin}/api/auth/csrf`, { headers: { cookie: jar.header() } })
  jar.absorb(response)
  const data = (await response.json()) as { csrfToken?: string }
  assert.equal(response.status, 200)
  assert.ok(data.csrfToken)
  return data.csrfToken
}

async function postAuth(origin: string, jar: CookieJar, action: string, fields: Record<string, string>): Promise<{ url?: string }> {
  const token = await csrf(origin, jar)
  const body = new URLSearchParams({ csrfToken: token, ...fields })
  const response = await fetch(`${origin}/api/auth/${action}`, {
    method: "POST",
    headers: {
      cookie: jar.header(),
      "content-type": "application/x-www-form-urlencoded",
      "X-Auth-Return-Redirect": "1",
    },
    body,
  })
  jar.absorb(response)
  return (await response.json()) as { url?: string }
}

async function signIn(origin: string, email: string): Promise<CookieJar> {
  const jar = new CookieJar()
  const started = await postAuth(origin, jar, "signin/resend", {
    email,
    callbackUrl: `${origin}/account/`,
  })
  assert.ok(started.url, "email sign-in should return a url")
  const linkResponse = await fetch(`${origin}/api/dev/magic-link`)
  const link = (await linkResponse.json()) as { email?: string; url?: string }
  assert.equal(link.email, email)
  assert.ok(link.url)
  console.log(`Magic link for ${email}: ${link.url}`)
  const fresh = new CookieJar()
  await follow(fresh, link.url)
  assert.ok(
    fresh.names().some((name) => name.includes("hsd.session-token")),
    `expected a session cookie, got ${fresh.names().join(", ")}`
  )
  return fresh
}

async function api(
  origin: string,
  jar: CookieJar,
  method: string,
  pathname: string,
  body?: unknown,
  options?: { omitOrigin?: boolean }
): Promise<{ status: number; data: any }> {
  const response = await fetch(`${origin}${pathname}`, {
    method,
    headers: {
      cookie: jar.header(),
      accept: "application/json",
      ...(options?.omitOrigin ? {} : { origin }),
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await response.json().catch(() => ({}))
  return { status: response.status, data }
}

function listen(server: http.Server): Promise<string> {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address()
      if (!address || typeof address === "string") throw new Error("no port")
      resolve(`http://127.0.0.1:${address.port}`)
    })
  })
}

function close(server: http.Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()))
  })
}

async function page(
  html: string,
  url: string,
  session: unknown,
  calls: string[],
  storage?: Record<string, string>,
  health?: { email?: boolean; google?: boolean }
): Promise<JSDOM> {
  const virtualConsole = new VirtualConsole()
  const errors: string[] = []
  virtualConsole.on("jsdomError", (error: Error) => {
    if (!/Could not load link|Not implemented|loading the stylesheet|Could not parse CSS/i.test(String(error))) {
      errors.push(String(error))
    }
  })
  const dom = new JSDOM(html, {
    url,
    runScripts: "dangerously",
    resources: new LocalFiles() as never,
    virtualConsole,
    beforeParse(window) {
      window.addEventListener("error", (event) => {
        errors.push(String(event.error || event.message))
      })
      if (storage) {
        for (const [key, value] of Object.entries(storage)) window.localStorage.setItem(key, value)
      }
      try {
        Object.defineProperty(window.navigator, "clipboard", {
          configurable: true,
          value: { writeText: () => Promise.reject(new Error("blocked")) },
        })
      } catch {
        // Share falls back to the text field when clipboard is missing.
      }
      const writes: { method: string; url: string; body: Record<string, unknown> | null }[] = []
      ;(window as unknown as { __hsdWrites: typeof writes }).__hsdWrites = writes
      window.fetch = (async (input: RequestInfo | URL, init?: { method?: string; body?: string }) => {
        const target = String(input)
        const method = String(init?.method || "GET").toUpperCase()
        calls.push(target)
        let parsed: Record<string, unknown> | null = null
        if (typeof init?.body === "string" && init.body) {
          try {
            parsed = JSON.parse(init.body) as Record<string, unknown>
          } catch {
            parsed = null
          }
        }
        if (target.includes("/api/plans") && method !== "GET") writes.push({ method, url: target, body: parsed })
        if (target.endsWith("/api/health")) {
          if (session === "down") return jsonResponse({ ok: false }, 404)
          return jsonResponse({
            ok: true,
            accounts: true,
            google: health?.google !== false,
            email: health?.email !== false,
          })
        }
        if (target.endsWith("/api/auth/session")) {
          return jsonResponse(session && session !== "down" ? { user: session } : null)
        }
        const planId = target.match(/\/api\/plans\/([0-9a-f-]{36})$/i)?.[1]
        if (planId && session && session !== "down" && (method === "PATCH" || method === "DELETE")) {
          if (method === "DELETE") return jsonResponse({ ok: true })
          const body = parsed || {}
          return jsonResponse({
            plan: {
              id: planId,
              title: typeof body.title === "string" ? body.title : "",
              notes: typeof body.notes === "string" ? body.notes : "",
              items: Array.isArray(body.items) ? body.items : [],
              practiceDate: typeof body.practiceDate === "string" ? body.practiceDate : null,
              teamId: typeof body.teamId === "string" ? body.teamId : null,
            },
          })
        }
        if (target.endsWith("/api/plans") && session && session !== "down") {
          if (method === "GET") {
            return jsonResponse({
              plans: [
                {
                  id: "123e4567-e89b-42d3-a456-426614174111",
                  title: "Older practice",
                  updatedAt: "2026-01-02T12:00:00.000Z",
                  createdAt: "2026-01-02T12:00:00.000Z",
                  items: [],
                  notes: "",
                },
                {
                  id: "123e4567-e89b-42d3-a456-426614174222",
                  title: "Thursday practice",
                  updatedAt: "2026-03-04T15:00:00.000Z",
                  createdAt: "2026-03-01T12:00:00.000Z",
                  items: [{ slug: "cone-weave", minutes: 10, note: "edges" }],
                  notes: "",
                },
                {
                  id: "123e4567-e89b-42d3-a456-426614174333",
                  title: "   ",
                  updatedAt: "2026-02-01T12:00:00.000Z",
                  createdAt: "2026-02-01T12:00:00.000Z",
                  items: [],
                  notes: "",
                },
                {
                  id: "123e4567-e89b-42d3-a456-426614174444",
                  title: '<img src=x onerror="alert(1)">',
                  updatedAt: "2026-02-15T12:00:00.000Z",
                  createdAt: "2026-02-15T12:00:00.000Z",
                  items: [],
                  notes: "",
                },
                {
                  id: "not-a-uuid",
                  title: "Skip me",
                  updatedAt: "2026-04-01T12:00:00.000Z",
                  createdAt: "2026-04-01T12:00:00.000Z",
                },
              ],
            })
          }
          const body = parsed || {}
          return jsonResponse({
            plan: {
              id: "123e4567-e89b-42d3-a456-426614174000",
              title: typeof body.title === "string" ? body.title : "Tuesday",
              notes: typeof body.notes === "string" ? body.notes : "hips low",
              items: Array.isArray(body.items) ? body.items : [{ slug: "cone-weave", minutes: 10, note: "edges" }],
              practiceDate: typeof body.practiceDate === "string" ? body.practiceDate : null,
              teamId: typeof body.teamId === "string" ? body.teamId : null,
            },
          }, 201)
        }
        return jsonResponse({ error: "not found" }, 404)
      }) as typeof window.fetch
    },
  })
  await new Promise<void>((resolve) => {
    if (dom.window.document.readyState === "complete") resolve()
    else dom.window.addEventListener("load", () => resolve())
  })
  await waitFor(() => calls.some((call) => call.includes("/api/health")))
  await new Promise((resolve) => setTimeout(resolve, 50))
  if (errors.length) throw new Error(errors.join("\n"))
  return dom
}

function jsonResponse(data: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
  }
}

class LocalFiles extends ResourceLoader {
  fetch(url: string, _options: Record<string, unknown>): Promise<Buffer> {
    let pathname = decodeURIComponent(new URL(url).pathname)
    const base = "/hockey-skills-and-drills"
    if (pathname === base || pathname.startsWith(`${base}/`)) pathname = pathname.slice(base.length) || "/"
    const relative = pathname.replace(/^\/+/, "")
    if (relative.endsWith(".js") || relative.endsWith(".css")) {
      const file = path.join(root, relative)
      if (fs.existsSync(file)) return Promise.resolve(fs.readFileSync(file))
    }
    return Promise.resolve(Buffer.from(""))
  }
}

function planWrites(dom: JSDOM): { method: string; url: string; body: Record<string, unknown> | null }[] {
  return (dom.window as unknown as { __hsdWrites: { method: string; url: string; body: Record<string, unknown> | null }[] }).__hsdWrites
}

function click(dom: JSDOM, el: Element): void {
  el.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }))
}

async function waitFor(check: () => boolean): Promise<void> {
  const start = Date.now()
  while (!check()) {
    if (Date.now() - start > 4000) throw new Error("timed out waiting for the page")
    await new Promise((resolve) => setTimeout(resolve, 30))
  }
}

async function main(): Promise<void> {
  execSync("python3 scripts/build_site.py", { cwd: root, stdio: "inherit" })
  const home = fs.readFileSync(path.join(root, "index.html"), "utf8")
  assert.match(home, /data-account-slot hidden/)
  assert.doesNotMatch(home, />(Sign in|My plans)</)
  assert.doesNotMatch(home, /Fork or star/)
  assert.doesNotMatch(home, /Add a drill/)
  assert.doesNotMatch(home, /index\.html/)
  assert.match(home, /href="\.\/"/)
  assert.match(home, /href="drills\/cone-weave\/"/)
  assert.match(home, /id="welcome"/)
  assert.match(home, /Start here/)
  assert.match(home, /href="feedback\/">Request a drill or send feedback</)
  assert.match(home, /href="feedback\/">Feedback</)
  assert.match(home, /data-welcome-dismiss/)
  assert.match(home, /Set up your team/)
  assert.match(home, /href="account\/\?next=\/lineups\/">Sign in, create your team and add players</)
  assert.match(home, /class="lineups-nav"/)
  assert.match(home, /data-lineups-nav/)
  assert.match(home, /href="account\/\?next=\/lineups\/&amp;for=lineups">Lineups</)
  const drillPage = fs.readFileSync(path.join(root, "drills/cone-weave/index.html"), "utf8")
  assert.match(drillPage, /href="\.\.\/\.\.\/account\/\?next=\/lineups\/&amp;for=lineups">Lineups</)
  const planHtml = fs.readFileSync(path.join(root, "plan/index.html"), "utf8")
  assert.match(planHtml, /id="plan-save" hidden/)
  assert.match(planHtml, /id="plan-share">Share/)
  assert.match(planHtml, /href="\.\.\/account\/\?next=\/lineups\/&amp;for=lineups">Lineups</)
  assert.doesNotMatch(planHtml, /index\.html/)
  assert.match(planHtml, /"page": "\.\.\/drills\/cone-weave\/"/)
  const accountHtml = fs.readFileSync(path.join(root, "account/index.html"), "utf8")
  assert.doesNotMatch(accountHtml, /index\.html/)
  assert.match(accountHtml, /Privacy/)
  assert.match(accountHtml, /id="account-delete"/)
  assert.match(accountHtml, /id="account-title"/)
  assert.match(accountHtml, /id="account-email-hint"/)
  assert.match(accountHtml, /Email me a link/)
  assert.match(accountHtml, /New here or coming back/)
  for (const banned of ["package.json", "lib/auth.ts", "db/migrations/001_init.sql", ".env", "api/health.ts", "scripts/build_site.py", "drills.json"]) {
    assert.equal(fs.existsSync(path.join(root, "public", banned)), false, banned)
  }
  assert.equal(fs.existsSync(path.join(root, "public/drills/cone-weave.md")), false)
  assert.equal(fs.existsSync(path.join(root, "public/index.html")), true)
  assert.equal(fs.existsSync(path.join(root, "public/media/cone-weave/cone-weave-anim.html")), true)
  assert.equal(fs.existsSync(path.join(root, "public/drills/cone-weave/index.html")), true)
  assert.equal(fs.existsSync(path.join(root, "public/plans/index.html")), true)
  assert.equal(fs.existsSync(path.join(root, "public/feedback/index.html")), true)
  const privacyHtml = fs.readFileSync(path.join(root, "privacy/index.html"), "utf8")
  const privacySource = fs.readFileSync(path.join(root, "scripts/build_site.py"), "utf8")
  const privacySentence = 'Coach\'s notes stay with the team\'s coaches unless you turn on "Include coach\'s notes on the share link" for that lineup.'
  assert.ok(privacyHtml.includes(privacySentence))
  assert.ok(privacySource.includes(privacySentence))
  assert.match(privacyHtml, /shows the players placed on that lineup and the three stars/)
  assert.match(privacyHtml, /Effective December 8, 2026/)
  const feedbackHtml = fs.readFileSync(path.join(root, "feedback/index.html"), "utf8")
  assert.match(feedbackHtml, /id="feedback-form"/)
  assert.match(feedbackHtml, /id="feedback-website"/)
  assert.match(feedbackHtml, /Request a drill or send feedback/)
  assert.doesNotMatch(feedbackHtml, /index\.html/)
  const plansHtml = fs.readFileSync(path.join(root, "plans/index.html"), "utf8")
  assert.match(plansHtml, /href="\.\.\/plan\/">New plan</)
  assert.match(plansHtml, /id="plans-list"/)
  assert.doesNotMatch(plansHtml, /lastName|last name/)
  const siteJs = fs.readFileSync(path.join(root, "js/site.js"), "utf8")
  assert.match(siteJs, /item\("Plans", new URL\("plans\/", rootUrl\)\.href\)/)
  assert.doesNotMatch(siteJs, /item\("Plans", new URL\("plan\/", rootUrl\)\.href\)/)
  assert.match(siteJs, /item\("Feedback", new URL\("feedback\/", rootUrl\)\.href\)/)
  assert.match(siteJs, /hsd-welcome-dismissed/)

  ensureDatabase()
  setAuthEnv()
  execSync("node scripts/migrate.mjs", { cwd: root, stdio: "inherit", env: process.env })
  execSync("node scripts/migrate.mjs", { cwd: root, stdio: "inherit", env: process.env })

  const { closePool, getPool } = await import("../lib/db.js")
  const { resolvePublicUrl, routedUrl } = await import("../lib/base-path.js")
  const { accountsReady, devMagicLinkEnabled, handleAuth, safeRedirectTarget } = await import("../lib/auth.js")
  const { handleAccount, handleEvent } = await import("../lib/routes.js")
  const healthHandler = (await import("../api/health.js")).default
  const plansHandler = (await import("../api/plans.js")).default
  const { handleAdmin } = await import("../lib/admin.js")
  const { handleFeedback } = await import("../lib/feedback.js")
  const { blockedStaticPath } = await import("../lib/static-guard.js")

  await getPool().query("TRUNCATE users CASCADE")
  await getPool().query("TRUNCATE verification_token")
  await getPool().query("TRUNCATE rate_limits")
  await getPool().query("TRUNCATE events")
  await getPool().query("TRUNCATE feedback")
  delete process.env.ADMIN_EMAILS

  const previousSecret = process.env.AUTH_SECRET
  delete process.env.AUTH_SECRET
  assert.equal(accountsReady(), false)
  process.env.AUTH_SECRET = previousSecret

  process.env.BASE_PATH = "/hockey-skills-and-drills"
  process.env.CANONICAL_HOST = "derekbraid.com"
  const rewritten = resolvePublicUrl(
    new Request("https://proj.vercel.app/api/auth/session", {
      headers: { "x-forwarded-host": "derekbraid.com", "x-forwarded-proto": "https" },
    })
  )
  assert.equal(rewritten.origin, "https://derekbraid.com")
  assert.equal(rewritten.basePath, "/hockey-skills-and-drills")
  assert.equal(rewritten.url.pathname, "/hockey-skills-and-drills/api/auth/session")
  const direct = resolvePublicUrl(new Request("https://proj.vercel.app/api/health"))
  assert.equal(direct.basePath, "")
  assert.equal(direct.url.pathname, "/api/health")
  delete process.env.BASE_PATH
  delete process.env.CANONICAL_HOST

  const vercelConfig = JSON.parse(fs.readFileSync(path.join(root, "vercel.json"), "utf8")) as {
    outputDirectory?: string
    redirects: { source: string; destination: string; permanent: boolean }[]
    rewrites: { source: string; destination: string }[]
    headers?: { source: string; headers: { key: string; value: string }[] }[]
  }
  assert.equal(vercelConfig.redirects[0].source, "/index.html")
  assert.equal(vercelConfig.redirects[0].destination, "/")
  assert.equal(vercelConfig.redirects[0].permanent, true)
  assert.equal(vercelConfig.redirects[1].source, "/:path*/index.html")
  assert.equal(vercelConfig.redirects[1].destination, "/:path*/")
  assert.equal(vercelConfig.redirects[1].permanent, true)
  assert.equal(vercelConfig.rewrites[0].source, "/api/auth/:path*/")
  assert.equal(vercelConfig.rewrites[1].destination, "/api/auth/handler?__auth=:path*")
  assert.ok(vercelConfig.rewrites.some((rule) => rule.source === "/api/plans/:id/" && rule.destination === "/api/plans?__plan=:id"))
  assert.ok(vercelConfig.rewrites.some((rule) => rule.source === "/api/plans/:id" && rule.destination === "/api/plans?__plan=:id"))
  assert.equal(vercelConfig.rewrites.some((rule) => rule.destination.includes("/api/plans/item")), false)
  assert.ok(vercelConfig.rewrites.some((rule) => rule.source === "/api/health/"))
  assert.ok(vercelConfig.rewrites.some((rule) => rule.source === "/api/dev/magic-link" && rule.destination === "/api/health?__dev=magic-link"))
  assert.ok(vercelConfig.rewrites.some((rule) => rule.source === "/api/dev/magic-link/" && rule.destination === "/api/health?__dev=magic-link"))
  assert.ok(vercelConfig.rewrites.some((rule) => rule.source === "/api/account/" && rule.destination === "/api/account"))
  assert.deepEqual(apiFunctionFiles().sort(), [
    "account.ts",
    "admin.ts",
    "auth/handler.ts",
    "event.ts",
    "feedback.ts",
    "health.ts",
    "lineups.ts",
    "plans.ts",
  ])
  assert.equal(vercelConfig.outputDirectory, "public")
  const headerGroups = vercelConfig.headers || []
  const allHeaders = headerGroups.flatMap((group) => group.headers)
  const csp = allHeaders.find((header) => header.key === "Content-Security-Policy" && header.value.includes("frame-ancestors 'self'"))
  assert.ok(csp)
  assert.match(csp.value, /googleusercontent\.com/)
  assert.match(csp.value, /font-src 'self'/)
  assert.match(csp.value, /script-src 'self' 'unsafe-inline'/)
  assert.match(csp.value, /frame-ancestors 'self'/)
  assert.match(csp.value, /frame-src 'self' https:\/\/www\.youtube-nocookie\.com/)
  assert.match(allHeaders.map((header) => header.key).join(" "), /X-Content-Type-Options/)
  assert.match(allHeaders.map((header) => header.key).join(" "), /Referrer-Policy/)
  assert.match(allHeaders.map((header) => header.key).join(" "), /Permissions-Policy/)
  assert.match(allHeaders.map((header) => header.key).join(" "), /X-Frame-Options/)
  assert.match(allHeaders.map((header) => header.key).join(" "), /Strict-Transport-Security/)
  assert.equal(blockedStaticPath("/lib/auth.ts"), true)
  assert.equal(blockedStaticPath("/package.json"), true)
  assert.equal(blockedStaticPath("/db/migrations/001_init.sql"), true)
  assert.equal(blockedStaticPath("/.env"), true)
  assert.equal(blockedStaticPath("/.env.local"), true)
  assert.equal(blockedStaticPath("/api/health.ts"), true)
  assert.equal(blockedStaticPath("/scripts/test_accounts.ts"), true)
  assert.equal(blockedStaticPath("/drills/cone-weave.md"), true)
  assert.equal(blockedStaticPath("/"), false)
  assert.equal(blockedStaticPath("/api/plans"), false)
  assert.equal(blockedStaticPath("/api/health"), false)
  assert.equal(blockedStaticPath("/media/cone-weave/cone-weave-anim.html"), false)
  assert.equal(blockedStaticPath("/js/site.js"), false)
  const authSource = fs.readFileSync(path.join(root, "lib/auth.ts"), "utf8")
  assert.doesNotMatch(authSource, /allowDangerousEmailAccountLinking/)
  assert.match(authSource, /RESEND_API_KEY/)
  assert.equal(safeRedirectTarget("https://evil.example/phish", "https://hockey.derekbraid.com"), "https://hockey.derekbraid.com")
  assert.equal(safeRedirectTarget("//evil.example", "https://hockey.derekbraid.com"), "https://hockey.derekbraid.com")
  assert.equal(safeRedirectTarget("/account/", "https://hockey.derekbraid.com"), "https://hockey.derekbraid.com/account/")
  assert.equal(
    safeRedirectTarget("https://hockey.derekbraid.com/plan/index.html", "https://hockey.derekbraid.com"),
    "https://hockey.derekbraid.com/plan/"
  )

  const hintedAuth = routedUrl(
    new Request("https://hockey-skills-and-drills.vercel.app/api/auth/handler?__auth=signin%2Fgoogle&callbackUrl=%2Faccount%2F")
  )
  assert.equal(hintedAuth.pathname, "/api/auth/signin/google")
  assert.equal(hintedAuth.searchParams.get("__auth"), null)
  assert.equal(hintedAuth.searchParams.get("callbackUrl"), "/account/")
  const hintedCallback = routedUrl(
    new Request("https://hockey-skills-and-drills.vercel.app/api/auth/handler?__auth=callback/google/&code=abc&state=xyz")
  )
  assert.equal(hintedCallback.pathname, "/api/auth/callback/google")
  assert.equal(hintedCallback.searchParams.get("code"), "abc")
  assert.equal(hintedCallback.searchParams.get("state"), "xyz")
  const hintedPlan = routedUrl(
    new Request("https://hockey.derekbraid.com/api/plans?__plan=123e4567-e89b-42d3-a456-426614174000")
  )
  assert.equal(hintedPlan.pathname, "/api/plans/123e4567-e89b-42d3-a456-426614174000")
  assert.equal(hintedPlan.searchParams.get("__plan"), null)
  const untouched = routedUrl(new Request("https://hockey.derekbraid.com/api/auth/csrf"))
  assert.equal(untouched.pathname, "/api/auth/csrf")
  const rejected = routedUrl(new Request("https://hockey.derekbraid.com/api/auth/handler?__auth=../health"))
  assert.equal(rejected.pathname, "/api/auth/handler")

  process.env.CANONICAL_HOST = "hockey.derekbraid.com"
  const customDomain = resolvePublicUrl(
    new Request("https://hockey-skills-and-drills.vercel.app/api/auth/handler?__auth=callback/google", {
      headers: { "x-forwarded-host": "hockey.derekbraid.com", "x-forwarded-proto": "https" },
    })
  )
  assert.equal(customDomain.basePath, "")
  assert.equal(customDomain.url.href, "https://hockey.derekbraid.com/api/auth/callback/google")
  delete process.env.CANONICAL_HOST

  const server = http.createServer(async (req, res) => {
    const host = req.headers.host || "127.0.0.1"
    const headers = new Headers()
    for (const [key, value] of Object.entries(req.headers)) {
      if (value === undefined) continue
      if (key === "host" || key === "connection" || key === "content-length" || key === "transfer-encoding") continue
      if (Array.isArray(value)) value.forEach((item) => headers.append(key, item))
      else headers.set(key, value)
    }
    const request = new Request(`http://${host}${req.url}`, {
      method: req.method,
      headers,
      body: req.method === "GET" || req.method === "HEAD" ? undefined : new Uint8Array(await readBody(req)),
    })
    const url = new URL(request.url)
    let response: Response
    const pathname = url.pathname
    if (pathname === "/api/health") response = healthHandler.fetch(request)
    else if (pathname === "/api/dev/magic-link") {
      const rewritten = new URL(request.url)
      rewritten.pathname = "/api/health"
      rewritten.searchParams.set("__dev", "magic-link")
      response = healthHandler.fetch(new Request(rewritten, request))
    } else if (pathname === "/api/plans" || pathname.startsWith("/api/plans/")) response = await plansHandler.fetch(request)
    else if (pathname === "/api/account") response = await handleAccount(request)
    else if (pathname.startsWith("/api/auth/")) response = await handleAuth(request)
    else if (pathname === "/api/event") response = await handleEvent(request)
    else if (pathname === "/api/feedback") response = await handleFeedback(request)
    else if (pathname === "/admin" || pathname === "/admin/") response = await handleAdmin(request)
    else response = new Response("Not found", { status: 404 })
    res.statusCode = response.status
    response.headers.forEach((value, key) => {
      if (key === "set-cookie") return
      res.setHeader(key, value)
    })
    const cookies = response.headers.getSetCookie?.() ?? []
    if (cookies.length) res.setHeader("set-cookie", cookies)
    const buffer = Buffer.from(await response.arrayBuffer())
    res.end(buffer)
  })
  const origin = await listen(server)

  try {
    const health = await fetch(`${origin}/api/health`)
    const healthBody = await health.json()
    assert.deepEqual(healthBody, { ok: true, accounts: true, google: true, email: true })

    const anon = await api(origin, new CookieJar(), "GET", "/api/plans")
    assert.equal(anon.status, 401)

    process.env.BASE_PATH = "/hockey-skills-and-drills"
    process.env.CANONICAL_HOST = "127.0.0.1"
    const googleJar = new CookieJar()
    const google = await postAuth(origin, googleJar, "signin/google", { callbackUrl: `${origin}/account/` })
    assert.ok(google.url)
    const googleUrl = new URL(google.url)
    assert.equal(googleUrl.origin, "https://accounts.google.com")
    const redirectUri = googleUrl.searchParams.get("redirect_uri") || ""
    assert.equal(redirectUri, `${origin}/hockey-skills-and-drills/api/auth/callback/google`)
    const viaRewrite = await postAuth(origin, googleJar, "handler?__auth=signin/google", {
      callbackUrl: `${origin}/account/`,
    })
    assert.ok(viaRewrite.url)
    assert.equal(new URL(viaRewrite.url).searchParams.get("redirect_uri"), redirectUri)
    const csrfResponse = await fetch(`${origin}/api/auth/csrf`)
    const setCookie = csrfResponse.headers.getSetCookie?.().join("\n") || ""
    assert.match(setCookie, /hsd\.csrf-token=/)
    assert.match(setCookie, /Path=\//)
    assert.doesNotMatch(setCookie, /Domain=/i)
    delete process.env.BASE_PATH
    delete process.env.CANONICAL_HOST

    const coachA = await signIn(origin, "coach-a@example.com")
    const sessionA = await api(origin, coachA, "GET", "/api/auth/session")
    assert.equal(sessionA.status, 200)
    assert.equal(sessionA.data.user.email, "coach-a@example.com")
    const userId = sessionA.data.user.id as string

    const created = await api(origin, coachA, "POST", "/api/plans", {
      user_id: "00000000-0000-4000-8000-000000000000",
      title: "Tuesday practice",
      notes: "Keep the goalies in.",
      items: [
        { slug: "cone-weave", minutes: 10, note: "edges" },
        { slug: "stops-and-starts", minutes: 5, note: "" },
      ],
    })
    assert.equal(created.status, 201)
    const planId = created.data.plan.id as string
    assert.equal(created.data.plan.title, "Tuesday practice")
    assert.equal(created.data.plan.items[0].minutes, 10)
    assert.equal(created.data.plan.user_id, undefined)
    const owner = await getPool().query("SELECT user_id FROM plans WHERE id = $1", [planId])
    assert.equal(owner.rows[0].user_id, userId)

    const listed = await api(origin, coachA, "GET", "/api/plans")
    assert.equal(listed.data.plans.length, 1)
    assert.equal(listed.data.plans[0].drillCount, 2)
    assert.equal(listed.data.plans[0].totalMinutes, 15)

    const viaItem = await api(origin, coachA, "GET", `/api/plans?__plan=${planId}`)
    assert.equal(viaItem.status, 200)
    assert.equal(viaItem.data.plan.title, "Tuesday practice")

    const renamed = await api(origin, coachA, "PATCH", `/api/plans/${planId}`, { title: "Thursday practice" })
    assert.equal(renamed.status, 200)
    assert.equal(renamed.data.plan.title, "Thursday practice")
    assert.equal(renamed.data.plan.items.length, 2)

    const bad = await api(origin, coachA, "POST", "/api/plans", {
      title: "x".repeat(81),
      items: [],
    })
    assert.equal(bad.status, 400)
    const empty = await api(origin, coachA, "POST", "/api/plans", { title: "", notes: "", items: [] })
    assert.equal(empty.status, 400)
    const minutes = await api(origin, coachA, "POST", "/api/plans", {
      title: "Long",
      items: [{ slug: "cone-weave", minutes: 181, note: "" }],
    })
    assert.equal(minutes.status, 400)
    const injected = await api(origin, coachA, "POST", "/api/plans", {
      title: "'; DROP TABLE plans; --",
      items: [{ slug: "cone-weave", minutes: null, note: "still here" }],
    })
    assert.equal(injected.status, 201)
    const stillThere = await api(origin, coachA, "GET", "/api/plans")
    assert.ok(stillThere.data.plans.length >= 2)

    const coachB = await signIn(origin, "coach-b@example.com")
    const foreignList = await api(origin, coachB, "GET", "/api/plans")
    assert.deepEqual(foreignList.data.plans, [])
    const foreignGet = await api(origin, coachB, "GET", `/api/plans/${planId}`)
    assert.equal(foreignGet.status, 404)
    const foreignPatch = await api(origin, coachB, "PATCH", `/api/plans/${planId}`, { title: "Stolen" })
    assert.equal(foreignPatch.status, 404)
    const foreignDelete = await api(origin, coachB, "DELETE", `/api/plans/${planId}`)
    assert.equal(foreignDelete.status, 404)
    const stillMine = await api(origin, coachA, "GET", `/api/plans/${planId}`)
    assert.equal(stillMine.status, 200)
    assert.equal(stillMine.data.plan.title, "Thursday practice")

    const removed = await api(origin, coachA, "DELETE", `/api/plans/${planId}`)
    assert.equal(removed.status, 200)
    const gone = await api(origin, coachA, "GET", `/api/plans/${planId}`)
    assert.equal(gone.status, 404)

    // Usage events: server-side rows for sign-in and plan writes.
    const serverEvents = await getPool().query(
      "SELECT name, user_id, plan_id, props FROM events WHERE user_id = $1 ORDER BY id",
      [userId]
    )
    const serverNames = serverEvents.rows.map((row) => row.name)
    assert.ok(serverNames.includes("sign_in"))
    assert.ok(serverNames.includes("plan_create"))
    assert.ok(serverNames.includes("plan_save"))
    assert.ok(serverNames.includes("plan_delete"))
    assert.equal(serverEvents.rows.find((row) => row.name === "plan_create")?.plan_id, planId)

    // Browser beacon: validated, write-only, and same-origin only.
    const anonKey = "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6"
    const beacon = (body: unknown, headers: Record<string, string> = { origin }) =>
      fetch(`${origin}/api/event`, { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) })
    const viewed = await beacon({ name: "drill_view", anon: anonKey, drill: "cone-weave", email: "leak@example.com", props: { x: 1 } })
    assert.equal(viewed.status, 204)
    assert.equal(await viewed.text(), "")
    const viewRow = await getPool().query("SELECT * FROM events WHERE name = 'drill_view' ORDER BY id DESC LIMIT 1")
    assert.equal(viewRow.rows[0].anon_id, anonKey)
    assert.equal(viewRow.rows[0].drill_slug, "cone-weave")
    assert.equal(viewRow.rows[0].user_id, null)
    assert.doesNotMatch(JSON.stringify(viewRow.rows[0]), /leak@example\.com/)
    assert.equal((await beacon({ name: "page_view", anon: anonKey, page: "home" })).status, 204)
    assert.equal((await beacon({ name: "page_view", anon: anonKey, page: "<script>" })).status, 204)
    const pageRow = await getPool().query("SELECT props FROM events WHERE name = 'page_view' ORDER BY id DESC LIMIT 1")
    assert.deepEqual(pageRow.rows[0].props, { page: "other" })
    assert.equal((await beacon({ name: "sign_in", anon: anonKey })).status, 400)
    assert.equal((await beacon({ name: "plan_create", anon: anonKey })).status, 400)
    assert.equal((await beacon({ name: "drill_view", anon: "short", drill: "cone-weave" })).status, 400)
    assert.equal((await beacon({ name: "drill_view", anon: anonKey, drill: "../etc" })).status, 400)
    assert.equal((await beacon({ name: "drill_view", anon: anonKey })).status, 400)
    assert.equal((await beacon("not json")).status, 400)
    assert.equal((await beacon({ name: "page_view", anon: anonKey, pad: "x".repeat(3000) })).status, 413)
    assert.equal((await beacon({ name: "page_view", anon: anonKey }, {})).status, 403)
    assert.equal((await beacon({ name: "page_view", anon: anonKey }, { origin: "https://evil.example" })).status, 403)
    assert.equal(
      (await beacon({ name: "page_view", anon: anonKey }, { "sec-fetch-site": "same-origin" })).status,
      204
    )
    const readAttempt = await fetch(`${origin}/api/event`)
    assert.equal(readAttempt.status, 405)
    assert.equal(await readAttempt.text(), "")
    const signedBeacon = await beacon(
      { name: "drill_add_to_plan", anon: anonKey, drill: "stops-and-starts" },
      { origin, cookie: coachA.header() }
    )
    assert.equal(signedBeacon.status, 204)
    const addRow = await getPool().query("SELECT user_id FROM events WHERE name = 'drill_add_to_plan' ORDER BY id DESC LIMIT 1")
    assert.equal(addRow.rows[0].user_id, userId)
    const piiColumns = await getPool().query(
      "SELECT column_name FROM information_schema.columns WHERE table_name = 'events' ORDER BY column_name"
    )
    assert.deepEqual(
      piiColumns.rows.map((row) => row.column_name),
      ["anon_id", "created_at", "drill_slug", "id", "name", "plan_id", "props", "user_id"]
    )

    // Admin dashboard: 404 unless the session email is in ADMIN_EMAILS.
    const adminGet = (jar: CookieJar, pathname = "/admin") =>
      fetch(`${origin}${pathname}`, { headers: { cookie: jar.header() }, redirect: "manual" })
    const noAdminsSet = await adminGet(coachA)
    assert.equal(noAdminsSet.status, 404)
    process.env.ADMIN_EMAILS = " Coach-A@Example.com , other@example.com"
    const signedOutAdmin = await adminGet(new CookieJar())
    assert.equal(signedOutAdmin.status, 404)
    assert.equal(await signedOutAdmin.text(), "Not found")
    const coachBAdmin = await adminGet(coachB)
    assert.equal(coachBAdmin.status, 404)
    assert.doesNotMatch(await coachBAdmin.text(), /coach-a@example\.com/)
    const forged = await fetch(`${origin}/admin`, { headers: { cookie: "__Host-hsd.session-token=forged; hsd.session-token=forged" } })
    assert.equal(forged.status, 404)
    const adminPage = await adminGet(coachA, "/admin/")
    assert.equal(adminPage.status, 200)
    assert.equal(adminPage.headers.get("x-robots-tag"), "noindex, nofollow")
    assert.match(adminPage.headers.get("cache-control") || "", /no-store/)
    const adminHtml = await adminPage.text()
    assert.match(adminHtml, /<meta name="robots" content="noindex, nofollow">/)
    assert.match(adminHtml, /Site stats/)
    assert.match(adminHtml, /Last 7 days/)
    assert.match(adminHtml, /coach-b@example\.com/)
    assert.match(adminHtml, /Include my activity/)
    // The cone-weave view came from a browser later seen signed in as the admin,
    // so it is hidden by default, and the admin is left out of the coach list.
    assert.doesNotMatch(adminHtml, /Cone weave/)
    assert.equal(adminHtml.split("coach-a@example.com").length - 1, 1)

    // Admin session: flagged at insert, and told (only itself) it is an admin.
    const adminSession = await api(origin, coachA, "GET", "/api/auth/session")
    assert.equal(adminSession.data.user.admin, true)
    const coachBSession = await api(origin, coachB, "GET", "/api/auth/session")
    assert.equal(coachBSession.data.user.admin, undefined)
    assert.doesNotMatch(JSON.stringify(coachBSession.data), /coach-a|other@example/)
    const adminAnon = "adminbrowser000000000000"
    assert.equal(
      (await beacon({ name: "drill_view", anon: adminAnon, drill: "full-ice-figure-8-shot" }, { origin, cookie: coachA.header() })).status,
      204
    )
    const flagged = await getPool().query("SELECT props, user_id FROM events WHERE anon_id = $1", [adminAnon])
    assert.equal(flagged.rows[0].props.admin, true)
    // Same browser later signed out: still hidden.
    assert.equal((await beacon({ name: "drill_view", anon: adminAnon, drill: "defend-the-cone" })).status, 204)
    // A real coach's browser and a box test beacon.
    assert.equal((await beacon({ name: "drill_view", anon: "realcoach0000000000000", drill: "puck-protection-race" })).status, 204)
    assert.equal((await beacon({ name: "drill_view", anon: "boxcheck00000000000000", drill: "box-test-drill" })).status, 204)
    const hidden = await (await adminGet(coachA)).text()
    assert.match(hidden, /Puck protection race/)
    assert.doesNotMatch(hidden, /Full ice figure 8 shot|Defend the cone|Box test drill|Cone weave/)
    const included = await (await adminGet(coachA, "/admin/?include_admin=1")).text()
    assert.match(included, /Including your activity/)
    assert.match(included, /Full ice figure 8 shot/)
    assert.match(included, /Defend the cone/)
    assert.match(included, /Cone weave/)
    assert.doesNotMatch(included, /Box test drill/)
    assert.match(included, /coach-a@example\.com <span class="tag">admin<\/span>/)
    assert.match(adminHtml, /vercel\.com\/debraids-projects\/hockey-skills-and-drills\/analytics/)
    assert.doesNotMatch(adminHtml, /<script/i)
    assert.equal((await fetch(`${origin}/admin`, { method: "POST", headers: { cookie: coachA.header() } })).status, 404)
    assert.match(adminHtml, /No notes yet/)
    assert.doesNotMatch(adminHtml, /Need a half-ice give-and-go/)

    // Public feedback form. Notes are stored privately and shown only on /admin.
    const feedbackHeaders = { origin, "content-type": "application/json", "x-forwarded-for": "203.0.113.10" }
    const postFeedback = (body: unknown, headers: Record<string, string> = feedbackHeaders) =>
      fetch(`${origin}/api/feedback`, {
        method: "POST",
        headers,
        body: typeof body === "string" ? body : JSON.stringify(body),
      })
    const saved = await postFeedback({
      kind: "drill",
      message: "Need a half-ice give-and-go for U11.",
      email: "coach-note@example.com",
      age_group: "U11",
    })
    assert.equal(saved.status, 201)
    assert.deepEqual(await saved.json(), { ok: true })
    const missing = await postFeedback({ kind: "drill", message: "   " })
    assert.equal(missing.status, 400)
    const badKind = await postFeedback({ kind: "other", message: "Please add this." })
    assert.equal(badKind.status, 400)
    const badEmail = await postFeedback({ kind: "feedback", message: "Loved the animations.", email: "not-an-email" })
    assert.equal(badEmail.status, 400)
    const badAge = await postFeedback({ kind: "bug", message: "The QR was blank.", age_group: "Peewee" })
    assert.equal(badAge.status, 400)
    const tooLong = await postFeedback({ kind: "feedback", message: "x".repeat(2001) })
    assert.equal(tooLong.status, 400)
    const honeypot = await postFeedback({
      kind: "bug",
      message: "Ignore this bot.",
      website: "https://spam.example",
    })
    assert.equal(honeypot.status, 200)
    assert.deepEqual(await honeypot.json(), { ok: true })
    const feedbackNoOrigin = await postFeedback({ kind: "feedback", message: "Hello" }, { "content-type": "application/json" })
    assert.equal(feedbackNoOrigin.status, 403)
    const getAttempt = await fetch(`${origin}/api/feedback`)
    assert.equal(getAttempt.status, 405)
    const getBody = await getAttempt.text()
    assert.doesNotMatch(getBody, /Need a half-ice give-and-go|coach-note@example.com/)
    const hiddenNote = await adminGet(coachB)
    assert.equal(hiddenNote.status, 404)
    assert.doesNotMatch(await hiddenNote.text(), /Need a half-ice give-and-go|coach-note@example.com/)
    const adminNotes = await (await adminGet(coachA)).text()
    assert.match(adminNotes, /Need a half-ice give-and-go for U11/)
    assert.match(adminNotes, /coach-note@example.com/)
    assert.match(adminNotes, /Request a drill/)
    assert.match(adminNotes, />U11</)
    assert.doesNotMatch(adminNotes, /Ignore this bot/)
    const columns = await getPool().query(
      "SELECT column_name FROM information_schema.columns WHERE table_name = 'feedback' ORDER BY column_name"
    )
    assert.deepEqual(
      columns.rows.map((row) => row.column_name),
      ["age_group", "created_at", "email", "id", "kind", "message", "user_id"]
    )
    const stored = await getPool().query("SELECT kind, message, email, age_group FROM feedback")
    assert.equal(stored.rows.length, 1)
    assert.deepEqual(stored.rows[0], {
      kind: "drill",
      message: "Need a half-ice give-and-go for U11.",
      email: "coach-note@example.com",
      age_group: "U11",
    })
    for (let i = 0; i < 4; i += 1) {
      const extra = await postFeedback({ kind: "feedback", message: `Another note ${i + 2}.` })
      assert.equal(extra.status, 201, `feedback ${i + 2}`)
    }
    const overLimit = await postFeedback({ kind: "feedback", message: "This should be limited." })
    assert.equal(overLimit.status, 429)

    // Lineup schedules stay on their own team feeds. Everyone except an admin gets 404.
    const { handleLineups } = await import("../lib/lineup-routes.js")
    const { clearScheduleCache } = await import("../lib/schedule.js")
    const { SELECT_ICS, STARS_ICS, SELECT_FEED, STARS_FEED } = await import("./schedule_fixtures.js")
    const { parseGames } = await import("../lib/schedule.js")
    const realFetch = globalThis.fetch
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url
      if (url === SELECT_FEED) return new Response(SELECT_ICS, { status: 200 })
      if (url === STARS_FEED) return new Response(STARS_ICS, { status: 200 })
      return realFetch(input, init)
    }) as typeof fetch
    clearScheduleCache()
    try {
      const lineupRequest = (jar: CookieJar | null, query: string, method = "GET", body?: unknown) =>
        handleLineups(
          new Request(`${origin}/api/lineups?${query}`, {
            method,
            headers: {
              ...(jar ? { cookie: jar.header() } : {}),
              ...(method !== "GET" && method !== "HEAD" ? { origin } : {}),
              ...(body !== undefined ? { "content-type": "application/json" } : {}),
            },
            body: body !== undefined ? JSON.stringify(body) : undefined,
          })
        )
      const privateRoutes = ["select", "stars"].flatMap((team) => [
        `__lu=edit&__team=${team}&__id=new`,
        `__lu=list&__team=${team}`,
        `__lu=roster&__team=${team}`,
        `__lu=api-collection&__team=${team}`,
        `__lu=api-roster&__team=${team}`,
      ])
      for (const query of privateRoutes) {
        for (const jar of [null, coachB, new CookieJar()]) {
          const hidden = await lineupRequest(jar, query)
          assert.equal(hidden.status, 404, query)
          assert.equal(await hidden.text(), "Not found")
        }
        const forged = await handleLineups(
          new Request(`${origin}/api/lineups?${query}`, { headers: { cookie: "hsd.session-token=forged" } })
        )
        assert.equal(forged.status, 404, query)
      }
      const blockedWrite = await lineupRequest(coachB, "__lu=api-collection&__team=select", "POST", { title: "Should not save" })
      assert.equal(blockedWrite.status, 404)
      const nextOf = (ics: string) => {
        const cutoff = Date.now() - 60 * 60 * 1000
        return parseGames(ics).filter((game) => Date.parse(game.start) >= cutoff).slice(0, 6)
      }
      const selectNext = nextOf(SELECT_ICS)
      const starsNext = nextOf(STARS_ICS)
      const selectPage = await lineupRequest(coachA, "__lu=edit&__team=select&__id=new")
      const starsPage = await lineupRequest(coachA, "__lu=edit&__team=stars&__id=new")
      assert.equal(selectPage.status, 200)
      assert.equal(starsPage.status, 200)
      assert.match(selectPage.headers.get("cache-control") || "", /no-store/)
      assert.equal(selectPage.headers.get("x-robots-tag"), "noindex, nofollow")
      const selectBody = await selectPage.text()
      const starsBody = await starsPage.text()
      assert.match(selectBody, /data-team="select"/)
      assert.match(selectBody, /Include coach's notes on the share link/)
      assert.match(selectBody, /three stars show on the share link/)
      assert.doesNotMatch(selectBody, /also shown on the share link/)
      assert.match(selectBody, /id="lu-share-notes"/)
      assert.doesNotMatch(selectBody, /id="lu-share-notes"[^>]*checked/)
      assert.match(starsBody, /data-team="stars"/)
      assert.match(selectBody, /U11 Select/)
      assert.match(starsBody, /U11 Stars/)
      if (selectNext.length) {
        assert.match(selectBody, new RegExp(`value="${selectNext[0].label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`))
        assert.match(selectBody, /id="lu-game"/)
        assert.equal(starsBody.includes(selectNext[0].label), false)
      } else {
        assert.match(selectBody, /No upcoming games on the team schedule/)
        assert.doesNotMatch(selectBody, /id="lu-game"/)
      }
      if (starsNext.length) {
        assert.match(starsBody, new RegExp(`value="${starsNext[0].label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`))
        assert.equal(selectBody.includes(starsNext[0].label), false)
      } else {
        assert.match(starsBody, /No upcoming games on the team schedule/)
      }
      const createdSelect = await lineupRequest(coachA, "__lu=api-collection&__team=select", "POST", {
        title: selectNext[0]?.label || "Select only",
      })
      assert.equal(createdSelect.status, 201)
      const createdBody = (await createdSelect.json()) as { lineup: { id: string; title: string; teamId: string } }
      assert.equal(createdBody.lineup.teamId, "select")
      const starsList = await lineupRequest(coachA, "__lu=api-collection&__team=stars")
      const starsListBody = (await starsList.json()) as { lineups: { id: string }[] }
      assert.equal(starsListBody.lineups.some((lineup) => lineup.id === createdBody.lineup.id), false)
      const selectList = await lineupRequest(coachA, "__lu=api-collection&__team=select")
      const selectListBody = (await selectList.json()) as { lineups: { id: string }[] }
      assert.equal(selectListBody.lineups.some((lineup) => lineup.id === createdBody.lineup.id), true)
      const shared = await lineupRequest(coachA, `__lu=api-share&__id=${createdBody.lineup.id}`, "POST", {})
      assert.equal(shared.status, 200)
      const shareBody = (await shared.json()) as { shareToken: string }
      const publicView = await lineupRequest(null, `__lu=view&__t=${shareBody.shareToken}`)
      assert.equal(publicView.status, 200)
      const publicHtml = await publicView.text()
      assert.ok(publicHtml.includes(createdBody.lineup.title))
      assert.match(publicHtml, /class="lineups-nav" data-lineups-nav href="\/lineups\/">Lineups</)
      assert.doesNotMatch(publicHtml, /id="lu-add"|id="lu-game"|Skater/)
      const missingShare = await lineupRequest(null, "__lu=view&__t=not-a-real-token-value-here")
      assert.equal(missingShare.status, 404)
      const removed = await lineupRequest(coachA, `__lu=api-item&__id=${createdBody.lineup.id}`, "DELETE")
      assert.equal(removed.status, 200)
    } finally {
      globalThis.fetch = realFetch
      clearScheduleCache()
    }
    // Any signed-in coach can own a team. Non-members get 404. Share links stay public.
    const { handleLineups: teamRoutes } = await import("../lib/lineup-routes.js")
    const { emailReady, magicLinkMessage } = await import("../lib/auth.js")
    const mail = magicLinkMessage(
      "https://hockey.derekbraid.com/api/auth/callback/resend?callbackUrl=%2Flineups%2F&token=abc&email=coach%40example.com"
    )
    assert.match(mail.subject, /Hockey Skills & Drills/)
    assert.match(mail.text, /create your free account or sign in/i)
    assert.match(mail.html, /create your free account or sign in/i)
    assert.match(mail.html, /callbackUrl=%2Flineups%2F&amp;token=abc&amp;email=/)
    const teamRequest = (jar: CookieJar | null, query: string, method = "GET", body?: unknown) =>
      teamRoutes(
        new Request(`${origin}/api/lineups?${query}`, {
          method,
          headers: {
            ...(jar ? { cookie: jar.header() } : {}),
            ...(method !== "GET" && method !== "HEAD" ? { origin } : {}),
            ...(body !== undefined ? { "content-type": "application/json" } : {}),
          },
          body: body !== undefined ? JSON.stringify(body) : undefined,
        })
      )
    const freshCoach = await signIn(origin, "coach-d@example.com")
    const emptyTeams = await teamRequest(freshCoach, "__lu=teams")
    assert.equal(emptyTeams.status, 200)
    const emptyHtml = await emptyTeams.text()
    assert.match(emptyHtml, /Create your first team/)
    assert.match(emptyHtml, /class="lineups-nav"/)
    const unsignedTeams = await teamRequest(null, "__lu=teams")
    assert.equal(unsignedTeams.status, 302)
    assert.equal(unsignedTeams.headers.get("location"), "/account/?next=%2Flineups%2F&for=lineups")
    assert.match(unsignedTeams.headers.get("cache-control") || "", /no-store/)
    const unsignedRosters = await teamRequest(null, "__lu=rosters")
    assert.equal(unsignedRosters.status, 302)
    assert.equal(unsignedRosters.headers.get("location"), "/account/?next=%2Flineups%2Frosters%2F&for=lineups")
    assert.equal((await teamRequest(null, "__lu=api-my-teams")).status, 404)
    assert.equal((await teamRequest(null, "__lu=teams", "POST", {})).status, 404)
    assert.equal((await teamRequest(null, "__lu=list&__team=stars")).status, 404)
    process.env.BASE_PATH = "/hockey-skills-and-drills"
    process.env.CANONICAL_HOST = "127.0.0.1"
    const basedTeams = await teamRequest(null, "__lu=teams")
    assert.equal(
      basedTeams.headers.get("location"),
      "/hockey-skills-and-drills/account/?next=%2Fhockey-skills-and-drills%2Flineups%2F&for=lineups"
    )
    delete process.env.BASE_PATH
    delete process.env.CANONICAL_HOST
    const createdTeam = await teamRequest(coachB, "__lu=api-my-teams", "POST", {
      name: "River Otters",
      ageGroup: "U11",
      season: "2026-27",
      scheduleUrl: "webcal://example.com/otters.ics",
    })
    assert.equal(createdTeam.status, 201)
    const teamBody = (await createdTeam.json()) as { team: { id: string; name: string; scheduleUrl: string; role: string } }
    assert.equal(teamBody.team.name, "River Otters")
    assert.equal(teamBody.team.role, "owner")
    assert.equal(teamBody.team.scheduleUrl, "https://example.com/otters.ics")
    const teamId = teamBody.team.id
    const onlyMine = await teamRequest(coachB, "__lu=api-my-teams")
    const onlyMineBody = (await onlyMine.json()) as { teams: { id: string }[] }
    assert.deepEqual(onlyMineBody.teams.map((team) => team.id), [teamId])
    for (const jar of [null, coachA, freshCoach]) {
      for (const query of [
        `__lu=list&__team=${teamId}`,
        `__lu=roster&__team=${teamId}`,
        `__lu=api-roster&__team=${teamId}`,
        `__lu=api-roster-import&__team=${teamId}`,
        `__lu=api-collection&__team=${teamId}`,
        `__lu=api-team&__team=${teamId}`,
      ]) {
        const hiddenTeam = await teamRequest(jar, query)
        assert.equal(hiddenTeam.status, 404, query)
        assert.equal(await hiddenTeam.text(), "Not found")
      }
    }
    const truncated = await teamRequest(coachB, `__lu=api-roster&__team=${teamId}`, "POST", {
      number: 8,
      firstName: "Alex",
      lastInitial: "LastnameZ",
      position: "D",
    })
    assert.equal(truncated.status, 201)
    assert.equal((await truncated.json()).player.lastInitial, "L")
    const combined = await teamRequest(coachB, `__lu=api-roster&__team=${teamId}`, "POST", {
      number: 16,
      firstName: "SkaterA LastnameZ",
      lastInitial: "",
      position: "F",
    })
    assert.equal(combined.status, 201)
    const combinedPlayer = (await combined.json()).player as { firstName: string; lastInitial: string }
    assert.equal(combinedPlayer.firstName, "SkaterA")
    assert.equal(combinedPlayer.lastInitial, "L")
    assert.doesNotMatch(combinedPlayer.firstName, /LastnameZ/)
    const firstOnly = await teamRequest(coachB, `__lu=api-roster&__team=${teamId}`, "POST", {
      number: 18,
      firstName: "PlayerOne",
      lastInitial: "",
      position: "F",
    })
    assert.equal(firstOnly.status, 201)
    assert.equal((await firstOnly.json()).player.lastInitial, "")
    const added = await teamRequest(coachB, `__lu=api-roster&__team=${teamId}`, "POST", {
      number: 7,
      practiceNumber: 17,
      firstName: "Sam",
      lastInitial: "Q",
      position: "F",
      preferred: "C/W",
    })
    assert.equal(added.status, 201)
    const player = (await added.json()).player as { id: string; lastInitial: string; practiceNumber: number; position: string; preferred: string; goalie: boolean }
    assert.equal(player.lastInitial, "Q")
    assert.equal(player.practiceNumber, 17)
    assert.equal(player.position, "F")
    assert.equal(player.preferred, "C/W")
    assert.equal(player.goalie, false)
    const twoLetters = await teamRequest(coachB, `__lu=api-roster&__team=${teamId}`, "POST", {
      number: 9,
      firstName: "Alex",
      lastInitial: "Jo",
      position: "D",
    })
    assert.equal(twoLetters.status, 201)
    assert.equal((await twoLetters.json()).player.lastInitial, "J")
    const goalie = await teamRequest(coachB, `__lu=api-roster&__team=${teamId}`, "POST", {
      number: 1,
      firstName: "Pat",
      lastInitial: "R",
      position: "G",
    })
    assert.equal(goalie.status, 201)
    assert.equal((await goalie.json()).player.goalie, true)
    const rosterPage = await teamRequest(coachB, `__lu=roster&__team=${teamId}`)
    assert.equal(rosterPage.status, 200)
    const rosterHtml = await rosterPage.text()
    assert.match(rosterHtml, /maxlength="1"/)
    assert.match(rosterHtml, /Sam/)
    assert.match(rosterHtml, /Import from CSV or paste a list/)
    assert.match(rosterHtml, /Last names are shortened to one initial before saving — full names are never stored\./)
    assert.doesNotMatch(rosterHtml, /name="lastName"|parent|guardian/i)
    assert.doesNotMatch(rosterHtml, /LastnameZ/)
    const hiddenImportPost = await teamRequest(null, `__lu=api-roster-import&__team=${teamId}`, "POST", {
      players: [{ firstName: "ForwardC", lastInitial: "L", number: 19, position: "F" }],
    })
    assert.equal(hiddenImportPost.status, 404)
    const outsiderImport = await teamRequest(freshCoach, `__lu=api-roster-import&__team=${teamId}`, "POST", {
      players: [{ firstName: "ForwardC", lastInitial: "L", number: 19, position: "F" }],
    })
    assert.equal(outsiderImport.status, 404)
    const rosterImported = await teamRequest(coachB, `__lu=api-roster-import&__team=${teamId}`, "POST", {
      players: [
        { firstName: "GoalieB LastnameY", lastInitial: "", number: 31, position: "G" },
        { firstName: "ForwardC", lastInitial: "LastnameX", number: 19, position: "F" },
        { firstName: "DefenseD", lastInitial: "", number: 4, position: "D" },
        { firstName: "Sam", lastInitial: "Q", number: 99, position: "F" },
      ],
    })
    assert.equal(rosterImported.status, 200)
    const importedBody = (await rosterImported.json()) as {
      added: number
      alreadyOnRoster: number
      message: string
      players: { firstName: string; lastInitial: string }[]
    }
    assert.equal(importedBody.added, 3)
    assert.equal(importedBody.alreadyOnRoster, 1)
    assert.match(importedBody.message, /Added 3 players \(1 already on roster skipped\)\./)
    assert.deepEqual(
      importedBody.players.map((row) => `${row.firstName}|${row.lastInitial}`),
      ["GoalieB|L", "ForwardC|L", "DefenseD|"]
    )
    for (const row of importedBody.players) {
      assert.ok(row.lastInitial.length <= 1)
      assert.doesNotMatch(row.firstName, /Lastname/i)
    }
    assert.doesNotMatch(JSON.stringify(importedBody), /LastnameY|LastnameX/)
    const lineup = await teamRequest(coachB, `__lu=api-collection&__team=${teamId}`, "POST", {
      title: "Sat vs Hawks",
      slots: { LW: [player.id] },
    })
    assert.equal(lineup.status, 201)
    const lineupCreated = (await lineup.json()) as { lineup: { id: string; shareNotes: boolean; notes: string } }
    assert.equal(lineupCreated.lineup.shareNotes, false)
    assert.equal(lineupCreated.lineup.notes, "")
    const lineupId = lineupCreated.lineup.id
    const shared = await teamRequest(coachB, `__lu=api-share&__id=${lineupId}`, "POST", {})
    assert.equal(shared.status, 200)
    const shareToken = (await shared.json()).shareToken as string
    const publicLineup = await teamRequest(null, `__lu=view&__t=${shareToken}`)
    assert.equal(publicLineup.status, 200)
    const publicHtml = await publicLineup.text()
    assert.match(publicHtml, /Sat vs Hawks/)
    assert.match(publicHtml, /7 Sam Q/)
    assert.doesNotMatch(publicHtml, /practice 17|River Otters/)

    const secret = "KIDNOTE9 Sam struggled and should not hear this"
    const noted = await teamRequest(coachB, `__lu=api-item&__id=${lineupId}`, "PATCH", {
      notes: secret,
      stars: [player.id, null, null],
    })
    assert.equal(noted.status, 200)
    const notedBody = (await noted.json()) as { lineup: { notes: string; shareNotes: boolean; stars: (string | null)[] } }
    assert.equal(notedBody.lineup.notes, secret)
    assert.equal(notedBody.lineup.shareNotes, false)
    assert.equal(notedBody.lineup.stars[0], player.id)
    const editorHtml = await (await teamRequest(coachB, `__lu=edit&__team=${teamId}&__id=${lineupId}`)).text()
    assert.match(editorHtml, /Include coach's notes on the share link/)
    assert.match(editorHtml, /id="lu-share-notes"/)
    assert.doesNotMatch(editorHtml, /id="lu-share-notes"[^>]*checked/)
    assert.match(editorHtml, /"shareNotes":false/)
    assert.ok(editorHtml.includes(secret))

    const sharedBodies = async (token: string) => {
      const page = await teamRequest(null, `__lu=view&__t=${token}`)
      const apiRes = await teamRequest(null, `__lu=api-view&__t=${token}`)
      assert.equal(page.status, 200)
      assert.equal(apiRes.status, 200)
      const html = await page.text()
      const api = await apiRes.text()
      return { html, api, apiJson: JSON.parse(api) as { lineup: { notes: string; stars: string[] } } }
    }
    const hiddenShare = await sharedBodies(shareToken)
    assert.equal(hiddenShare.html.includes(secret), false)
    assert.equal(hiddenShare.api.includes(secret), false)
    assert.equal(hiddenShare.apiJson.lineup.notes, "")
    assert.doesNotMatch(hiddenShare.html, /Coach's notes|lu-notes-view|id="lu-data"|id="lu-notes"|KIDNOTE9/)
    assert.match(hiddenShare.html, /Three stars/)
    assert.match(hiddenShare.html, /player of the game/)
    assert.match(hiddenShare.html, /7 Sam Q/)
    assert.ok(hiddenShare.apiJson.lineup.stars.some((label) => label.includes("Sam")))

    const outsider = await teamRequest(freshCoach, `__lu=api-item&__id=${lineupId}`, "PATCH", {
      shareNotes: true,
      notes: "outsider tried to publish this",
    })
    assert.equal(outsider.status, 404)
    assert.equal((await outsider.text()).includes(secret), false)
    const anonymous = await teamRequest(null, `__lu=api-item&__id=${lineupId}`, "PATCH", { shareNotes: true, notes: secret })
    assert.equal(anonymous.status, 404)
    const badFlag = await teamRequest(coachB, `__lu=api-item&__id=${lineupId}`, "PATCH", { shareNotes: "yes" })
    assert.equal(badFlag.status, 400)
    const unchanged = (await (await teamRequest(coachB, `__lu=api-item&__id=${lineupId}`)).json()) as {
      lineup: { notes: string; shareNotes: boolean }
    }
    assert.equal(unchanged.lineup.shareNotes, false)
    assert.equal(unchanged.lineup.notes, secret)
    assert.equal((await sharedBodies(shareToken)).api.includes(secret), false)

    const opted = await teamRequest(coachB, `__lu=api-item&__id=${lineupId}`, "PATCH", { shareNotes: true })
    assert.equal(opted.status, 200)
    const optedBody = (await opted.json()) as { lineup: { shareNotes: boolean; notes: string } }
    assert.equal(optedBody.lineup.shareNotes, true)
    assert.equal(optedBody.lineup.notes, secret)
    const shownShare = await sharedBodies(shareToken)
    assert.ok(shownShare.html.includes(secret))
    assert.ok(shownShare.api.includes(secret))
    assert.equal(shownShare.apiJson.lineup.notes, secret)
    assert.match(shownShare.html, /<h3>Coach's notes<\/h3>/)
    assert.match(shownShare.html, /Three stars/)
    assert.match(shownShare.html, /player of the game/)
    const editorOn = await (await teamRequest(coachB, `__lu=edit&__team=${teamId}&__id=${lineupId}`)).text()
    assert.match(editorOn, /id="lu-share-notes"[^>]*checked/)
    assert.match(editorOn, /"shareNotes":true/)
    assert.ok(editorOn.includes(secret))
    const titleOnly = await teamRequest(coachB, `__lu=api-item&__id=${lineupId}`, "PATCH", { title: "Sat vs Hawks" })
    assert.equal(titleOnly.status, 200)
    const titleOnlyBody = (await titleOnly.json()) as { lineup: { shareNotes: boolean; notes: string; title: string } }
    assert.equal(titleOnlyBody.lineup.title, "Sat vs Hawks")
    assert.equal(titleOnlyBody.lineup.shareNotes, true)
    assert.equal(titleOnlyBody.lineup.notes, secret)

    const copied = await teamRequest(coachB, `__lu=api-collection&__team=${teamId}`, "POST", { copyFrom: lineupId })
    assert.equal(copied.status, 201)
    const copiedBody = (await copied.json()) as { lineup: { id: string; shareNotes: boolean; notes: string } }
    assert.notEqual(copiedBody.lineup.id, lineupId)
    assert.equal(copiedBody.lineup.shareNotes, false)
    const copyShared = await teamRequest(coachB, `__lu=api-share&__id=${copiedBody.lineup.id}`, "POST", {})
    assert.equal(copyShared.status, 200)
    const copyToken = ((await copyShared.json()) as { shareToken: string }).shareToken
    const copyPublic = await sharedBodies(copyToken)
    assert.equal(copyPublic.html.includes(secret), false)
    assert.equal(copyPublic.api.includes(secret), false)
    assert.equal(copyPublic.apiJson.lineup.notes, "")
    const chosen = await teamRequest(coachB, `__lu=api-collection&__team=${teamId}`, "POST", {
      copyFrom: lineupId,
      shareNotes: true,
      notes: secret,
    })
    assert.equal(chosen.status, 201)
    const chosenBody = (await chosen.json()) as { lineup: { id: string; shareNotes: boolean; notes: string } }
    assert.equal(chosenBody.lineup.shareNotes, true)
    assert.equal(chosenBody.lineup.notes, secret)
    const chosenShared = await teamRequest(coachB, `__lu=api-share&__id=${chosenBody.lineup.id}`, "POST", {})
    const chosenToken = ((await chosenShared.json()) as { shareToken: string }).shareToken
    const chosenPublic = await sharedBodies(chosenToken)
    assert.ok(chosenPublic.html.includes(secret))
    assert.equal(chosenPublic.apiJson.lineup.notes, secret)

    const hiddenAgain = await teamRequest(coachB, `__lu=api-item&__id=${lineupId}`, "PATCH", { shareNotes: false })
    assert.equal(hiddenAgain.status, 200)
    const hiddenAgainBody = (await hiddenAgain.json()) as { lineup: { shareNotes: boolean; notes: string } }
    assert.equal(hiddenAgainBody.lineup.shareNotes, false)
    assert.equal(hiddenAgainBody.lineup.notes, secret)
    const privateAgain = await sharedBodies(shareToken)
    assert.equal(privateAgain.html.includes(secret), false)
    assert.equal(privateAgain.api.includes(secret), false)
    assert.equal(privateAgain.apiJson.lineup.notes, "")
    assert.match(privateAgain.html, /Three stars/)
    assert.doesNotMatch(privateAgain.html, /Coach's notes/)
    const coachStill = (await (await teamRequest(coachB, `__lu=api-item&__id=${lineupId}`)).json()) as {
      lineup: { notes: string; shareNotes: boolean }
    }
    assert.equal(coachStill.lineup.notes, secret)
    assert.equal(coachStill.lineup.shareNotes, false)

    const peeked = await teamRequest(coachA, `__lu=api-item&__id=${lineupId}`)
    assert.equal(peeked.status, 404)
    assert.equal(await peeked.text(), "Not found")
    const invite = await teamRequest(coachB, `__lu=api-invites&__team=${teamId}`, "POST", { singleUse: true, expiresInHours: 48 })
    assert.equal(invite.status, 201)
    const invitePath = (await invite.json()).invite.path as string
    const inviteToken = invitePath.split("/").pop() || ""
    const accepted = await teamRequest(coachA, `__lu=api-join&__t=${inviteToken}`, "POST", {})
    assert.equal(accepted.status, 200)
    const acceptedBody = (await accepted.json()) as { teamId: string; joined: boolean }
    assert.equal(acceptedBody.teamId, teamId)
    assert.equal(acceptedBody.joined, true)
    const assistantOn = await teamRequest(coachA, `__lu=api-item&__id=${lineupId}`, "PATCH", { shareNotes: true })
    assert.equal(assistantOn.status, 200)
    assert.equal(((await assistantOn.json()) as { lineup: { shareNotes: boolean } }).lineup.shareNotes, true)
    const assistantOff = await teamRequest(coachA, `__lu=api-item&__id=${lineupId}`, "PATCH", { shareNotes: false })
    assert.equal(assistantOff.status, 200)
    const assistantOffBody = (await assistantOff.json()) as { lineup: { shareNotes: boolean; notes: string } }
    assert.equal(assistantOffBody.lineup.shareNotes, false)
    assert.equal(assistantOffBody.lineup.notes, secret)
    const reused = await teamRequest(freshCoach, `__lu=api-join&__t=${inviteToken}`, "POST", {})
    assert.equal(reused.status, 404)
    const assistantAdd = await teamRequest(coachA, `__lu=api-roster&__team=${teamId}`, "POST", {
      number: 22,
      firstName: "Riley",
      lastInitial: "K",
      position: "D",
    })
    assert.equal(assistantAdd.status, 201)
    const assistantDelete = await teamRequest(coachA, `__lu=api-team&__team=${teamId}`, "DELETE")
    assert.equal(assistantDelete.status, 404)
    const assistantInvite = await teamRequest(coachA, `__lu=api-invites&__team=${teamId}`, "POST", { singleUse: true, expiresInHours: 24 })
    assert.equal(assistantInvite.status, 404)
    const home = await teamRequest(coachB, `__lu=list&__team=${teamId}`)
    assert.equal(home.status, 200)
    assert.match(await home.text(), /River Otters/)
    const savedPlan = await api(origin, coachB, "POST", "/api/plans", {
      title: "Tuesday skills",
      notes: "edges",
      practiceDate: "2026-11-10",
      teamId,
      items: [
        { slug: "cone-weave", minutes: 10, note: "" },
        { slug: "stops-and-starts", minutes: 5, note: "" },
      ],
    })
    assert.equal(savedPlan.status, 201)
    assert.equal(savedPlan.data.plan.teamId, teamId)
    assert.equal(savedPlan.data.plan.practiceDate, "2026-11-10")
    const personal = await api(origin, coachB, "POST", "/api/plans", {
      title: "Personal skate",
      notes: "",
      items: [{ slug: "cone-weave", minutes: 8, note: "" }],
    })
    assert.equal(personal.status, 201)
    assert.equal(personal.data.plan.teamId, null)
    assert.equal((await api(origin, coachA, "GET", `/api/plans/${personal.data.plan.id}`)).status, 404)
    assert.equal((await api(origin, coachA, "GET", `/api/plans/${savedPlan.data.plan.id}`)).status, 200)
    assert.equal((await api(origin, freshCoach, "GET", `/api/plans/${savedPlan.data.plan.id}`)).status, 404)
    const history = await teamRequest(coachB, `__lu=list&__team=${teamId}`)
    const historyHtml = await history.text()
    assert.match(historyHtml, /Tuesday skills/)
    assert.match(historyHtml, /Run it again/)
    assert.match(historyHtml, /15 min/)
    assert.match(historyHtml, /cone-weave/)
    assert.match(historyHtml, /Practice page/)
    assert.doesNotMatch(historyHtml, /Personal skate/)
    const assigned = await api(origin, coachB, "PATCH", `/api/plans/${personal.data.plan.id}`, { teamId })
    assert.equal(assigned.status, 200)
    assert.equal(assigned.data.plan.teamId, teamId)
    assert.equal((await api(origin, coachA, "GET", `/api/plans/${personal.data.plan.id}`)).status, 200)
    const again = await api(origin, coachA, "POST", "/api/plans", {
      copyFrom: savedPlan.data.plan.id,
      teamId,
      practiceDate: "2026-11-13",
    })
    assert.equal(again.status, 201)
    assert.notEqual(again.data.plan.id, savedPlan.data.plan.id)
    assert.equal(again.data.plan.teamId, teamId)
    assert.equal(again.data.plan.practiceDate, "2026-11-13")
    assert.equal(again.data.plan.items.length, 2)
    const sessionCoachA = await api(origin, coachA, "GET", "/api/auth/session")
    const removedMember = await teamRequest(coachB, `__lu=api-member&__team=${teamId}&__id=${sessionCoachA.data.user.id}`, "DELETE")
    assert.equal(removedMember.status, 200)
    const lockedOut = await teamRequest(coachA, `__lu=list&__team=${teamId}`)
    assert.equal(lockedOut.status, 404)
    assert.equal((await api(origin, coachA, "GET", `/api/plans/${savedPlan.data.plan.id}`)).status, 404)
    const lasting = await teamRequest(coachB, `__lu=api-invites&__team=${teamId}`, "POST", { singleUse: false, expiresInHours: 24 })
    assert.equal(lasting.status, 201)
    const lastingBody = (await lasting.json()) as { invite: { id: string; path: string } }
    const revoked = await teamRequest(coachB, `__lu=api-invite&__team=${teamId}&__id=${lastingBody.invite.id}`, "DELETE")
    assert.equal(revoked.status, 200)
    const revokedToken = lastingBody.invite.path.split("/").pop() || ""
    assert.equal((await teamRequest(freshCoach, `__lu=api-join&__t=${revokedToken}`, "POST", {})).status, 404)
    const expiring = await teamRequest(coachB, `__lu=api-invites&__team=${teamId}`, "POST", { singleUse: true, expiresInHours: 24 })
    const expiringBody = (await expiring.json()) as { invite: { path: string } }
    const expiringToken = expiringBody.invite.path.split("/").pop() || ""
    await getPool().query(`UPDATE team_invites SET expires_at = now() - interval '1 hour' WHERE token = $1`, [expiringToken])
    assert.equal((await teamRequest(freshCoach, `__lu=api-join&__t=${expiringToken}`, "POST", {})).status, 404)
    const teamEvents = await getPool().query(
      `SELECT name FROM events WHERE name IN ('team_created', 'invite_accepted') ORDER BY name`
    )
    assert.deepEqual(
      teamEvents.rows.map((row) => row.name),
      ["invite_accepted", "team_created"]
    )
    const savedDelivery = process.env.EMAIL_DELIVERY
    const savedKey = process.env.AUTH_RESEND_KEY
    const savedFrom = process.env.EMAIL_FROM
    delete process.env.EMAIL_DELIVERY
    delete process.env.AUTH_RESEND_KEY
    delete process.env.RESEND_API_KEY
    assert.equal(emailReady(), false)
    process.env.RESEND_API_KEY = "re_test"
    assert.equal(emailReady(), true)
    delete process.env.EMAIL_FROM
    assert.equal(emailReady(), false)
    process.env.EMAIL_FROM = savedFrom
    delete process.env.RESEND_API_KEY
    process.env.AUTH_RESEND_KEY = savedKey
    process.env.EMAIL_DELIVERY = savedDelivery

    delete process.env.ADMIN_EMAILS

    const staticServer = http.createServer((req, res) => {
      const url = new URL(req.url || "/", origin)
      if (url.pathname.startsWith("/api")) {
        res.statusCode = 404
        res.end("Not found")
        return
      }
      let pathname = decodeURIComponent(url.pathname)
      if (pathname.endsWith("/")) pathname += "index.html"
      if (pathname === "/") pathname = "/index.html"
      const file = path.join(root, pathname)
      if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.statusCode = 404
        res.end("Not found")
        return
      }
      res.end(fs.readFileSync(file))
    })
    const staticOrigin = await listen(staticServer)
    try {
      const missing = await fetch(`${staticOrigin}/api/health`)
      assert.equal(missing.status, 404)
      const pageText = await (await fetch(`${staticOrigin}/`)).text()
      assert.match(pageText, /data-account-slot hidden/)
      const planText = await (await fetch(`${staticOrigin}/plan/`)).text()
      assert.match(planText, /id="plan-share">Share/)
      assert.match(planText, /id="plan-save" hidden/)
    } finally {
      await close(staticServer)
    }

    const browserPlan = JSON.stringify({
      title: "Tuesday",
      notes: "hips low",
      items: [{ slug: "cone-weave", minutes: 10, note: "edges" }],
    })
    const absentCalls: string[] = []
    const absent = await page(planHtml, `${origin}/plan/index.html`, "down", absentCalls, {
      "hsd-practice-plan": browserPlan,
    })
    assert.equal(absent.window.document.querySelector("[data-account-slot]")?.hasAttribute("hidden"), true)
    assert.equal(absent.window.document.getElementById("plan-save")?.hidden, true)
    absent.window.document.getElementById("plan-share")?.dispatchEvent(new absent.window.Event("click"))
    await waitFor(() => !absent.window.document.getElementById("plan-share-fallback")?.hasAttribute("hidden"))
    const shareValue = (absent.window.document.getElementById("plan-share-fallback") as HTMLInputElement).value
    assert.match(shareValue, /practice\/\?d=cone-weave/)
    assert.match(shareValue, /m=10/)
    assert.match(shareValue, /t=Tuesday/)
    assert.match(shareValue, /edges/)
    assert.match(shareValue, /hips/)
    absent.window.close()

    const signedOutCalls: string[] = []
    const signedOut = await page(
      fs.readFileSync(path.join(root, "index.html"), "utf8"),
      `${origin}/hockey-skills-and-drills/index.html`,
      null,
      signedOutCalls
    )
    await waitFor(() => signedOut.window.document.querySelector("[data-account-slot]")?.textContent?.includes("Sign in") === true)
    const signInLink = signedOut.window.document.querySelector("[data-account-slot] a") as HTMLAnchorElement
    assert.match(signInLink.href, /\/hockey-skills-and-drills\/account\/$/)
    const plansMenu = [...signedOut.window.document.querySelectorAll("#site-menu a")].find(
      (link) => link.textContent === "Plans"
    ) as HTMLAnchorElement | undefined
    assert.ok(plansMenu)
    assert.match(plansMenu.href, /\/hockey-skills-and-drills\/plans\/$/)
    assert.doesNotMatch(plansMenu.href, /\/plan\/$/)
    const lineupsNav = signedOut.window.document.querySelector("a.lineups-nav") as HTMLAnchorElement
    assert.ok(lineupsNav)
    assert.equal(lineupsNav.textContent, "Lineups")
    const lineupsTarget = decodeURIComponent(lineupsNav.href)
    assert.match(lineupsTarget, /\/hockey-skills-and-drills\/account\/\?/)
    assert.match(lineupsTarget, /for=lineups/)
    assert.match(lineupsTarget, /\/hockey-skills-and-drills\/lineups\/?/)
    const menuLineups = [...signedOut.window.document.querySelectorAll("#site-menu a")].find(
      (link) => link.textContent === "Lineups"
    ) as HTMLAnchorElement | undefined
    assert.ok(menuLineups)
    assert.match(decodeURIComponent(menuLineups.href), /for=lineups/)
    assert.ok(signedOutCalls.some((url) => url.endsWith("/hockey-skills-and-drills/api/health")))
    assert.ok(signedOutCalls.some((url) => url.endsWith("/hockey-skills-and-drills/api/event")))
    assert.equal(absentCalls.some((url) => url.includes("/api/event")), false)
    signedOut.window.close()

    const adminCalls: string[] = []
    const adminView = await page(
      fs.readFileSync(path.join(root, "index.html"), "utf8"),
      `${origin}/index.html`,
      { id: "123e4567-e89b-42d3-a456-426614174000", name: "Derek", email: "derek@example.com", image: "", admin: true },
      adminCalls
    )
    await waitFor(() => adminView.window.localStorage.getItem("hsd-exclude-stats") === "1")
    assert.equal(adminCalls.some((url) => url.includes("/api/event")), false)
    adminView.window.close()
    const markedCalls: string[] = []
    const marked = await page(
      fs.readFileSync(path.join(root, "index.html"), "utf8"),
      `${origin}/index.html`,
      null,
      markedCalls,
      { "hsd-exclude-stats": "1" }
    )
    assert.equal(markedCalls.some((url) => url.includes("/api/event")), false)
    assert.equal(marked.window.document.querySelector('script[src*="_vercel/insights"]'), null)
    marked.window.close()

    const user = { id: "123e4567-e89b-42d3-a456-426614174000", name: "Derek", email: "derek@example.com", image: "" }
    const signedInCalls: string[] = []
    const signedIn = await page(planHtml, `${origin}/plan/index.html`, user, signedInCalls, {
      "hsd-practice-plan": browserPlan,
    })
    await waitFor(() => signedIn.window.document.body.textContent?.includes("Derek") === true)
    assert.match(signedIn.window.document.body.textContent || "", /My plans/)
    const signedInLineups = signedIn.window.document.querySelector("a.lineups-nav") as HTMLAnchorElement
    assert.match(signedInLineups.href, /\/lineups\/$/)
    assert.doesNotMatch(signedInLineups.href, /for=lineups/)
    assert.equal(signedIn.window.document.getElementById("plan-import")?.hidden, false)
    assert.equal(signedIn.window.document.getElementById("plan-save")?.hidden, false)
    signedIn.window.document.getElementById("plan-save-btn")?.dispatchEvent(new signedIn.window.Event("click"))
    await waitFor(() => signedIn.window.document.getElementById("plan-status")?.textContent === "Saved to your account.")
    signedIn.window.close()

    const signedOutPlan = await page(planHtml, `${origin}/plan/index.html`, null, [])
    await waitFor(() => signedOutPlan.window.document.querySelector("a.lineups-nav")?.getAttribute("href")?.includes("for=lineups") === true)
    assert.match(decodeURIComponent((signedOutPlan.window.document.querySelector("a.lineups-nav") as HTMLAnchorElement).href), /\/account\/\?/)
    assert.equal(signedOutPlan.window.document.getElementById("plan-list")?.hidden, false)
    assert.equal(signedOutPlan.window.document.getElementById("plan-save")?.hidden, false)
    signedOutPlan.window.document.getElementById("plan-save-btn")?.dispatchEvent(new signedOutPlan.window.Event("click"))
    assert.equal(signedOutPlan.window.document.getElementById("plan-signin")?.hidden, false)
    signedOutPlan.window.close()

    const accountDown = await page(
      fs.readFileSync(path.join(root, "account/index.html"), "utf8"),
      `${origin}/account/index.html`,
      "down",
      []
    )
    assert.equal(accountDown.window.document.getElementById("account-unavailable")?.hidden, false)
    assert.equal(accountDown.window.document.getElementById("account-out")?.hidden, true)
    assert.equal(accountDown.window.document.querySelector("[data-account-slot]")?.hasAttribute("hidden"), true)
    accountDown.window.close()

    const lineupPrompt = await page(accountHtml, `${origin}/account/index.html?for=lineups&next=/lineups/`, null, [])
    await waitFor(() => lineupPrompt.window.document.getElementById("account-out")?.hidden === false)
    assert.equal(lineupPrompt.window.document.getElementById("account-title")?.textContent, "Lineups need a free account")
    assert.match(lineupPrompt.window.document.getElementById("account-intro")?.textContent || "", /go straight to your teams/)
    assert.match(lineupPrompt.window.document.getElementById("account-intro")?.textContent || "", /practice plan/)
    assert.equal(lineupPrompt.window.document.getElementById("account-google")?.hidden, false)
    assert.equal(lineupPrompt.window.document.getElementById("account-email")?.hidden, false)
    assert.equal(lineupPrompt.window.document.getElementById("account-or")?.hidden, false)
    assert.match(lineupPrompt.window.document.getElementById("account-email-hint")?.textContent || "", /New here or coming back/)
    assert.equal(lineupPrompt.window.document.querySelector("#account-email button")?.textContent, "Email me a link")
    lineupPrompt.window.close()

    const emailOff = await page(
      accountHtml,
      `${origin}/account/index.html?for=lineups&next=/lineups/`,
      null,
      [],
      undefined,
      { email: false }
    )
    await waitFor(() => emailOff.window.document.getElementById("account-out")?.hidden === false)
    assert.equal(emailOff.window.document.getElementById("account-google")?.hidden, false)
    assert.equal(emailOff.window.document.getElementById("account-email")?.hidden, true)
    assert.equal(emailOff.window.document.getElementById("account-or")?.hidden, true)
    assert.equal(emailOff.window.document.getElementById("account-title")?.textContent, "Lineups need a free account")
    emailOff.window.close()

    const accountGuest = await page(accountHtml, `${origin}/account/index.html`, null, [])
    await waitFor(() => accountGuest.window.document.getElementById("account-out")?.hidden === false)
    assert.equal(accountGuest.window.document.getElementById("account-title")?.textContent, "My plans")
    assert.equal(accountGuest.window.document.getElementById("account-email")?.hidden, false)
    assert.match(accountGuest.window.document.getElementById("account-intro")?.textContent || "", /Create a free account or sign in/)
    accountGuest.window.close()

    const plansSource = fs.readFileSync(path.join(root, "plans/index.html"), "utf8")
    const userPlans = await page(plansSource, `${origin}/plans/index.html`, user, [])
    await waitFor(() => userPlans.window.document.querySelectorAll("#plans-list a").length === 4)
    const planLinks = [...userPlans.window.document.querySelectorAll("#plans-list a")] as HTMLAnchorElement[]
    assert.deepEqual(
      planLinks.map((link) => link.querySelector("strong")?.textContent),
      ["Thursday practice", '<img src=x onerror="alert(1)">', "Untitled plan", "Older practice"]
    )
    assert.match(planLinks[0].href, /\/plan\/\?saved=123e4567-e89b-42d3-a456-426614174222$/)
    assert.match(planLinks[1].href, /\/plan\/\?saved=123e4567-e89b-42d3-a456-426614174444$/)
    assert.match(planLinks[3].href, /\/plan\/\?saved=123e4567-e89b-42d3-a456-426614174111$/)
    assert.match(planLinks[0].querySelector(".plans-date")?.textContent || "", /2026/)
    assert.match(planLinks[3].querySelector(".plans-date")?.textContent || "", /2026/)
    assert.equal(userPlans.window.document.querySelectorAll("#plans-list img").length, 0)
    assert.doesNotMatch(userPlans.window.document.body.textContent || "", /Skip me/)
    const newPlan = userPlans.window.document.querySelector(".plans-toolbar a") as HTMLAnchorElement
    assert.equal(newPlan.textContent, "New plan")
    assert.match(newPlan.href, /\/plan\/$/)
    const currentPlans = userPlans.window.document.querySelector('#site-menu a[aria-current="page"]') as HTMLAnchorElement
    assert.equal(currentPlans.textContent, "Plans")
    assert.match(currentPlans.href, /\/plans\/$/)
    const menuLabels = [...userPlans.window.document.querySelectorAll("#site-menu a")].map((link) => link.textContent)
    assert.ok(menuLabels.includes("Lineups"))
    assert.ok(menuLabels.includes("Rosters"))
    assert.equal(menuLabels.includes("Admin"), false)
    userPlans.window.close()

    const plansOut = await page(plansSource, `${origin}/plans/index.html`, null, [])
    await waitFor(() => plansOut.window.document.getElementById("plans-out")?.hidden === false)
    assert.equal(plansOut.window.document.getElementById("plans-in")?.hidden, true)
    const plansSignIn = plansOut.window.document.getElementById("plans-signin") as HTMLAnchorElement
    assert.match(plansSignIn.href, /\/account\/\?next=/)
    assert.match(decodeURIComponent(plansSignIn.href), /\/plans\/$/)
    assert.equal(plansOut.window.document.getElementById("plans-local")?.hidden, true)
    plansOut.window.close()

    const plansDown = await page(plansSource, `${origin}/plans/index.html`, "down", [])
    await waitFor(() => plansDown.window.document.getElementById("plans-unavailable")?.hidden === false)
    assert.equal(plansDown.window.document.getElementById("plans-out")?.hidden, true)
    assert.equal(plansDown.window.document.getElementById("plans-in")?.hidden, true)
    assert.equal(plansDown.window.document.getElementById("plans-local")?.hidden, true)
    plansDown.window.close()

    const browserDrills = JSON.stringify({
      title: "",
      notes: "",
      items: [
        { slug: "cone-weave", minutes: "", note: "" },
        { slug: "stops-and-starts", minutes: 8, note: "" },
      ],
    })
    const plansGuest = await page(plansSource, `${origin}/plans/index.html`, null, [], {
      "hsd-practice-plan": browserDrills,
    })
    await waitFor(() => plansGuest.window.document.getElementById("plans-local")?.hidden === false)
    assert.match(plansGuest.window.document.body.textContent || "", /Unsaved plan, 2 drills/)
    assert.match(plansGuest.window.document.body.textContent || "", /Sign in to save this plan/)
    assert.match(plansGuest.window.document.getElementById("plans-out-text")?.textContent || "", /Sign in to save this plan/)
    assert.equal(plansGuest.window.document.getElementById("plans-in")?.hidden, true)
    const localLink = plansGuest.window.document.querySelector("#plans-local a") as HTMLAnchorElement
    assert.match(localLink.href, /\/plan\/$/)
    plansGuest.window.close()

    const plansOffline = await page(plansSource, `${origin}/plans/index.html`, "down", [], {
      "hsd-practice-plan": browserDrills,
    })
    await waitFor(() => plansOffline.window.document.getElementById("plans-unavailable")?.hidden === false)
    assert.equal(plansOffline.window.document.getElementById("plans-local")?.hidden, false)
    assert.match(plansOffline.window.document.body.textContent || "", /Unsaved plan, 2 drills/)
    assert.match(plansOffline.window.document.body.textContent || "", /Only in this browser/)
    assert.equal(plansOffline.window.document.getElementById("plans-out")?.hidden, true)
    plansOffline.window.close()

    const pendingPlan = JSON.stringify({
      title: "Tuesday",
      notes: "",
      items: [{ slug: "cone-weave", minutes: 10, note: "" }],
    })
    const plansPending = await page(plansSource, `${origin}/plans/index.html`, user, [], {
      "hsd-practice-plan": pendingPlan,
    })
    await waitFor(() => plansPending.window.document.getElementById("plans-import")?.hidden === false)
    assert.match(plansPending.window.document.body.textContent || "", /Unsaved plan, 1 drill/)
    assert.match(plansPending.window.document.body.textContent || "", /Not saved to your account yet/)
    plansPending.window.document.getElementById("plans-import-yes")?.dispatchEvent(new plansPending.window.Event("click"))
    await waitFor(() => plansPending.window.document.getElementById("plans-status")?.textContent === "Saved the browser plan to your account.")
    assert.equal(plansPending.window.document.getElementById("plans-local")?.hidden, true)
    const imported = JSON.parse(plansPending.window.localStorage.getItem("hsd-practice-plan") || "{}") as { savedId?: string }
    assert.equal(imported.savedId, "123e4567-e89b-42d3-a456-426614174000")
    const importPost = planWrites(plansPending).find((write) => write.method === "POST" && write.url.endsWith("/api/plans"))
    assert.equal(importPost?.body?.title, "Tuesday")
    assert.equal(Object.prototype.hasOwnProperty.call(importPost?.body || {}, "teamId"), false)
    await waitFor(() => plansPending.window.document.querySelectorAll("#plans-list a").length === 4)
    plansPending.window.close()

    const indexHtml = fs.readFileSync(path.join(root, "index.html"), "utf8")
    const adding = await page(indexHtml, `${origin}/index.html`, user, [])
    const weave = adding.window.document.querySelector('[data-plan-slug="cone-weave"]') as HTMLButtonElement
    const stops = adding.window.document.querySelector('[data-plan-slug="stops-and-starts"]') as HTMLButtonElement
    const sharks = adding.window.document.querySelector('[data-plan-slug="sharks-and-minnows"]') as HTMLButtonElement
    assert.ok(weave)
    assert.ok(stops)
    assert.ok(sharks)
    const planPosts = () => planWrites(adding).filter((write) => write.method === "POST" && write.url.endsWith("/api/plans"))
    const planPatches = () => planWrites(adding).filter((write) => write.method === "PATCH")
    const chooser = () => adding.window.document.querySelector(".plan-chooser") as HTMLElement
    const choices = () => [...adding.window.document.querySelectorAll(".plan-choice")] as HTMLButtonElement[]
    const choiceNamed = (title: string) => choices().find((button) => button.querySelector(".plan-choice-title")?.textContent === title)
    await waitFor(() => (weave.textContent || "").includes("In plan"))
    assert.match(stops.textContent || "", /Add to plan/)
    click(adding, stops)
    await waitFor(() => chooser().hidden === false && choices().length === 3)
    assert.equal(planPosts().length, 0)
    assert.equal(planPatches().length, 0)
    assert.equal(adding.window.document.querySelector("[data-plan-create]")?.textContent, "Create new plan")
    assert.equal(chooser().querySelectorAll("img").length, 0)
    assert.match(chooser().textContent || "", /<img src=x onerror="alert\(1\)">/)
    assert.ok(choiceNamed("Thursday practice"))
    assert.ok(choiceNamed("Untitled plan"))
    assert.equal(choiceNamed("Older practice"), undefined)
    assert.match(choiceNamed("Thursday practice")?.textContent || "", /1 drill/)
    assert.equal(choiceNamed("Thursday practice")?.getAttribute("aria-pressed"), "false")
    click(adding, adding.window.document.querySelector("[data-plan-create]") as HTMLButtonElement)
    await waitFor(() => (stops.nextElementSibling?.textContent || "").includes("Added to Practice"))
    assert.equal(planPosts().length, 1)
    assert.equal(planPatches().length, 0)
    assert.equal(Object.prototype.hasOwnProperty.call(planPosts()[0].body || {}, "teamId"), false)
    assert.match(String(planPosts()[0].body?.title), /^Practice \u2013 [A-Z][a-z]{2} \d{1,2}, \d{4}$/)
    assert.match(String(planPosts()[0].body?.practiceDate), /^\d{4}-\d{2}-\d{2}$/)
    assert.deepEqual(planPosts()[0].body?.items, [{ slug: "stops-and-starts", minutes: null, note: "" }])
    const opened = stops.nextElementSibling?.querySelector("a") as HTMLAnchorElement
    assert.equal(opened.textContent, "Open plan")
    assert.match(opened.href, /\/plan\/\?saved=123e4567-e89b-42d3-a456-426614174000$/)
    assert.equal(adding.window.localStorage.getItem("hsd-practice-plan"), null)
    assert.match(stops.textContent || "", /In plan/)
    assert.equal(chooser().hidden, true)

    click(adding, sharks)
    await waitFor(() => chooser().hidden === false)
    click(adding, adding.window.document.querySelector("[data-plan-create]") as HTMLButtonElement)
    await waitFor(() => (sharks.nextElementSibling?.textContent || "").includes("Added to Practice"))
    assert.equal(planPosts().length, 2)
    assert.equal(planPatches().length, 0)
    assert.deepEqual(planPosts()[1].body?.items, [{ slug: "sharks-and-minnows", minutes: null, note: "" }])
    assert.equal(Object.prototype.hasOwnProperty.call(planPosts()[1].body || {}, "teamId"), false)
    assert.equal(chooser().hidden, true)

    click(adding, weave)
    await waitFor(() => chooser().hidden === false && choiceNamed("Thursday practice")?.getAttribute("aria-pressed") === "true")
    assert.match(choiceNamed("Thursday practice")?.textContent || "", /In plan/)
    click(adding, choiceNamed("Thursday practice") as HTMLButtonElement)
    await waitFor(() => (weave.nextElementSibling?.textContent || "").includes("Removed from Thursday practice"))
    assert.equal(planPosts().length, 2)
    assert.equal(planPatches().length, 1)
    assert.equal(Object.prototype.hasOwnProperty.call(planPatches()[0].body || {}, "teamId"), false)
    assert.deepEqual(planPatches()[0].body?.items, [])
    assert.match(weave.textContent || "", /Add to plan/)
    assert.equal(weave.getAttribute("aria-pressed"), "false")

    click(adding, weave)
    await waitFor(() => chooser().hidden === false && choiceNamed("Thursday practice")?.getAttribute("aria-pressed") === "false")
    click(adding, choiceNamed("Thursday practice") as HTMLButtonElement)
    await waitFor(() => (weave.nextElementSibling?.textContent || "").includes("Added to Thursday practice"))
    assert.equal(planPosts().length, 2)
    assert.equal(planPatches().length, 2)
    assert.deepEqual(planPatches()[1].body?.items, [{ slug: "cone-weave", minutes: null, note: "" }])
    assert.match(weave.textContent || "", /In plan/)
    adding.window.close()

    const guestDrill = await page(
      fs.readFileSync(path.join(root, "drills/cone-weave/index.html"), "utf8"),
      `${origin}/drills/cone-weave/index.html`,
      null,
      []
    )
    const guestButton = guestDrill.window.document.querySelector("[data-plan-slug]") as HTMLButtonElement
    click(guestDrill, guestButton)
    await waitFor(() => (guestButton.nextElementSibling?.textContent || "").includes("unsaved plan"))
    const guestPlan = JSON.parse(guestDrill.window.localStorage.getItem("hsd-practice-plan") || "{}") as {
      savedId: string
      items: { slug: string }[]
    }
    assert.equal(guestPlan.savedId, "")
    assert.deepEqual(guestPlan.items.map((item) => item.slug), ["cone-weave"])
    assert.equal(planWrites(guestDrill).some((write) => write.url.includes("/api/plans")), false)
    const guestOpen = guestButton.nextElementSibling?.querySelector("a") as HTMLAnchorElement
    assert.equal(guestOpen.textContent, "Open plan")
    assert.match(guestOpen.href, /\/plan\/$/)
    guestDrill.window.close()

    const drillMenu = await page(
      fs.readFileSync(path.join(root, "drills/cone-weave/index.html"), "utf8"),
      `${origin}/drills/cone-weave/index.html`,
      null,
      []
    )
    const drillPlans = [...drillMenu.window.document.querySelectorAll("#site-menu a")].find(
      (link) => link.textContent === "Plans"
    ) as HTMLAnchorElement | undefined
    assert.ok(drillPlans)
    assert.match(drillPlans.href, /\/plans\/$/)
    assert.doesNotMatch(drillPlans.href, /\/plan\/$/)
    const drillLineups = [...drillMenu.window.document.querySelectorAll("#site-menu a")].find(
      (link) => link.textContent === "Lineups"
    ) as HTMLAnchorElement | undefined
    assert.ok(drillLineups)
    assert.match(decodeURIComponent(drillLineups.href), /\/account\/\?/)
    assert.match(decodeURIComponent(drillLineups.href), /for=lineups/)
    assert.match(decodeURIComponent(drillLineups.href), /\/lineups\/?/)
    const drillButton = drillMenu.window.document.querySelector("a.lineups-nav") as HTMLAnchorElement
    assert.equal(drillButton.textContent, "Lineups")
    assert.match(decodeURIComponent(drillButton.href), /for=lineups/)
    drillMenu.window.close()

    const poisoned = resolvePublicUrl(
      new Request("https://hockey-skills-and-drills.vercel.app/api/health", {
        headers: { "x-forwarded-host": "evil.example", "x-forwarded-proto": "http" },
      })
    )
    assert.equal(poisoned.origin, "https://hockey-skills-and-drills.vercel.app")
    const secureCookies = await handleAuth(
      new Request("https://hockey.derekbraid.com/api/auth/csrf", {
        headers: { host: "hockey.derekbraid.com", "x-forwarded-proto": "https" },
      })
    )
    const secureSet = secureCookies.headers.getSetCookie?.().join("\n") || ""
    assert.match(secureSet, /__Host-hsd\.csrf-token=/)
    assert.match(secureSet, /HttpOnly/i)
    assert.match(secureSet, /Secure/)
    assert.match(secureSet, /SameSite=Lax/i)
    assert.doesNotMatch(secureSet, /Domain=/i)

    const xssUrl =
      `${origin}/plan/?d=cone-weave&m=10&t=` + encodeURIComponent('<img src=x onerror="alert(1)">')
    const xss = await page(planHtml, xssUrl, null, [])
    assert.equal(xss.window.document.querySelectorAll('img[src="x"]').length, 0)
    assert.equal(xss.window.document.querySelector("#plan-list script"), null)
    assert.match((xss.window.document.getElementById("plan-title") as HTMLInputElement).value, /<img/)
    assert.match(xss.window.document.getElementById("plan-print-title")?.textContent || "", /<img/)
    assert.equal(xss.window.document.querySelector("#plan-print-title img"), null)
    xss.window.close()

    const avatarUser = {
      id: "123e4567-e89b-42d3-a456-426614174000",
      name: "Derek",
      email: "derek@example.com",
      image: "javascript:alert(1)",
    }
    const badAvatar = await page(fs.readFileSync(path.join(root, "index.html"), "utf8"), `${origin}/`, avatarUser, [])
    assert.equal(badAvatar.window.document.querySelector("[data-account-slot] img"), null)
    assert.match(badAvatar.window.document.querySelector("[data-account-slot]")?.textContent || "", /Derek/)
    badAvatar.window.close()
    const goodAvatar = await page(fs.readFileSync(path.join(root, "index.html"), "utf8"), `${origin}/`, {
      ...avatarUser,
      image: "https://lh3.googleusercontent.com/a/example",
    }, [])
    const avatar = goodAvatar.window.document.querySelector("[data-account-slot] img") as HTMLImageElement
    assert.ok(avatar)
    assert.match(avatar.src, /^https:\/\/lh3\.googleusercontent\.com\//)
    goodAvatar.window.close()

    const noOrigin = await api(origin, coachA, "POST", "/api/plans", { title: "Nope" }, { omitOrigin: true })
    assert.equal(noOrigin.status, 403)
    const tooBig = await api(origin, coachA, "POST", "/api/plans", { title: "Big", notes: "n".repeat(40_000) })
    assert.equal(tooBig.status, 400)
    assert.match(tooBig.data.error, /too large/i)
    const badId = await api(origin, coachA, "GET", "/api/plans/not-a-uuid")
    assert.equal(badId.status, 404)
    const manyItems = await api(origin, coachA, "POST", "/api/plans", {
      title: "Too many",
      items: Array.from({ length: 61 }, (_item, index) => ({ slug: `drill-${index}`, minutes: 1, note: "" })),
    })
    assert.equal(manyItems.status, 400)

    await getPool().query(
      `INSERT INTO plans (user_id, title) SELECT $1, 'cap ' || g FROM generate_series(1, 100) g`,
      [userId]
    )
    const capped = await api(origin, coachA, "POST", "/api/plans", { title: "One more" })
    assert.equal(capped.status, 400)
    assert.match(capped.data.error, /100/)

    const poisonJar = new CookieJar()
    const poisonResponse = await fetch(`${origin}/api/auth/csrf`, { headers: { cookie: poisonJar.header() } })
    poisonJar.absorb(poisonResponse)
    const poisonCsrf = ((await poisonResponse.json()) as { csrfToken?: string }).csrfToken || ""
    const poisonBody = new URLSearchParams({
      csrfToken: poisonCsrf,
      email: "poisoned@example.com",
      callbackUrl: `${origin}/account/`,
    })
    await fetch(`${origin}/api/auth/signin/resend`, {
      method: "POST",
      headers: {
        cookie: poisonJar.header(),
        "content-type": "application/x-www-form-urlencoded",
        "X-Auth-Return-Redirect": "1",
        "x-forwarded-host": "evil.example",
      },
      body: poisonBody,
    })
    const poisonLink = (await (await fetch(`${origin}/api/dev/magic-link`)).json()) as { url?: string }
    assert.ok(poisonLink.url)
    assert.equal(new URL(poisonLink.url).host, new URL(origin).host)
    assert.doesNotMatch(poisonLink.url, /evil\.example/)

    const redirectJar = new CookieJar()
    await postAuth(origin, redirectJar, "signin/resend", {
      email: "redirect@example.com",
      callbackUrl: "https://evil.example/phish",
    })
    const redirectLink = (await (await fetch(`${origin}/api/dev/magic-link`)).json()) as { url?: string }
    assert.ok(redirectLink.url)
    const landed = await finalUrl(new CookieJar(), redirectLink.url)
    assert.equal(new URL(landed).origin, origin)
    assert.doesNotMatch(landed, /evil\.example/)

    const coachC = await signIn(origin, "coach-c@example.com")
    const createdC = await api(origin, coachC, "POST", "/api/plans", { title: "Keep me" })
    assert.equal(createdC.status, 201)
    const coachCId = ((await api(origin, coachC, "GET", "/api/auth/session")).data.user.id) as string
    const unconfirmed = await api(origin, coachA, "DELETE", "/api/account", { confirm: "no" })
    assert.equal(unconfirmed.status, 400)
    const deleted = await api(origin, coachA, "DELETE", "/api/account", {
      confirm: "delete my account",
      user_id: coachCId,
    })
    assert.equal(deleted.status, 200)
    const coachAGone = await api(origin, coachA, "GET", "/api/plans")
    assert.equal(coachAGone.status, 401)
    const coachCStill = await api(origin, coachC, "GET", "/api/plans")
    assert.equal(coachCStill.status, 200)
    assert.equal(coachCStill.data.plans[0].title, "Keep me")
    const userRows = await getPool().query("SELECT id FROM users WHERE id = $1", [userId])
    assert.equal(userRows.rowCount, 0)
    const otherRows = await getPool().query("SELECT id FROM users WHERE id = $1", [coachCId])
    assert.equal(otherRows.rowCount, 1)

    process.env.VERCEL_ENV = "production"
    assert.equal(devMagicLinkEnabled(), false)
    const hiddenLink = await fetch(`${origin}/api/dev/magic-link`)
    assert.equal(hiddenLink.status, 404)
    delete process.env.VERCEL_ENV
    assert.equal(devMagicLinkEnabled(), true)

    const deliveryForResend = process.env.EMAIL_DELIVERY
    delete process.env.EMAIL_DELIVERY
    assert.equal(devMagicLinkEnabled(), false)
    const fetchBeforeResend = globalThis.fetch
    const sent: { idempotencyKey: string; body: { from?: string; to?: string; subject?: string; text?: string; html?: string } }[] = []
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url
      if (url === "https://api.resend.com/emails") {
        const headers = new Headers(init?.headers)
        sent.push({
          idempotencyKey: headers.get("idempotency-key") || "",
          body: JSON.parse(String(init?.body || "{}")) as { from?: string; to?: string; subject?: string; text?: string; html?: string },
        })
        return new Response(JSON.stringify({ id: "email_123" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        })
      }
      return fetchBeforeResend(input, init)
    }) as typeof fetch
    try {
      const lineupJar = new CookieJar()
      const started = await postAuth(origin, lineupJar, "signin/resend", {
        email: "lineup-signup@example.com",
        callbackUrl: `${origin}/lineups/`,
      })
      assert.ok(started.url)
      assert.match(started.url, /verify-request/)
      assert.equal(sent.length, 1)
      assert.equal(sent[0].body.from, "Hockey Skills & Drills <plans@example.com>")
      assert.equal(sent[0].body.to, "lineup-signup@example.com")
      assert.match(sent[0].body.subject || "", /Hockey Skills & Drills/)
      assert.match(sent[0].body.text || "", /create your free account or sign in/i)
      assert.match(sent[0].body.html || "", /create your free account or sign in/i)
      assert.match(sent[0].body.html || "", /&amp;/)
      assert.match(sent[0].idempotencyKey, /^magic-link\/[A-Za-z0-9_-]+$/)
      const link = (sent[0].body.text || "").match(/https?:\/\/\S+/)?.[0]
      assert.ok(link)
      assert.match(decodeURIComponent(link), /\/lineups\/?/)
      globalThis.fetch = fetchBeforeResend
      const lineupSession = new CookieJar()
      const landed = await finalUrl(lineupSession, link)
      assert.match(new URL(landed).pathname, /\/lineups\/?$/)
      assert.ok(lineupSession.names().some((name) => name.includes("session-token")))
    } finally {
      globalThis.fetch = fetchBeforeResend
      process.env.EMAIL_DELIVERY = deliveryForResend
    }

    let limited = 0
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const result = await postAuth(origin, new CookieJar(), "signin/resend", {
        email: "bomb@example.com",
        callbackUrl: `${origin}/account/`,
      })
      if ((result as { error?: string }).error) limited += 1
    }
    const sixth = await fetch(`${origin}/api/auth/signin/resend`, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        origin,
      },
      body: new URLSearchParams({ email: "bomb@example.com", csrfToken: "ignored", callbackUrl: `${origin}/account/` }),
    })
    assert.equal(sixth.status, 429)
    const sixthBody = (await sixth.json()) as { error?: string }
    assert.match(sixthBody.error || "", /too many/i)
    assert.doesNotMatch(JSON.stringify(sixthBody), /bomb@example.com/)
    assert.ok(limited >= 1)
  } finally {
    await close(server)
    await closePool()
  }
}

function readBody(req: http.IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on("data", (chunk) => chunks.push(Buffer.from(chunk)))
    req.on("end", () => resolve(Buffer.concat(chunks)))
    req.on("error", reject)
  })
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
