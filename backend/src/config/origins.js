// Frontend addresses that may call this server. Also used to check where a fingerprint (passkey) login comes from.
const extraOrigins = (process.env.FRONTEND_URL || "")
  .split(",")
  .map((o) => o.trim().replace(/\/$/, ""))
  .filter(Boolean);

const allowedOrigins = ["http://localhost:3000", "https://lk-academy.vercel.app", ...extraOrigins];

module.exports = { allowedOrigins };
