__API_DOMAIN__ {
  encode zstd gzip

  handle /api/* {
    reverse_proxy 127.0.0.1:4000
  }

  handle /uploads/* {
    header Cache-Control "public, max-age=31536000, immutable"
    reverse_proxy 127.0.0.1:4000
  }

  handle /blipout-admin* {
    reverse_proxy 127.0.0.1:4000
  }

  handle /customer-care* {
    reverse_proxy 127.0.0.1:4000
  }

  handle /developer-portal* {
    reverse_proxy 127.0.0.1:4000
  }

  handle / {
    respond 200 {
      body "{\"success\":true,\"data\":{\"service\":\"BlipOut API edge\",\"api\":\"https://__API_DOMAIN__/api/health\"}}"
      close
    }
  }
}
