/** A notice could not go out. The message is for the server log; the settings page shows its own text. */
export class NotificationSendError extends Error {
  name = "NotificationSendError";
}
