/** The record page's words that no single component owns. */
export const RECORD_TEXT = {
  /** Shown only while the microphone is silent, beside the picker in the top bar. */
  noSound: "No sound? Pick another microphone and check it isn't muted.",
  micLevel: "Microphone level",
  /** The divider between the IDE and the questions column. */
  divider: "Resize the questions panel",
  dividerHint: "Drag to resize the questions panel, or use the arrow keys. Double-click to put it back.",
  /** The camera thumbnail: only a preview, the recording goes on whatever its size or place. */
  camera: "Your camera preview",
  cameraHint: "Drag to move. Drag the top left corner to resize. Double-click to put it back.",
} as const;
