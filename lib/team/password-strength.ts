/**
 * Beyond the 12 character minimum: passwords that sit at the top of every breach list, or are built
 * from a word everyone tries plus digits, or from the person's own name or email, are refused. All
 * local, no outside call (item 37). Pure, so the rules are easy to test.
 */

/** Long passwords that lead the public breach lists (lower case). */
const COMMON_PASSWORDS: ReadonlySet<string> = new Set([
  "123456789012", "1234567890123", "12345678901234", "1234567891011", "123123123123", "111111111111", "000000000000",
  "987654321098", "0987654321ab", "abc123456789", "abcdefghijkl", "abcd1234efgh", "1234qwerasdf", "qwer1234asdf",
  "asdf1234qwer", "qwertyuiopas", "qwertyuiop12", "qwertyuiop123", "qwertzuiop12", "qwertzuiop123", "qwerty123456",
  "1q2w3e4r5t6y", "1q2w3e4r5t6y7u", "q1w2e3r4t5y6", "1qaz2wsx3edc", "1qaz2wsx3edc4rfv", "zaq12wsxcde3", "!qaz2wsx#edc",
  "qazwsxedcrfv", "asdfghjkl123", "zxcvbnm12345", "123qweasdzxc", "iloveyou1234", "iloveyouiloveyou", "trustno1trustno1",
  "football1234", "baseball1234", "superman1234", "starwars1234", "sunshine1234", "princess1234", "computer1234",
  "internet1234", "whatever1234", "babygirl1234", "michael12345", "jennifer1234", "monkey123456", "dragon123456",
  "letmein12345", "welcome12345", "changeme1234", "administrator", "adminadmin123", "passwordpassword", "password1234",
  "password12345", "password123456", "passw0rd1234", "p@ssw0rd1234", "p@ssword1234", "passwort1234", "passwort12345",
  "ichliebedich1", "ichliebedich123", "hallo1234567", "geheim123456", "fussball1234", "schalke04schalke", "bayernmuenchen",
  "borussia1909", "deutschland1", "deutschland123", "qwertzuiopue",
]);

/** Words every guesser tries first; what is left once they and the digits are gone must still be a password. */
const GUESSED_WORDS = [
  "password", "passwort", "passw0rd", "welcome", "willkommen", "letmein", "iloveyou", "admin", "secret", "geheim",
  "changeme", "qwertz", "qwerty", "asdf", "hello", "hallo", "assess", "assessment", "summer", "sommer", "winter", "herbst",
  "spring", "autumn", "fruehling", "january", "october", "oktober", "december", "dezember", "login", "test",
];
const LEET: Readonly<Record<string, string>> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s", "!": "i" };
const KEYBOARD_ROWS = ["1234567890", "qwertyuiop", "qwertzuiop", "asdfghjkl", "yxcvbnm", "zxcvbnm", "abcdefghijklmnopqrstuvwxyz"];
/** At least this many letters must be left once the guessed words, the person's name and email and the digits are gone. */
const MIN_OWN_LETTERS = 4;
const MAX_REPEATED_UNIT = 4;
const MIN_PERSONAL_WORD = 3;

export const WEAK_PASSWORD_MESSAGE = "This password is too easy to guess: it is a common one, or built from a common word, your name or your email. A few unrelated words work well.";

export interface PasswordOwner {
  readonly email: string;
  readonly name: string;
}

const deLeet = (text: string) => [...text].map((char) => LEET[char] ?? char).join("");

/** "abcabcabcabc", "aaaaaaaaaaaa": a short unit over and over. */
function isRepeatedUnit(text: string): boolean {
  for (let size = 1; size <= MAX_REPEATED_UNIT; size += 1) {
    if (text.length % size === 0 && text.slice(0, size).repeat(text.length / size) === text) return true;
  }
  return false;
}

/** The whole password runs along a keyboard row or the alphabet, forwards or backwards. */
function isKeyboardRun(text: string): boolean {
  return KEYBOARD_ROWS.some((row) => {
    const both = [row.repeat(3), [...row].reverse().join("").repeat(3)];
    return both.some((line) => line.includes(text));
  });
}

/** The person's own words: the email's local part and domain name, and each part of the name. */
function personalWords(owner: PasswordOwner): readonly string[] {
  const [local = "", domain = ""] = owner.email.toLowerCase().split("@");
  const words = [local, domain.split(".")[0] ?? "", ...local.split(/[^a-z0-9]+/), ...owner.name.toLowerCase().split(/\s+/)];
  return words.filter((word) => word.length >= MIN_PERSONAL_WORD);
}

/**
 * How many letters are left once guessed words, the person's own words, digits and symbols are taken
 * out; read once as typed ("Password1234!") and once with look-alike digits as letters ("P@ssw0rd"),
 * the smaller count counts.
 */
function ownLetterCount(password: string, owner: PasswordOwner): number {
  const removed = [...GUESSED_WORDS, ...personalWords(owner)].toSorted((a, b) => b.length - a.length);
  const left = (text: string) => removed.reduce((rest, word) => rest.replaceAll(word, " "), text).replace(/[^a-z]/g, "").length;
  return Math.min(left(password.replace(/[^a-z]/g, "")), left(deLeet(password)));
}

/** Null when the password is fine; otherwise the sentence the form shows. */
export function weakPasswordProblem(password: string, owner: PasswordOwner): string | null {
  const lower = password.normalize("NFKC").toLowerCase();
  const compact = lower.replace(/\s+/g, "");
  if (COMMON_PASSWORDS.has(compact) || isRepeatedUnit(compact) || isKeyboardRun(compact)) return WEAK_PASSWORD_MESSAGE;
  return ownLetterCount(compact, owner) < MIN_OWN_LETTERS ? WEAK_PASSWORD_MESSAGE : null;
}
