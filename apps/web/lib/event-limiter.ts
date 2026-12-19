import { getEventRateLimit } from "./env";
import { createRateLimiter, type RateLimiter } from "./rate-limit";

let limiter: RateLimiter | undefined;
let configuredLimit = 0;

/** Process-wide event ingestion limiter, rebuilt if the env limit changes. */
export function getEventRateLimiter(): RateLimiter {
  const limit = getEventRateLimit();
  if (!limiter || configuredLimit !== limit) {
    limiter = createRateLimiter({ limit });
    configuredLimit = limit;
  }
  return limiter;
}
