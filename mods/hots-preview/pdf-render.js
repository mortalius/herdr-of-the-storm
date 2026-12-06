// PDF pages as PNGs: drawn by macOS's PDFKit through osascript or Windows.Data.Pdf
// through PowerShell (nothing to install), on Linux by poppler's pdftoppm. Pages land in data/hots-preview/
// in the Herdr home, because image() only reads files from there. A page is named
// by its file, its modification time and its number, so an edited PDF renders anew.
import { exec, appHome, window, settings } from "herdr";
import { systemOf, distroPath } from "./platform.js";
import { key } from "./cache-key.js";
import { programs, pdfPages } from "./programs.js";

const WIDTH = 1600; // pixels across: sharp in a wide tab on a Retina screen, ~0.5 MB a page

/** Renders pages from..to (1-based, clamped). Resolves { count, pages: [{ n, path, width, height }] }. */
export async function renderPages(file, from, to) {
  const system = systemOf(window()?.platform, null, settings()?.wsl), home = `${appHome().split("\\").join("/")}/data/hots-preview`;
  const dir = system === "wsl" ? distroPath(home) : home, k = key(file);
  return pdfPages(system, await exec(...programs(system).pdf(file, dir, k, from, to, WIDTH)), k);
}
