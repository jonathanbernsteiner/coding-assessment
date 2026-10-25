/** The limits of an uploaded challenge zip. Pure, so the upload form and its texts import them without the zip reader (node:zlib, node:crypto). */
export const MAX_STARTER_ZIP_BYTES = 50 * 1024 * 1024;
export const README_NAME = "README.md";

/** The rules a starter zip can break, as sentences for the upload form and the route. Pure: the form imports this file. */
export const STARTER_ZIP_MESSAGES = {
  notZip: "Upload a .zip file.",
  tooBig: "The zip is over 50 MB. Zip a smaller folder.",
  empty: "The zip holds no files.",
  noReadme: `The zip needs a ${README_NAME} at its root or one folder deep.`,
  symlink: (name: string) => `${name} is a symbolic link. Zip the real files.`,
  absolute: (name: string) => `${name} is an absolute path. Zip a folder, not the whole disk.`,
  outside: (name: string) => `${name} points outside the folder.`,
} as const;
