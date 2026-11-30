import { readSession } from "./auth.js"
import { getPool } from "./db.js"
import { clientIp, json } from "./http.js"
import { consumeLimit } from "./rate-limit.js"
import { originAllowed } from "./routes.js"

const KINDS = new Set(["drill", "feedback", "bug"])
const AGE_GROUPS = new Set(["U7", "U9", "U11", "U13", "U15", "U18", "Junior", "Adult", "Other"])
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MAX_BODY = 8 * 1024
const MAX_MESSAGE = 2000
const HOURLY_LIMIT = 5

export interface FeedbackRow {
  id: number
  created_at: Date
  kind: string
  message: string
  email: string | null
  age_group: string | null
}

export async function handleFeedback(request: Request): Promise<Response> {
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405)
  if (!originAllowed(request)) return json({ error: "Could not complete that request." }, 403)
  let body: unknown
  try {
    body = await readBody(request)
  } catch (error) {
    if (error instanceof FeedbackInputError) return json({ error: error.message }, error.status)
    return json({ error: "Could not read that form." }, 400)
  }
  const parsed = parseFeedback(body)
  if (parsed.error) return json({ error: parsed.error }, 400)
  if (parsed.ignore) return json({ ok: true })
  try {
    const allowed = await consumeLimit("feedback", clientIp(request), HOURLY_LIMIT, 60 * 60)
    if (!allowed) return json({ error: "Too many notes sent. Try again later." }, 429)
    let userId: string | null = null
    const user = await readSession(request)
    if (user?.id) userId = user.id
    await getPool().query(
      `INSERT INTO feedback (kind, message, email, age_group, user_id)
       VALUES ($1, $2, $3, $4, $5)`,
      [parsed.kind, parsed.message, parsed.email, parsed.ageGroup, userId]
    )
    return json({ ok: true }, 201)
  } catch (error) {
    console.error("feedback endpoint failed", error instanceof Error ? error.message : error)
    return json({ error: "Could not send that note. Try again later." }, 500)
  }
}

export async function listFeedback(limit = 100): Promise<FeedbackRow[]> {
  const result = await getPool().query(
    `SELECT id, created_at, kind, message, email, age_group
     FROM feedback
     ORDER BY created_at DESC
     LIMIT $1`,
    [Math.min(200, Math.max(1, limit))]
  )
  return result.rows as FeedbackRow[]
}

function parseFeedback(input: unknown): {
  kind?: string
  message?: string
  email?: string | null
  ageGroup?: string | null
  ignore?: boolean
  error?: string
} {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { error: "Could not read that form." }
  }
  const body = input as Record<string, unknown>
  // Honeypot: treat as success and store nothing.
  if (filled(body.website) || filled(body.company)) return { ignore: true }
  const kind = typeof body.kind === "string" ? body.kind.trim() : ""
  if (!KINDS.has(kind)) return { error: "Choose a type." }
  const message = typeof body.message === "string" ? body.message.trim() : ""
  if (!message) return { error: "Write a message." }
  if (message.length > MAX_MESSAGE) return { error: "That message is too long." }
  let email: string | null = null
  if (typeof body.email === "string" && body.email.trim()) {
    email = body.email.trim()
    if (email.length > 254 || !EMAIL_RE.test(email)) return { error: "That email address does not look right." }
  }
  let ageGroup: string | null = null
  if (typeof body.age_group === "string" && body.age_group.trim()) {
    ageGroup = body.age_group.trim()
    if (!AGE_GROUPS.has(ageGroup)) return { error: "Choose an age group from the list." }
  }
  return { kind, message, email, ageGroup }
}

function filled(value: unknown): boolean {
  return typeof value === "string" && value.trim() !== ""
}

class FeedbackInputError extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

async function readBody(request: Request): Promise<unknown> {
  const claimed = Number(request.headers.get("content-length") || 0)
  if (Number.isFinite(claimed) && claimed > MAX_BODY) {
    throw new FeedbackInputError("That note is too large.", 413)
  }
  const text = await request.text()
  if (text.length > MAX_BODY) throw new FeedbackInputError("That note is too large.", 413)
  if (!text) return {}
  try {
    return JSON.parse(text)
  } catch {
    throw new FeedbackInputError("Could not read that form.")
  }
}
