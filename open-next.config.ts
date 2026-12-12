import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// No incremental cache binding is needed: the app renders data client-side
// from Convex and does not use ISR / "use cache". Add an R2 cache here if
// that changes (see https://opennext.js.org/cloudflare/caching).
export default defineCloudflareConfig({});
