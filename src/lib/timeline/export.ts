import { invoke } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";

/**
 * Rasterise an on-screen SVG node to a PNG Blob at `scale`× resolution.
 * We use native <text>/<rect> (no foreignObject) and system fonts, so the
 * browser renders the SVG faithfully to canvas.
 */
export async function svgToPngBlob(svg: SVGSVGElement, scale = 2): Promise<Blob> {
  const width = Number(svg.getAttribute("width")) || svg.clientWidth;
  const height = Number(svg.getAttribute("height")) || svg.clientHeight;

  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const xml = new XMLSerializer().serializeToString(clone);
  const dataUrl = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(xml)));

  const img = new Image();
  img.width = width;
  img.height = height;
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Failed to render SVG to image"));
    img.src = dataUrl;
  });

  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0, width, height);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Failed to encode PNG"));
    }, "image/png");
  });
}

/**
 * Export the chart to a PNG the user saves via the native dialog.
 * Returns true if saved, false if the dialog was cancelled.
 */
export async function exportChartPng(svg: SVGSVGElement, defaultName = "timeline.png"): Promise<boolean> {
  const blob = await svgToPngBlob(svg, 2);
  const path = await save({
    defaultPath: defaultName,
    filters: [{ name: "PNG Image", extensions: ["png"] }],
  });
  if (!path) return false;
  const bytes = Array.from(new Uint8Array(await blob.arrayBuffer()));
  await invoke("write_file", { path, bytes });
  return true;
}

/**
 * Copy the chart PNG to the clipboard, for pasting straight into Slack/docs/email.
 * Returns true on success; clipboard image support varies by platform/webview.
 */
export async function copyChartPng(svg: SVGSVGElement): Promise<boolean> {
  try {
    const blob = await svgToPngBlob(svg, 2);
    const ClipboardItemCtor = (globalThis as { ClipboardItem?: typeof ClipboardItem }).ClipboardItem;
    if (!ClipboardItemCtor || !navigator.clipboard || !("write" in navigator.clipboard)) return false;
    await navigator.clipboard.write([new ClipboardItemCtor({ "image/png": blob })]);
    return true;
  } catch {
    return false;
  }
}
