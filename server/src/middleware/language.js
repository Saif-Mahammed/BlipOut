const SUPPORTED_LANGUAGES = new Set(["en", "hi", "ta", "te", "mr", "bn", "gu", "kn", "ml", "pa"]);

export function normalizeLanguage(value) {
  const raw = String(value || "")
    .trim()
    .toLowerCase()
    .split(",")[0]
    .split(";")[0]
    .replace("_", "-");
  const lang = raw.split("-")[0];
  return SUPPORTED_LANGUAGES.has(lang) ? lang : "en";
}

export function attachLanguage(req, res, next) {
  req.lang = normalizeLanguage(req.query?.lang || req.headers["accept-language"]);
  next();
}

export { SUPPORTED_LANGUAGES };
