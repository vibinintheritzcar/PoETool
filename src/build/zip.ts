// Reads the files in a .zip (a guide site's download of build planner files), in the browser.
// Only what a zip of a few small text files needs: stored or deflated entries, no encryption.

export interface ZipEntry {
  name: string;
  text: string;
}

const u16 = (b: DataView, o: number) => b.getUint16(o, true);
const u32 = (b: DataView, o: number) => b.getUint32(o, true);

async function inflate(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** The zip's files whose names pass `keep`, as text. Throws on something that isn't a zip. */
export async function readZip(bytes: ArrayBuffer, keep: (name: string) => boolean = () => true): Promise<ZipEntry[]> {
  const view = new DataView(bytes);
  // The end-of-central-directory record is in the last 64 KB (after an optional comment).
  let end = -1;
  for (let i = bytes.byteLength - 22; i >= Math.max(0, bytes.byteLength - 65_557); i--) {
    if (u32(view, i) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error("That isn't a zip file.");
  const count = u16(view, end + 10);
  let at = u32(view, end + 16);
  const out: ZipEntry[] = [];
  const decoder = new TextDecoder();
  for (let n = 0; n < count && at + 46 <= bytes.byteLength && u32(view, at) === 0x02014b50; n++) {
    const method = u16(view, at + 10);
    const size = u32(view, at + 20);
    const nameLen = u16(view, at + 28);
    const extraLen = u16(view, at + 30);
    const commentLen = u16(view, at + 32);
    const local = u32(view, at + 42);
    const name = decoder.decode(new Uint8Array(bytes, at + 46, nameLen));
    at += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith("/") || !keep(name)) continue;
    const start = local + 30 + u16(view, local + 26) + u16(view, local + 28);
    const raw = new Uint8Array(bytes.slice(start, start + size));
    if (method === 0) out.push({ name, text: decoder.decode(raw) });
    else if (method === 8) out.push({ name, text: decoder.decode(await inflate(raw)) });
  }
  return out;
}
