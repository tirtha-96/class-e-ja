import { SCHEMA_VERSION } from './constants';
import { DataError } from './schema';
import { migrate, parseRoutine, type SharedRoutine } from './transfer';

/** Longest payload that still makes a QR code a phone camera reads comfortably. */
export const MAX_QR_PAYLOAD = 1200;
/** Longest payload we accept. Also bounds how far a hostile link can decompress. */
const MAX_PAYLOAD = 32_000;

type Bytes = Uint8Array<ArrayBuffer>;
type Row = unknown[];

// Positional arrays instead of objects: field names would otherwise dominate a short link.
// Missing values become null in JSON, which the parsers read as "not set".
function pack({ profile: p, courses, sessions }: SharedRoutine): Row {
  const index = new Map(courses.map((course, i) => [course.id, i]));
  return [
    SCHEMA_VERSION,
    [
      p.name,
      p.institutionType,
      p.institutionName,
      p.section,
      p.group,
      p.shift,
      p.weekMode,
      p.weekAnchorDate,
      p.weekStartsOn,
      p.weekendDays,
      p.timezone,
    ],
    courses.map((c) => [c.title, c.code, c.teacher, c.room, c.color, c.alarmEnabled]),
    sessions.map((s) => [
      index.get(s.courseId),
      s.weekday,
      s.start,
      s.end,
      s.room,
      s.weekType,
      s.kind,
    ]),
  ];
}

function row(value: unknown): Row {
  if (!Array.isArray(value)) throw new DataError('invalid_data');
  return value;
}

function unpack(value: unknown): SharedRoutine {
  const [schemaVersion, profile, courses, sessions] = row(value);
  migrate({ schemaVersion });
  const p = row(profile);
  return parseRoutine({
    profile: {
      id: 'p',
      name: p[0],
      institutionType: p[1],
      institutionName: p[2],
      section: p[3],
      group: p[4],
      shift: p[5],
      weekMode: p[6],
      weekAnchorDate: p[7],
      weekStartsOn: p[8],
      weekendDays: p[9],
      timezone: p[10],
      createdAt: '',
      updatedAt: '',
    },
    courses: row(courses)
      .map(row)
      .map(([title, code, teacher, room, color, alarmEnabled], i) => ({
        id: `c${i}`,
        profileId: 'p',
        title,
        code,
        teacher,
        room,
        color,
        alarmEnabled,
      })),
    sessions: row(sessions)
      .map(row)
      .map(([course, weekday, start, end, room, weekType, kind], i) => ({
        id: `s${i}`,
        profileId: 'p',
        courseId: `c${String(course)}`,
        weekday,
        start,
        end,
        room,
        weekType,
        kind,
      })),
  });
}

/** FNV-1a. It catches links cut short or mangled by a chat app; it is not a security feature. */
function checksum(bytes: Bytes): string {
  let hash = 0x811c9dc5;
  for (const byte of bytes) hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  return hash.toString(36).padStart(7, '0');
}

function toBase64Url(bytes: Bytes): string {
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Bytes {
  const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function pipe(bytes: Bytes, stream: CompressionStream | DecompressionStream): Promise<Bytes> {
  const source = new Blob([bytes]).stream();
  return new Uint8Array(await new Response(source.pipeThrough(stream)).arrayBuffer());
}

// Old Android WebViews have no CompressionStream. pako is only downloaded when needed.
async function deflate(bytes: Bytes): Promise<Bytes> {
  if (typeof CompressionStream === 'function') {
    return pipe(bytes, new CompressionStream('deflate-raw'));
  }
  return new Uint8Array((await import('pako')).deflateRaw(bytes));
}

async function inflate(bytes: Bytes): Promise<Bytes> {
  if (typeof DecompressionStream === 'function') {
    return pipe(bytes, new DecompressionStream('deflate-raw'));
  }
  return new Uint8Array((await import('pako')).inflateRaw(bytes));
}

/** Payload format: codec version "1", 7 checksum characters, then base64url data. */
export async function encodeShare(routine: SharedRoutine): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(pack(parseRoutine(routine))));
  const packed = await deflate(json);
  return `1${checksum(packed)}${toBase64Url(packed)}`;
}

export async function decodeShare(payload: string): Promise<SharedRoutine> {
  if (payload.length > MAX_PAYLOAD) throw new DataError('too_large');
  if (!/^\d[\w-]{8,}$/.test(payload)) throw new DataError('invalid_data');
  if (!payload.startsWith('1')) throw new DataError('newer_version');
  let value: unknown;
  try {
    const packed = fromBase64Url(payload.slice(8));
    if (checksum(packed) !== payload.slice(1, 8)) throw new Error('checksum');
    value = JSON.parse(new TextDecoder().decode(await inflate(packed)));
  } catch {
    throw new DataError('bad_checksum');
  }
  return unpack(value);
}

/** The payload goes in the fragment, which browsers never send to the server. */
export function shareLink(origin: string, payload: string): string {
  return `${origin}/i#${payload}`;
}

/** Accepts a full share link or a bare payload. */
export function payloadFromLink(text: string): string {
  const link = text.trim();
  return link.slice(link.indexOf('#') + 1);
}
