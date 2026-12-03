import { handleHealth, handleMagicLink } from "../lib/routes.js"

// /api/dev/magic-link rewrites here so the dev helper is not its own function.
export default {
  fetch(request: Request): Response {
    if (new URL(request.url).searchParams.get("__dev") === "magic-link") return handleMagicLink()
    return handleHealth()
  },
}
