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
