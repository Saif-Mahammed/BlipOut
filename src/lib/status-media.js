const DIRECT_VIDEO_EXTENSIONS = [".mp4", ".webm", ".ogg", ".mov", ".m4v"];
const DIRECT_IMAGE_EXTENSIONS = [".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".svg"];

function hasExtension(pathname, extensions) {
  const lower = String(pathname || "").toLowerCase();
  return extensions.some((extension) => lower.endsWith(extension));
}

function extractYouTubeId(url) {
  const hostname = String(url.hostname || "").replace(/^www\./, "").toLowerCase();
  const parts = url.pathname.split("/").filter(Boolean);

  if (hostname === "youtu.be") {
    return parts[0] || null;
  }

  if (hostname === "youtube.com" || hostname === "m.youtube.com") {
    if (url.searchParams.get("v")) {
      return url.searchParams.get("v");
    }

    if (parts[0] === "shorts" || parts[0] === "embed") {
      return parts[1] || null;
    }
  }

  return null;
}

function extractVimeoId(url) {
  const hostname = String(url.hostname || "").replace(/^www\./, "").toLowerCase();
  if (hostname !== "vimeo.com" && hostname !== "player.vimeo.com") {
    return null;
  }

  const match = url.pathname.match(/(\d+)/);
  return match?.[1] || null;
}

export function normalizeStatusMedia(mediaType, mediaUrl) {
  const rawUrl = String(mediaUrl || "").trim();
  if (!rawUrl) {
    return null;
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    return {
      kind: mediaType === "video" ? "unsupported" : "image",
      src: rawUrl,
    };
  }

  if (mediaType === "video") {
    const youTubeId = extractYouTubeId(parsedUrl);
    if (youTubeId) {
      return {
        kind: "embed",
        src: `https://www.youtube.com/embed/${youTubeId}`,
      };
    }

    const vimeoId = extractVimeoId(parsedUrl);
    if (vimeoId) {
      return {
        kind: "embed",
        src: `https://player.vimeo.com/video/${vimeoId}`,
      };
    }

    if (hasExtension(parsedUrl.pathname, DIRECT_VIDEO_EXTENSIONS)) {
      return {
        kind: "video",
        src: rawUrl,
      };
    }

    return {
      kind: "unsupported",
      src: rawUrl,
    };
  }

  if (hasExtension(parsedUrl.pathname, DIRECT_IMAGE_EXTENSIONS)) {
    return {
      kind: "image",
      src: rawUrl,
    };
  }

  return {
    kind: "image",
    src: rawUrl,
  };
}
