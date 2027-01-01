import { deflateSync } from "node:zlib";
import boldFont from "@expo-google-fonts/hind-siliguri/700Bold/HindSiliguri_700Bold.ttf?inline";
import regularFont from "@expo-google-fonts/hind-siliguri/500Medium/HindSiliguri_500Medium.ttf?inline";
import { decodeAnimated } from "@jsquash/webp/decode";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import resvgWasm from "@resvg/resvg-wasm/index_bg.wasm?url&inline";
import * as hb from "harfbuzzjs";
import { accentColors, initials } from "@/lib/card-accent";

/** The picture WhatsApp, Facebook and others show under a shared card link. */
export const SHARE_IMAGE = { width: 1200, height: 630 };

const INK = "#190D30";
const MAX_PHOTO_BYTES = 2_000_000;
const MAX_PHOTO_PIXELS = 4096 * 4096;

const fromDataUrl = (url: string) => Buffer.from(url.slice(url.indexOf(",") + 1), "base64");

function loadFont(dataUrl: string) {
  const bytes = fromDataUrl(dataUrl);
  const face = new hb.Face(new hb.Blob(new Uint8Array(bytes).buffer));
  return { font: new hb.Font(face), upem: face.upem };
}
type LoadedFont = ReturnType<typeof loadFont>;

let ready: Promise<{ bold: LoadedFont; regular: LoadedFont }> | undefined;
function load() {
  ready ??= initWasm(fromDataUrl(resvgWasm)).then(() => ({
    bold: loadFont(boldFont),
    regular: loadFont(regularFont),
  }));
  return ready;
}

/** Turned into shapes here, because the image library can't join Bangla letters properly. */
function shapeText(text: string, { font, upem }: LoadedFont, size: number) {
  const scale = size / upem;
  let x = 0;
  let missing = false;
  let paths = "";
  // Bangla and other letters follow different rules, so each stretch is done by itself
  for (const run of text.match(
    /[\u0964\u0965\u0980-\u09FF\u200C\u200D]+|[^\u0964\u0965\u0980-\u09FF\u200C\u200D]+/g,
  ) ?? []) {
    const buffer = new hb.Buffer();
    buffer.addText(run);
    buffer.guessSegmentProperties();
    hb.shape(font, buffer);
    for (const glyph of buffer.getGlyphInfosAndPositions()) {
      if (glyph.codepoint === 0) missing = true;
      const path = font.glyphToPath(glyph.codepoint);
      if (path) {
        const left = (x + (glyph.xOffset ?? 0)) * scale;
        const up = (glyph.yOffset ?? 0) * scale;
        paths += `<path transform="translate(${left.toFixed(2)} ${(-up).toFixed(2)}) scale(${scale.toFixed(5)} ${(-scale).toFixed(5)})" d="${path}"/>`;
      }
      x += glyph.xAdvance ?? 0;
    }
  }
  return { paths, width: x * scale, missing };
}

const letters = (text: string) =>
  Array.from(new Intl.Segmenter().segment(text), (part) => part.segment);

/** Without line breaks, and without emoji and letters the font can't draw. */
function cleanText(text: string | null | undefined, font: LoadedFont, max: number): string {
  return letters((text ?? "").slice(0, max * 4).replace(/\s+/g, " "))
    .slice(0, max)
    .filter((letter) => !shapeText(letter, font, 10).missing)
    .join("")
    .replace(/ +/g, " ")
    .trim();
}

