import { useEffect, useState } from "react";
import { Smartphone, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTr } from "@/hooks/use-tr";
import { getDevice, INSTALL_EVENT, isInstalledApp, type Device } from "@/lib/install";

const DISMISSED_KEY = "mytapcard_install_dismissed";

const STEPS: Record<Device, string[]> = {
  ios: [
    "Tap the Share button of your browser (a square with an arrow).",
    "Scroll down and tap Add to Home Screen.",
    "Tap Add, open MyTapCard from your home screen and sign in once.",
  ],
  android: [
    "Open this page in Chrome.",
    "Tap the three dots at the top right.",
    "Tap Add to Home screen, then Install.",
  ],
  computer: [
    "Open this page in Chrome or Edge.",
    "Click the install icon at the right end of the address bar.",
  ],
};

/** Offers to put MyTapCard on the home screen: a small banner on phones, or a part of Settings. */
export function InstallApp({ banner = false }: { banner?: boolean }) {
  const { tr, num } = useTr();
  const [device, setDevice] = useState<Device | null>(null);
  const [canPrompt, setCanPrompt] = useState(false);
  const [hidden, setHidden] = useState(true);
  const [stepsOpen, setStepsOpen] = useState(false);

  useEffect(() => {
    setDevice(getDevice());
    setHidden(isInstalledApp() || (banner && localStorage.getItem(DISMISSED_KEY) === "1"));
    const update = () => setCanPrompt(!!window.__installPrompt);
    const installed = () => setHidden(true);
    update();
    window.addEventListener(INSTALL_EVENT, update);
    window.addEventListener("appinstalled", installed);
    return () => {
      window.removeEventListener(INSTALL_EVENT, update);
      window.removeEventListener("appinstalled", installed);
    };
  }, [banner]);

  if (!device || hidden) return null;
  // The banner only shows where installing is sure to work
  if (banner && (device === "computer" || (device === "android" && !canPrompt))) return null;

  async function install() {
    const prompt = window.__installPrompt;
    if (!prompt) {
      setStepsOpen(true);
      return;
    }
    // The browser lets us use it only once
    window.__installPrompt = undefined;
    setCanPrompt(false);
    try {
      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      if (outcome === "accepted") {
        setHidden(true);
        toast.success(tr("MyTapCard is being added to your device"));
      }
    } catch {
      setStepsOpen(true);
    }
  }

  const steps = (
    <Dialog open={stepsOpen} onOpenChange={setStepsOpen}>
      <DialogContent className="max-w-[92vw] grid-cols-[minmax(0,1fr)] rounded-3xl sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-left">{tr("Add MyTapCard to your device")}</DialogTitle>
          <DialogDescription className="text-left">
            {tr("It opens like an app and takes almost no space.")}
          </DialogDescription>
        </DialogHeader>
        <ol className="space-y-3">
          {STEPS[device].map((step, index) => (
            <li key={step} className="flex gap-3 text-sm">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-secondary text-xs font-bold">
                {num(index + 1)}
              </span>
              <span className="pt-1">{tr(step)}</span>
            </li>
          ))}
        </ol>
        <Button variant="outline" onClick={() => setStepsOpen(false)}>
          {tr("Done")}
        </Button>
      </DialogContent>
    </Dialog>
  );

  if (banner) {
    return (
      <section
        aria-label={tr("Install the app")}
        className="flex items-center gap-2 rounded-2xl border border-border bg-card py-2 pl-4 pr-1 shadow-soft md:hidden"
      >
        <Smartphone className="h-5 w-5 shrink-0 text-primary" />
        <p className="min-w-0 flex-1 text-sm font-medium">{tr("Keep your card one tap away")}</p>
        <Button variant="hero" size="sm" className="shrink-0" onClick={install}>
          {tr("Install")}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-10 w-10 shrink-0"
          aria-label={tr("Don't show this again")}
          onClick={() => {
            localStorage.setItem(DISMISSED_KEY, "1");
            setHidden(true);
          }}
        >
          <X className="h-4 w-4" />
        </Button>
        {steps}
      </section>
    );
  }

  return (
    <section className="rounded-3xl border border-border bg-card p-6 shadow-soft">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <Smartphone className="h-4 w-4" /> {tr("Install the app")}
      </h2>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 flex-1 basis-48 text-sm text-muted-foreground">
          {tr("Put MyTapCard on your home screen. On Android, hold the icon to show your QR code.")}
        </p>
        <Button variant="hero" onClick={install}>
          {canPrompt ? tr("Install") : tr("Show me how")}
        </Button>
      </div>
      {steps}
    </section>
  );
}
