// Stable proxy. HTML, CSS, JavaScript, API and raw content all come from Render.
const origin = "https://key-98a9.onrender.com";
export default {
  async fetch(request, env = {}) {
    const url = new URL(request.url);
    const fail = (status, error) =>
      Response.json(
        { error },
        { status, headers: { "Cache-Control": "no-store" } },
      );
    if (!["GET", "HEAD", "POST"].includes(request.method))
      return fail(405, "Phương thức không hỗ trợ");
    if (
      request.method === "POST" &&
      request.headers.has("Origin") &&
      request.headers.get("Origin") !== url.origin
    )
      return fail(403, "Nguồn yêu cầu không hợp lệ");
    // Assign only the path and query so even a path starting with // cannot change hosts.
    if (url.pathname === "/admin/")
      return Response.redirect(url.origin + "/admin", 308);
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const path = url.pathname;
    const heavy = path === "/api/file";
    const max = heavy ? 10 * 1024 * 1024 + 4096 : 16384;
    if (Number(request.headers.get("Content-Length") || 0) > max)
      return fail(413, "Yêu cầu quá lớn");
    if (
      heavy &&
      !/(?:^|; *)__Host-noa=[a-f0-9]{64}(?:;|$)/.test(
        request.headers.get("cookie") || "",
      )
    )
      return fail(401, "Cần đăng nhập");
    if (
      !/^\/(?:admin|health|version|app\.js|style\.css|api\/[a-z-]+|raw\/[0-9a-f]{32}|noa-dark-v3\/(?:app\.js|style\.css))?$/.test(
        path,
      )
    )
      return fail(404, "Không tìm thấy");
    try {
      for (const binding of [
        env.REQUESTS,
        path === "/api/login"
          ? env.LOGINS
          : path.startsWith("/raw/")
            ? env.RAW_READS
            : null,
      ]) {
        if (binding && !(await binding.limit({ key: ip })).success) {
          const response = fail(
            429,
            "Quá nhiều yêu cầu. Hãy thử lại sau một phút.",
          );
          response.headers.set("Retry-After", "60");
          return response;
        }
      }
    } catch {
      return fail(503, "Tạm thời không kiểm tra được giới hạn truy cập.");
    }
    const target = new URL(origin);
    target.pathname = url.pathname;
    target.search = url.search;
    const headers = new Headers();
    for (const name of ["Content-Type", "Cookie", "Accept"]) {
      if (request.headers.has(name))
        headers.set(name, request.headers.get(name));
    }
    if (env.EDGE_SECRET) {
      headers.set("X-Edge-Secret", env.EDGE_SECRET);
      headers.set("X-Client-IP", request.headers.get("CF-Connecting-IP") || "");
    }
    try {
      const response = await fetch(target, {
        method: request.method,
        headers,
        body: request.body,
        redirect: "manual",
        cf: { cacheEverything: false, cacheTtl: 0 },
      });
      if (response.status >= 300 && response.status < 400)
        return fail(502, "Render trả về chuyển hướng ngoài dự kiến.");
      if (response.headers.get("x-render-routing") === "no-deploy")
        return fail(502, "Render chưa có bản triển khai hoạt động.");
      return response;
    } catch {
      return fail(502, "Không kết nối được Render.");
    }
  },
};
