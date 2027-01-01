const USERNAME_RE = /^[a-zA-Z0-9_]+$/;

/** Pages of the site itself. A card with one of these names could never be opened. */
const PAGES = new Set(
  "admin api animations auth assets dashboard design financial links preview profile settings share signature subscription".split(
    " ",
  ),
);

/** English texts, to be shown through tr() */
export function getUsernameError(username: string, isPro: boolean) {
  if (!username) return "Username is required";
  if (!USERNAME_RE.test(username)) return "Use only letters, numbers, and underscores";
  if (username.length > 30) return "Username must be 30 characters or fewer";
  const minLength = isPro ? 3 : 5;
  if (username.length < minLength) {
    return isPro
      ? "Username must be at least 3 characters"
      : "Free usernames need 5 characters; Pro supports 3";
  }
  if (PAGES.has(username.toLowerCase())) return "That username is already taken. Try another one.";
  return null;
}

export const isUsernameTaken = (error: { code?: string; message: string }) =>
  error.code === "23505" || /duplicate|unique|reserved/i.test(error.message);

export function getProfileSaveError(error: { code?: string; message: string }) {
  return isUsernameTaken(error)
    ? "That username is already taken. Try another one."
    : error.message;
}

/** A username made from someone's name, or "" when the name has too few Latin letters. */
export function suggestUsername(name: string) {
  const plain = name
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase()
    .slice(0, 24);
  if (plain.length < 3) return "";
  // Five characters, so it stays the same when a Pro trial ends
  return plain.length < 5 || PAGES.has(plain) ? `${plain}card` : plain;
}

/** Two other names to offer when the first one is taken. */
export function similarUsernames(username: string) {
  const base = username.slice(0, 24);
  return [`${base}${10 + Math.floor(Math.random() * 90)}`, `${base}_bd`];
}
