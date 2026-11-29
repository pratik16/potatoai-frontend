import type { AttachmentKind } from '../../types/chat.types';

/**
 * What chats and projects accept (contract phase4.md §3). Checked by extension: browsers
 * report an empty or odd MIME type for .md, .csv (often application/vnd.ms-excel on
 * Windows) and some Office files, so the type alone would refuse good files.
 */
export const ATTACHMENT_EXTENSIONS = ['pdf', 'docx', 'xlsx', 'csv', 'txt', 'md', 'jpg', 'jpeg', 'png', 'gif', 'webp'] as const;

const MIME_BY_EXT: Record<string, string> = {
  pdf:  'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv:  'text/csv',
  txt:  'text/plain',
  md:   'text/markdown',
};

/** For `<input type="file" accept>`: extensions and the matching MIME types. */
export const ATTACHMENT_ACCEPT = [
  ...ATTACHMENT_EXTENSIONS.map((e) => `.${e}`),
  ...Object.values(MIME_BY_EXT),
  'image/jpeg', 'image/png', 'image/gif', 'image/webp',
].join(',');

export const ATTACHMENT_TYPES_LABEL = 'PDF, Word (.docx), Excel (.xlsx), CSV, text, Markdown or an image';

export function fileExtension(name: string): string {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(i + 1).toLowerCase() : '';
}

export function isAcceptedFile(file: File): boolean {
  const ext = fileExtension(file.name);
  if ((ATTACHMENT_EXTENSIONS as readonly string[]).includes(ext)) return true;
  // A pasted screenshot can arrive as "image.png", or with no usable name at all.
  return ['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type);
}

/** The kind the cost estimate prices (phase4.md §3). */
export function attachmentKind(file: { name: string; type: string }): AttachmentKind {
  if (file.type.startsWith('image/')) return 'image';
  const ext = fileExtension(file.name);
  if (ext === 'docx' || ext === 'csv' || ext === 'xlsx' || ext === 'pdf' || ext === 'txt' || ext === 'md') return ext;
  return 'txt';
}

/** A short label for a file chip. */
export function attachmentLabel(file: { name: string; type: string }): string {
  const kind = attachmentKind(file);
  return kind === 'image' ? 'Image' : kind.toUpperCase();
}

/**
 * Copy for the upload error codes (phase4.md §3). Branch on code only; the API message
 * (which may name the file) is used when it has one.
 */
export const ATTACHMENT_ERROR_COPY: Record<string, string> = {
  ATTACHMENT_UNSUPPORTED: `That file type isn't supported. Attach ${ATTACHMENT_TYPES_LABEL}.`,
  ATTACHMENT_UNREADABLE:  "We couldn't read that file. It may be damaged or password-protected.",
  ATTACHMENT_TOO_LARGE:   'That file is too large. Files can be up to 10 MB.',
  ATTACHMENT_TOO_MANY:    'Too many files. Attach up to 5 per message.',
};
