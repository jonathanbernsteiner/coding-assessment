/** What a server action hands back when it did not do the work: the line the page shows. */
export type Failure = { readonly ok: false; readonly message: string };

export const failure = (message: string): Failure => ({ ok: false, message });