/** Cuts a text into lines that fit, ending with "…" if there is more. */
function wrap(text: string, font: LoadedFont, size: number, width: number, maxLines: number) {
  const fits = (value: string) => shapeText(value, font, size).width <= width;
  const lines: string[] = [];
  let rest = text;
  while (rest && lines.length < maxLines) {
    const last = lines.length === maxLines - 1;
    if (fits(rest)) {
      lines.push(rest);
      return { lines, cut: false };
    }
    const words = rest.split(" ");
    let count = 0;
    while (count < words.length && fits(words.slice(0, count + 1).join(" "))) count++;
    if (last || count === 0) {
      const parts = letters(rest);
      let length = parts.length;
      while (length > 1 && !fits(`${parts.slice(0, length).join("").trim()}…`)) length--;
      lines.push(`${parts.slice(0, length).join("").trim()}…`);
      return { lines, cut: true };
    }
    lines.push(words.slice(0, count).join(" "));
    rest = words.slice(count).join(" ");
  }
  return { lines, cut: false };
}

function crc32(data: Buffer): number {
  let crc = ~0;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(data.length);
  const check = Buffer.alloc(4);
  check.writeUInt32BE(crc32(body));
  return Buffer.concat([size, body, check]);
}

function toPng(pixels: Uint8ClampedArray, width: number, height: number): Buffer {
  const rows = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    rows.set(pixels.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", header),
    pngChunk("IDAT", deflateSync(rows, { level: 1 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Only our own storage and Google: people could otherwise make the server open any address. */
function isPhotoHost(url: URL): boolean {
  const storage = process.env.SUPABASE_URL?.replace(/^\uFEFF/, "").trim();
  if (storage && url.origin === new URL(storage).origin) return true;
  return url.protocol === "https:" && url.hostname.endsWith(".googleusercontent.com");
}

async function readLimited(response: Response): Promise<Buffer | null> {
  const reader = response.body?.getReader();
  if (!reader) return null;
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(parts);
    size += value.length;
    if (size > MAX_PHOTO_BYTES) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
}

/** The photo as a data URL, or null if it can't be used. The image then shows initials. */
async function loadPhoto(address: string | null): Promise<string | null> {
  if (!address) return null;
  try {
    const url = new URL(address);
    if (!isPhotoHost(url)) return null;
    const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(4000) });
    const bytes = response.ok ? await readLimited(response) : null;
    if (!bytes) return null;

    if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") {
      const { frames } = await decodeAnimated(new Uint8Array(bytes).buffer, {
        maxPixels: MAX_PHOTO_PIXELS,
      });
      const { data, width, height } = frames[0].imageData;
      return `data:image/png;base64,${toPng(data, width, height).toString("base64")}`;
    }
    if (bytes.readUInt32BE(0) === 0x89504e47) {
      if (bytes.readUInt32BE(16) * bytes.readUInt32BE(20) > MAX_PHOTO_PIXELS) return null;
      return `data:image/png;base64,${bytes.toString("base64")}`;
    }
    if (bytes.readUInt16BE(0) === 0xffd8)
      return `data:image/jpeg;base64,${bytes.toString("base64")}`;
    return null;
  } catch (error) {
    console.warn("[share-image] Photo left out:", error);
    return null;
  }
}

export interface ShareImageCard {
  username: string;
  display_name: string | null;
  job_title?: string | null;
  company?: string | null;
  avatar_url: string | null;
  avatar_shape: string | null;
  accent_color: string | null;
  custom_accent_from: string | null;
  custom_accent_to: string | null;
  branding_hidden: boolean;
}

const hexColor = (value: string, fallback: string) =>
  /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value) ? value : fallback;

const LOGO = `<path d="M15.5 45.5L22.5 22.5" stroke="#C8C3D8" stroke-width="11.5"/><path d="M43.5 22.5V45.5" stroke="#C8C3D8" stroke-width="11.5"/><path d="M22.5 22.5L33 35L43.5 22.5" stroke="#FAF9FF" stroke-width="10.5"/><path d="M47.5 14.2C50.2 14.2 52.3 16.3 52.3 19" stroke="#A855F7" stroke-width="3.2"/><path d="M47.5 8.8C53.2 8.8 57.8 13.4 57.8 19" stroke="#A855F7" stroke-width="3.2"/>`;

export async function drawShareImage(card: ShareImageCard): Promise<Uint8Array> {
  const [{ bold, regular }, photo] = await Promise.all([load(), loadPhoto(card.avatar_url)]);
  const accent = accentColors(card.accent_color, card.custom_accent_from, card.custom_accent_to);
  const from = hexColor(accent.from, "#1B3C53");
  const to = hexColor(accent.to, "#456882");

  const text = (
    value: string,
    font: LoadedFont,
    size: number,
    x: number,
    y: number,
    fill: string,
  ) =>
    `<g transform="translate(${x} ${y})" fill="${fill}">${shapeText(value, font, size).paths}</g>`;

  const name = cleanText(card.display_name, bold, 80) || card.username;
  const role = cleanText(
    [card.job_title, card.company].filter((part) => part?.trim()).join(" · "),
    regular,
    120,
  );

  // As large as fits on two lines
  const textX = 496;
  const textWidth = 570;
  let nameSize = 84;
  let nameLines = wrap(name, bold, nameSize, textWidth, 2);
  while (nameSize > 52 && nameLines.cut) {
    nameSize -= 8;
    nameLines = wrap(name, bold, nameSize, textWidth, 2);
  }
  const roleLines = role ? wrap(role, regular, 36, textWidth, 2).lines : [];
  const address = wrap(`mytapcard.space/${card.username}`, bold, 30, textWidth - 56, 1).lines[0];

  const nameStep = nameSize * 1.16;
  const height =
    nameLines.lines.length * nameStep +
    (roleLines.length ? 8 + roleLines.length * 48 : 0) +
    36 +
    62;
  let y = (SHARE_IMAGE.height - height) / 2;
  let words = "";
  for (const line of nameLines.lines) {
    words += text(line, bold, nameSize, textX, y + nameSize * 0.9, INK);
    y += nameStep;
  }
  if (roleLines.length) y += 8;
  for (const line of roleLines) {
    words += text(line, regular, 36, textX, y + 34, "#5B5470");
    y += 48;
  }
  y += 36;
  const pill = shapeText(address, bold, 30).width + 56;
  words += `<rect x="${textX}" y="${y}" width="${pill}" height="62" rx="31" fill="${INK}"/>`;
  words += text(address, bold, 30, textX + 28, y + 41, "#FFFFFF");

  const corner = card.avatar_shape === "square" ? 24 : card.avatar_shape === "rounded" ? 64 : 150;
  const letter = cleanText(initials(name), bold, 2);
  const letterSize = 120;
  const picture = photo
    ? `<image x="136" y="165" width="300" height="300" preserveAspectRatio="xMidYMid slice" clip-path="url(#photo)" href="${photo}"/>`
    : `<rect x="136" y="165" width="300" height="300" rx="${corner}" fill="url(#accent)"/>` +
      (letter
        ? text(
            letter,
            bold,
            letterSize,
            286 - shapeText(letter, bold, letterSize).width / 2,
            315 + letterSize * 0.34,
            "#FFFFFF",
          )
        : "");

  const brand = card.branding_hidden
    ? ""
    : `<g transform="translate(1040 76)"><rect width="56" height="56" rx="16" fill="${INK}"/><g transform="translate(8 8) scale(0.625)" fill="none" stroke-linecap="round" stroke-linejoin="round">${LOGO}</g></g>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SHARE_IMAGE.width}" height="${SHARE_IMAGE.height}">
<defs><linearGradient id="accent" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>
<clipPath id="photo"><rect x="136" y="165" width="300" height="300" rx="${corner}"/></clipPath></defs>
<rect width="1200" height="630" fill="url(#accent)"/>
<rect x="56" y="48" width="1088" height="534" rx="48" fill="#FFFFFF"/>
<rect x="124" y="153" width="324" height="324" rx="${corner + 12}" fill="url(#accent)" opacity="0.22"/>
${picture}${words}${brand}</svg>`;

  const image = new Resvg(svg).render();
  const png = image.asPng();
  image.free();
  return png;
}
