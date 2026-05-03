const FALLBACK_ERROR_MESSAGE = "Something went wrong. Please try again.";

export function getFriendlyErrorMessage(error, fallback = FALLBACK_ERROR_MESSAGE) {
  const rawMessage =
    typeof error === "string"
      ? error
      : error?.userMessage || error?.message || error?.error?.message || error?.error || "";
  const message = String(rawMessage || "").trim();

  if (!message) return fallback;

  if (
    message.includes("RATE_LIMITED") ||
    message.toLowerCase().includes("too many requests") ||
    error?.code === "RATE_LIMITED" ||
    error?.status === 429
  ) {
    return "Too many attempts. Please wait a moment and try again.";
  }

  if (
    message.startsWith("{") ||
    message.startsWith("[") ||
    message.includes('"success"') ||
    message.includes('"requestId"') ||
    message.includes('"code"')
  ) {
    try {
      const parsed = JSON.parse(message);
      return getFriendlyErrorMessage(parsed, fallback);
    } catch {
      return fallback;
    }
  }

  if (message.includes("Failed to fetch") || message.includes("ERR_CONNECTION_REFUSED")) {
    return "Could not connect to BlipOut right now. Please try again.";
  }

  return message.length > 180 ? fallback : message;
}
