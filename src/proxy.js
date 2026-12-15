import { NextResponse } from "next/server";

const SCHOOL_SECTIONS = ["ebtday", "middle", "thanawy"];
const ALL_SECTIONS = [...SCHOOL_SECTIONS, "platform"];
const SECTION_COOKIE = "school_section";

function extractSection(pathname) {
  for (const sec of ALL_SECTIONS) {
    if (pathname === `/${sec}` || pathname.startsWith(`/${sec}/`)) {
      return sec;
    }
  }
  return null;
}

export function proxy(request) {
  const { pathname, search } = request.nextUrl;
  const section = extractSection(pathname);

  if (SCHOOL_SECTIONS.includes(section)) {
    const rest = pathname.slice(section.length + 1);
    const hasAuthCookie = Boolean(
      request.cookies.get("auth_token")?.value ||
        request.cookies.get("token")?.value,
    );

    // Visiting /ebtday, /middle, or /thanawy directly -> redirect to section login or dashboard
    if (!rest || rest === "/") {
      const targetUrl = new URL(
        `/${section}/${hasAuthCookie ? "dashboard" : "login"}`,
        request.url,
      );
      const res = NextResponse.redirect(targetUrl);
      res.cookies.set(SECTION_COOKIE, section, { path: "/", sameSite: "lax" });
      return res;
    }

    // Rewrite /ebtday/dashboard/... -> /dashboard/... while preserving section URL in browser
    const rewriteTarget = new URL(`${rest}${search}`, request.url);
    const res = NextResponse.rewrite(rewriteTarget);
    res.cookies.set(SECTION_COOKIE, section, { path: "/", sameSite: "lax" });
    return res;
  }

  if (section === "platform") {
    if (pathname === "/platform/login") {
      const res = NextResponse.rewrite(
        new URL(`/login${search}`, request.url),
      );
      res.cookies.set(SECTION_COOKIE, "platform", { path: "/", sameSite: "lax" });
      return res;
    }
    const res = NextResponse.next();
    res.cookies.set(SECTION_COOKIE, "platform", { path: "/", sameSite: "lax" });
    return res;
  }

  // Direct visit to root /login defaults to middle section
  if (pathname === "/login") {
    const res = NextResponse.next();
    res.cookies.set(SECTION_COOKIE, "middle", { path: "/", sameSite: "lax" });
    return res;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
