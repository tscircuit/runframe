import { API_BASE } from "lib/components/RunFrameWithApi/api-base"

export type EasyEdaProxyFetchOptions = {
  apiBase?: string
  headers?: Record<string, string>
}

export const createEasyEdaProxyFetch =
  (opts?: EasyEdaProxyFetchOptions) =>
  (url: RequestInfo | URL, options?: RequestInit) => {
    const isRequest = typeof Request !== "undefined" && url instanceof Request
    const targetUrl =
      typeof url === "string"
        ? url
        : url instanceof URL
          ? url.toString()
          : url.url
    const sourceHeaders = new Headers(isRequest ? url.headers : undefined)
    if (options?.headers) {
      new Headers(options.headers).forEach((value, key) => {
        sourceHeaders.set(key, value)
      })
    }
    const headers: Record<string, string> = {}
    sourceHeaders.forEach((value, key) => {
      headers[key] = value
    })
    const apiBase = (opts?.apiBase ?? API_BASE).replace(/\/+$/, "")

    return fetch(`${apiBase}/proxy`, {
      ...(isRequest ? { method: url.method } : {}),
      ...options,
      headers: {
        ...headers,
        "X-Target-Url": targetUrl,
        "X-Sender-Origin": headers.origin ?? "",
        "X-Sender-Host": headers.host ?? "https://easyeda.com",
        "X-Sender-Referer": headers.referer ?? "",
        "X-Sender-User-Agent": headers["user-agent"] ?? "",
        "X-Sender-Cookie": headers.cookie ?? "",
        authority: headers.authority ?? "",
        "content-type": headers["content-type"] ?? "",
        ...opts?.headers,
      },
    })
  }
