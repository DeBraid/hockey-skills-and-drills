import { handlePlans } from "../lib/routes.js"

export default {
  fetch(request: Request): Promise<Response> {
    return handlePlans(request)
  },
}
