import { onRequest as __llms_txt_js_onRequest } from "/workspace/wa/prod/functions/llms.txt.js"
import { onRequest as ___middleware_js_onRequest } from "/workspace/wa/prod/functions/_middleware.js"

export const routes = [
    {
      routePath: "/llms.txt",
      mountPath: "/",
      method: "",
      middlewares: [],
      modules: [__llms_txt_js_onRequest],
    },
  {
      routePath: "/",
      mountPath: "/",
      method: "",
      middlewares: [___middleware_js_onRequest],
      modules: [],
    },
  ]