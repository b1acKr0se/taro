/**
 * Serves an image file to the client, which cannot read the daemon's disk. Only from the
 * directories that hold images Taro shows — evidence, images the user sent, Paseo's copies of
 * images an agent read, the system tmp directory, where agents keep the scratch images they
 * view, and `/mnt/data`, where Codex agents write what they present — so a chat cannot be used to read any other file.
 */
import { open, readdir, realpath, stat, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { imagePixelSize } from "../shared/image-size";
import { evidenceDirectory, sentImagesDirectory } from "./data-dir";

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

const MIME_TYPES: Readonly<Record<string, string>> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
};

export interface ImageRoots {
  /** Directories whose files may be served. */
  fixed: string[];
  /** Where Paseo writes `paseo-attachments-*` directories. */
  attachmentsParent: string;
  /** An agent views the images it renders in a scratch folder here (`mktemp -d`), which Paseo shows and so must Taro. */
  scratch: string;
  /** Where Codex owners write the files they present (`/mnt/data`, the name ChatGPT's sandbox uses). */
  codexData: string;
}

export function defaultImageRoots(): ImageRoots {
  return { fixed: [evidenceDirectory(), sentImagesDirectory()], attachmentsParent: tmpdir(), scratch: tmpdir(), codexData: "/mnt/data" };
}

export function mimeTypeFor(path: string): string | null {
  return MIME_TYPES[extname(path).toLowerCase()] ?? null;
}

/** A `file://` URI (segments %-encoded) or an absolute path, as an absolute path; null for anything else. */
export function localPathOf(source: string): string | null {
  if (source.startsWith("sandbox:")) {
    // Codex writes `sandbox:/mnt/data/x.png`, with one to three slashes after the colon.
    const path = source.slice("sandbox:".length).replace(/^\/*/, "/");
    return isAbsolute(path) ? path : null;
  }
  if (source.startsWith("file://")) {
    try {
      return fileURLToPath(source);
    } catch {
      return null;
    }
  }
  return isAbsolute(source) ? source : null;
}

function isInside(root: string, path: string): boolean {
  const between = relative(root, path);
  return between !== "" && !between.startsWith("..") && !isAbsolute(between);
}

async function realOrNull(path: string): Promise<string | null> {
  try {
    return await realpath(path);
  } catch {
    return null;
  }
}

export interface ServedImage {
  mimeType: string;
  data: string;
  width?: number;
  height?: number;
}

/** Every allowed root, resolved through symlinks, so a link inside one cannot lead out of it. */
async function allowedRoots(roots: ImageRoots): Promise<string[]> {
  const attachments = await readdir(roots.attachmentsParent, { withFileTypes: true })
    .then((entries) => entries.filter((entry) => entry.isDirectory() && entry.name.startsWith("paseo-attachments-")).map((entry) => join(roots.attachmentsParent, entry.name)))
    .catch(() => [] as string[]);
  const resolved = await Promise.all([...roots.fixed, roots.scratch, roots.codexData, ...attachments].map((root) => realOrNull(root)));
  return resolved.filter((root): root is string => root !== null);
}

/** The real path of the image at `source` when Taro may serve it (an image type, inside an allowed root), else null. */
async function servablePath(source: string, roots: ImageRoots): Promise<{ real: string; mimeType: string } | null> {
  const path = localPathOf(source);
  if (path === null) return null;
  const mimeType = mimeTypeFor(path);
  if (mimeType === null) return null;
  const real = await realOrNull(resolve(path));
  if (real === null || mimeTypeFor(real) === null) return null;
  const allowed = await allowedRoots(roots);
  if (!allowed.some((root) => isInside(root, real))) return null;
  return { real, mimeType };
}

/** The image at `source`, base64 with its size in pixels when its header shows it (TR-164), or null when it is not an image Taro may serve. */
export async function readImage(source: string, roots: ImageRoots = defaultImageRoots()): Promise<ServedImage | null> {
  const found = await servablePath(source, roots);
  if (found === null) return null;
  try {
    const info = await stat(found.real);
    if (!info.isFile() || info.size > MAX_IMAGE_BYTES) return null;
    const bytes = await readFile(found.real);
    const size = imagePixelSize(bytes);
    return { mimeType: found.mimeType, data: bytes.toString("base64"), ...(size === null ? {} : size) };
  } catch {
    return null;
  }
}

/** How much of a file is read to find its size: a JPEG's size can follow a large EXIF or thumbnail block. */
export const SIZE_HEADER_BYTES = 256 * 1024;

/**
 * The image's size in pixels from the start of its file alone (TR-334), so the chat can reserve each
 * image's space before the whole file has crossed the wire; null when it may not be served or its header shows no size.
 */
export async function readImageSize(source: string, roots: ImageRoots = defaultImageRoots()): Promise<{ width: number; height: number } | null> {
  const found = await servablePath(source, roots);
  if (found === null) return null;
  try {
    const info = await stat(found.real);
    if (!info.isFile() || info.size > MAX_IMAGE_BYTES) return null;
    const handle = await open(found.real, "r");
    try {
      const buffer = Buffer.alloc(Math.min(info.size, SIZE_HEADER_BYTES));
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
      return imagePixelSize(buffer.subarray(0, bytesRead));
    } finally {
      await handle.close();
    }
  } catch {
    return null;
  }
}
