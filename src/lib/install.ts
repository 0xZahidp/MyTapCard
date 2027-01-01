/** What Chrome and Edge hand over when the site can be installed. */
interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
declare global {
  interface Window {
    __installPrompt?: InstallPrompt;
  }
}

export const INSTALL_EVENT = "mytapcard:install";

/**
 * Runs in the page head, because the browser can send this before the app has loaded. It also stops
 * the browser from offering MyTapCard by itself to people who only open someone's card.
 */
export const INSTALL_SCRIPT = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__installPrompt=e;dispatchEvent(new Event("${INSTALL_EVENT}"))});addEventListener("appinstalled",function(){window.__installPrompt=undefined;dispatchEvent(new Event("${INSTALL_EVENT}"))})`;

export type Device = "ios" | "android" | "computer";

export function getDevice(): Device {
  const { userAgent, maxTouchPoints } = navigator;
  // An iPad says it is a Mac
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) {
    return "ios";
  }
  return /Android/.test(userAgent) ? "android" : "computer";
}

export const isInstalledApp = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;
