import { APP_TIMEZONE } from '@polito/lib/core';

import { TFunction } from 'i18next';
import { DateTime } from 'luxon';

const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'application/pdf': 'pdf',
};

/**
 * The photo picker on Android names its copy after the time in milliseconds
 * ("1794400264258.jpg"): a name that is only a number counts as none
 */
const GENERATED_NAME = /^\d{9,}(\.[a-z0-9]+)?$/i;

/** A picker's time: seconds on iOS, milliseconds on Android, as a string */
const toMillis = (time?: string | number | null) => {
  const value = Number(time);
  if (!time || !Number.isFinite(value) || value <= 0) return undefined;
  return value < 1e11 ? value * 1000 : value;
};

interface PickedFile {
  /** The name the picker gave, if any */
  name?: string | null;
  /** Where the picked copy is: its extension is the real one */
  path?: string | null;
  mime?: string | null;
  /** When the photo was taken or the file last changed, as the picker says */
  takenAt?: string | number | null;
}

/**
 * The name of a file from a picker. A name the picker gives stays as it is.
 * The photo library and the camera on Android give none of their own, so
 * the name says what the file is and when it was taken, with its real
 * extension:
 * "Photo_2026-11-19_14.32.jpg", "Foto_2026-11-19_14.32.jpg" in Italian.
 */
export const pickedFileName = (
  t: TFunction,
  { name, path, mime, takenAt }: PickedFile,
  now = Date.now(),
) => {
  if (name?.trim() && !GENERATED_NAME.test(name.trim())) return name;
  const fromPath = path?.match(/\.([a-z0-9]{1,5})$/i)?.[1]?.toLowerCase();
  const type = mime?.toLowerCase() ?? '';
  const ext = fromPath ?? MIME_EXTENSIONS[type];
  // Underscores, not spaces: React Native's FormData percent-encodes the
  // file name, so a space would reach the server as "%20"
  const when = DateTime.fromMillis(toMillis(takenAt) ?? now, {
    zone: APP_TIMEZONE,
  }).toFormat('yyyy-MM-dd_HH.mm');
  const label = t(
    type.startsWith('image/') ? 'pickedFile.photo' : 'pickedFile.file',
    { date: when },
  );
  return ext ? `${label}.${ext}` : label;
};
