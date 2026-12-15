import Cookies from "js-cookie";

export const SCHOOL_SECTIONS = ["ebtday", "middle", "thanawy"];
export const ALL_SECTIONS = [...SCHOOL_SECTIONS, "platform"];
export const DEFAULT_SECTION = "middle";
export const SECTION_COOKIE = "school_section";

export const SECTIONS_META = {
  ebtday: {
    key: "ebtday",
    label: "القسم الابتدائي",
    shortLabel: "الابتدائي",
    prefix: "/ebtday",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotClass: "bg-emerald-500",
    gradientClass: "from-emerald-600 to-teal-600",
    accentBorder: "border-emerald-200",
  },
  middle: {
    key: "middle",
    label: "القسم المتوسط",
    shortLabel: "المتوسط",
    prefix: "/middle",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    dotClass: "bg-blue-600",
    gradientClass: "from-blue-600 to-indigo-600",
    accentBorder: "border-blue-200",
  },
  thanawy: {
    key: "thanawy",
    label: "القسم الثانوي",
    shortLabel: "الثانوي",
    prefix: "/thanawy",
    badgeClass: "bg-purple-50 text-purple-700 border-purple-200",
    dotClass: "bg-purple-600",
    gradientClass: "from-purple-600 to-violet-600",
    accentBorder: "border-purple-200",
  },
  platform: {
    key: "platform",
    label: "إدارة المنصة",
    shortLabel: "مدير المنصة",
    prefix: "/platform",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    dotClass: "bg-amber-500",
    gradientClass: "from-slate-800 to-slate-900",
    accentBorder: "border-amber-200",
  },
};

export function getSectionFromPathname(pathname = "") {
  const clean = String(pathname || "").split("?")[0];
  for (const sec of ALL_SECTIONS) {
    if (clean === `/${sec}` || clean.startsWith(`/${sec}/`)) {
      return sec;
    }
  }
  return null;
}

export function stripSectionPrefix(pathname = "") {
  const clean = String(pathname || "");
  const sec = getSectionFromPathname(clean);
  if (!sec) return clean || "/";
  const rest = clean.slice(sec.length + 1);
  return rest.startsWith("/") ? rest : rest ? `/${rest}` : "/";
}

export function getActiveSection(pathnameOverride) {
  const fromOverride = getSectionFromPathname(pathnameOverride);
  if (fromOverride) return fromOverride;

  if (typeof window !== "undefined") {
    const fromPath = getSectionFromPathname(window.location.pathname);
    if (fromPath) return fromPath;
    const fromCookie = Cookies.get(SECTION_COOKIE);
    if (fromCookie && ALL_SECTIONS.includes(fromCookie)) {
      return fromCookie;
    }
  }
  return DEFAULT_SECTION;
}

export function setActiveSectionCookie(section) {
  if (typeof window === "undefined") return;
  if (!ALL_SECTIONS.includes(section)) return;
  Cookies.set(SECTION_COOKIE, section, { expires: 90, path: "/", sameSite: "lax" });
}

export function withSectionPath(path = "/", sectionOverride) {
  if (!path) return "/";
  if (path.startsWith("/platform")) return path;

  const clean = stripSectionPrefix(path);
  const rawSec = sectionOverride || getActiveSection();
  const targetSec = SCHOOL_SECTIONS.includes(rawSec) ? rawSec : DEFAULT_SECTION;

  return clean === "/" ? `/${targetSec}` : `/${targetSec}${clean}`;
}
