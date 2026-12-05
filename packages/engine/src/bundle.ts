// The engine bundle: every PoB2 file the engine needs, packed into one gzip download.
// Layout (before gzip): [u32 LE header length][header JSON][file bytes, concatenated]

import type { PobFile } from "./runtime.ts";

export interface BundleHeader {
  pobVersion: string;
  files: { path: string; offset: number; size: number }[];
}

export interface Bundle {
  header: BundleHeader;
  files: PobFile[];
}

export function parseBundle(buffer: ArrayBuffer): Bundle {
  const view = new DataView(buffer);
  const headerLength = view.getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headerLength))) as BundleHeader;
  const dataStart = 4 + headerLength;
  const files = header.files.map((f) => ({ path: f.path, data: new Uint8Array(buffer, dataStart + f.offset, f.size) }));
  return { header, files };
}

/**
 * Downloads the bundle. The file is gzip-compressed, but some servers label it as
 * gzip-encoded and the browser then decompresses it already, so check the magic bytes.
 */
export async function fetchBundle(url: string): Promise<Bundle> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to download engine bundle (${response.status})`);
  let buffer = await response.arrayBuffer();
  const head = new Uint8Array(buffer, 0, 2);
  if (head[0] === 0x1f && head[1] === 0x8b) {
    const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip"));
    buffer = await new Response(stream).arrayBuffer();
  }
  return parseBundle(buffer);
}
