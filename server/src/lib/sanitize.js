import sanitizeHtml from "sanitize-html";

const TEXT_ONLY_OPTIONS = {
  allowedTags: [],
  allowedAttributes: {},
};

const RICH_TEXT_OPTIONS = {
  allowedTags: ["b", "i", "em", "strong", "p", "br"],
  allowedAttributes: {},
};

export function sanitizeText(input) {
  if (typeof input !== "string") return input;
  return sanitizeHtml(input, TEXT_ONLY_OPTIONS).trim();
}

export function sanitizeRichText(input) {
  if (typeof input !== "string") return input;
  return sanitizeHtml(input, RICH_TEXT_OPTIONS).trim();
}
