/**
 * Shared off-screen DOM capture utility for PNG / PDF exports.
 * Clones the target element into a fixed desktop-width off-screen container
 * so mobile viewports never clip, wrap, or offset RTL layouts.
 */

export function isMobileViewport() {
  if (typeof window === "undefined") return false;
  return (
    window.innerWidth < 768 ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
  );
}

const waitPaint = (delayMs) =>
  new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve, delayMs));
  });

async function waitForCloneImages(root) {
  const images = Array.from(root.querySelectorAll("img"));
  if (images.length === 0) return;

  await Promise.all(
    images.map(
      (img) =>
        new Promise((resolve) => {
          if (img.complete) {
            resolve();
            return;
          }
          const timer = setTimeout(resolve, 2000);
          const done = () => {
            clearTimeout(timer);
            resolve();
          };
          img.addEventListener("load", done, { once: true });
          img.addEventListener("error", done, { once: true });
        }),
    ),
  );
}

export async function captureElementOffscreen(
  element,
  {
    targetWidth = 700,
    format = "jpeg",
    quality = 0.95,
    pixelRatio,
    removeSelectors = [".no-export", ".no-print", "button"],
    afterClone,
  } = {},
) {
  if (!element) throw new Error("لم يتم العثور على العنصر المطلوب للتصدير");

  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const isMobile = isMobileViewport();
  const clone = element.cloneNode(true);

  const container = document.createElement("div");
  container.setAttribute("aria-hidden", "true");
  container.style.cssText = `
    position: fixed !important;
    left: -99999px !important;
    top: 0 !important;
    width: ${targetWidth}px !important;
    min-width: ${targetWidth}px !important;
    background: #ffffff !important;
    z-index: -9999 !important;
    pointer-events: none !important;
    overflow: visible !important;
    opacity: 1 !important;
    transform: none !important;
    direction: rtl !important;
    margin: 0 !important;
    padding: 0 !important;
  `;

  clone.style.cssText = `
    width: ${targetWidth}px !important;
    min-width: ${targetWidth}px !important;
    max-width: none !important;
    margin: 0 !important;
    background: #ffffff !important;
    display: block !important;
    visibility: visible !important;
    opacity: 1 !important;
    position: relative !important;
    left: 0 !important;
    right: auto !important;
    top: 0 !important;
    transform: none !important;
    overflow: visible !important;
    direction: rtl !important;
  `;

  container.appendChild(clone);
  document.body.appendChild(container);

  try {
    if (removeSelectors?.length > 0) {
      clone
        .querySelectorAll(removeSelectors.join(", "))
        .forEach((node) => node.remove());
    }

    if (typeof afterClone === "function") {
      await afterClone(clone);
    }

    await waitForCloneImages(clone);
    await waitPaint(isMobile ? 220 : 100);

    const w = Math.max(
      clone.scrollWidth || 0,
      clone.offsetWidth || 0,
      targetWidth,
    );
    const h = Math.max(clone.scrollHeight || 0, clone.offsetHeight || 0);

    if (w < 80 || h < 80) {
      throw new Error(`أبعاد العنصر غير صالحة للتصدير (w=${w}, h=${h})`);
    }

    const maxDim = isMobile ? 4096 : 8000;
    const desiredRatio = pixelRatio ?? (isMobile ? 1.8 : 2.2);
    const safeRatio = Math.max(
      1,
      Math.min(desiredRatio, maxDim / w, maxDim / h),
    );

    const { toPng, toJpeg } = await import("html-to-image");
    const opts = {
      backgroundColor: "#ffffff",
      pixelRatio: safeRatio,
      quality,
      cacheBust: true,
      skipFonts: true,
      fontEmbedCSS: "",
      width: w,
      height: h,
      style: {
        fontFamily: "'Tajawal', 'Cairo', 'Noto Sans Arabic', sans-serif",
        width: `${w}px`,
        minWidth: `${w}px`,
        margin: "0",
        transform: "none",
        direction: "rtl",
      },
      filter: (node) =>
        !node.classList?.contains("no-export") &&
        !node.classList?.contains("no-print"),
    };

    const dataUrl =
      format === "png" ? await toPng(clone, opts) : await toJpeg(clone, opts);

    if (!dataUrl || dataUrl.length < 1500) {
      throw new Error("الصورة الناتجة فارغة أو تالفة");
    }

    return { dataUrl, width: w, height: h };
  } finally {
    if (container.parentNode) {
      container.parentNode.removeChild(container);
    }
  }
}
