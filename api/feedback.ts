import { handleFeedback } from "../lib/feedback.js"

export default {
  fetch(request: Request): Promise<Response> {
    return handleFeedback(request)
  },
}
