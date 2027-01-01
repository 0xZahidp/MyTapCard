import { useEffect, useRef, useState } from "react";
import { CheckCircle2, CircleAlert, Nfc } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTr } from "@/hooks/use-tr";

// Only Chrome on Android has this, so TypeScript doesn't know it
interface NdefReader {
  write(
    message: { records: { recordType: "url"; data: string }[] },
    options: { signal: AbortSignal },
  ): Promise<void>;
  scan(options: { signal: AbortSignal }): Promise<void>;
}
type NdefWindow = Window & { NDEFReader?: new () => NdefReader };

export const canWriteNfc = () =>
  typeof window !== "undefined" && !!(window as NdefWindow).NDEFReader;

const ERRORS: Record<string, string> = {
  NotAllowedError:
    "Chrome isn't allowed to use NFC. Tap the icon next to the web address, allow NFC and try again.",
  NotReadableError: "NFC is turned off. Turn it on in your phone's settings and try again.",
  NotSupportedError: "This phone or this tag can't be used. Try another tag.",
  NetworkError: "The tag moved too early, or it is locked. Hold it still and try again.",
};

type State = { step: "idle" | "waiting" | "done" } | { step: "error"; message: string };

/** Writes the link of the card to a tag that is held against the phone. */
export function NfcWriter({ url }: { url: string }) {
  const { tr } = useTr();
  const [state, setState] = useState<State>({ step: "idle" });
  const running = useRef<AbortController | null>(null);

  useEffect(() => () => running.current?.abort(), []);

  function close() {
    running.current?.abort();
    setState({ step: "idle" });
  }

  async function write() {
    const Reader = (window as NdefWindow).NDEFReader;
    if (!Reader) return;
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    const { signal } = controller;
    setState({ step: "waiting" });
    try {
      const reader = new Reader();
      await reader.write({ records: [{ recordType: "url", data: url }] }, { signal });
      if (signal.aborted) return;
      navigator.vibrate?.(150);
      setState({ step: "done" });
      // The tag is still against the phone. While this page reads tags, Android doesn't open it.
      reader.scan({ signal }).catch(() => {});
    } catch (error) {
      if (signal.aborted) return;
      const name = error instanceof Error ? error.name : "";
      setState({
        step: "error",
        message: ERRORS[name] ?? "The tag couldn't be written. Please try again.",
      });
    }
  }

  return (
    <div className="rounded-2xl bg-secondary/60 p-4">
      <p className="text-sm">
        {tr("This phone can write the tag for you. You don't need another app.")}
      </p>
      <Button variant="hero" className="mt-3 w-full sm:w-auto" onClick={write}>
        <Nfc className="h-4 w-4" /> {tr("Write to a tag")}
      </Button>
      <p className="mt-3 text-xs text-muted-foreground">
        {tr("Anything that is already on the tag will be replaced.")}
      </p>

      <Dialog open={state.step !== "idle"} onOpenChange={(open) => !open && close()}>
        <DialogContent className="max-w-[92vw] grid-cols-[minmax(0,1fr)] rounded-3xl text-center sm:max-w-sm">
          <div className="mx-auto mt-4 grid h-20 w-20 place-items-center rounded-full bg-secondary">
            {state.step === "done" ? (
              <CheckCircle2 className="h-10 w-10 text-green-600 dark:text-green-400" />
            ) : state.step === "error" ? (
              <CircleAlert className="h-10 w-10 text-destructive" />
            ) : (
              <Nfc className="h-10 w-10 text-primary motion-safe:animate-pulse" />
            )}
          </div>
          <DialogHeader className="sm:text-center">
            <DialogTitle className="text-center" aria-live="polite">
              {state.step === "done"
                ? tr("Your tag is ready")
                : state.step === "error"
                  ? tr("That didn't work")
                  : tr("Hold the tag against your phone")}
            </DialogTitle>
            <DialogDescription className="text-center">
              {state.step === "done"
                ? tr("Take the tag away, close this window and tap it once to try it.")
                : state.step === "error"
                  ? tr(state.message)
                  : tr("Most phones read tags at the back, near the camera. Keep it still.")}
            </DialogDescription>
          </DialogHeader>
          <p className="break-all rounded-xl bg-secondary/60 p-3 text-xs">{url}</p>
          <div className="grid gap-2">
            {state.step === "done" && (
              <>
                <Button variant="hero" onClick={close}>
                  {tr("Done")}
                </Button>
                <Button variant="ghost" onClick={write}>
                  {tr("Write another tag")}
                </Button>
              </>
            )}
            {state.step === "error" && (
              <Button variant="hero" onClick={write}>
                {tr("Try again")}
              </Button>
            )}
            {(state.step === "waiting" || state.step === "error") && (
              <Button variant="ghost" onClick={close}>
                {tr("Cancel")}
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
