import { useState, type ComponentProps } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTr } from "@/hooks/use-tr";

interface Step {
  id: string;
  title: string;
  hint: string;
  button: string;
  done: boolean;
  /** A page, or the step of the guide that does it */
  to: "/links" | "/share" | 0 | 1;
}

/** The steps from an empty card to the first visitor. Gone once they are all done or hidden. */
export function SetupChecklist({
  cardId,
  profile,
  linkCount,
  views,
  onGuide,
}: {
  cardId: string;
  profile: {
    username: string | null;
    avatar_url: string | null;
    job_title?: string | null;
    bio: string | null;
  };
  linkCount: number;
  views: number;
  onGuide: (step: 0 | 1) => void;
}) {
  const { tr } = useTr();
  const storageKey = `mytapcard_setup_hidden:${cardId}`;
  const [hidden, setHidden] = useState(() => localStorage.getItem(storageKey) === "1");

  const steps: Step[] = [
    {
      id: "username",
      title: tr("Pick your username"),
      hint: tr("It becomes the link to your card."),
      button: tr("Set username"),
      done: !!profile.username,
      to: 0,
    },
    {
      id: "photo",
      title: tr("Add your photo"),
      hint: tr("People trust a card with a face more."),
      button: tr("Add photo"),
      done: !!profile.avatar_url,
      to: 1,
    },
    {
      id: "about",
      title: tr("Say what you do"),
      hint: tr("A job title or one short sentence is enough."),
      button: tr("Write it"),
      done: !!(profile.job_title?.trim() || profile.bio?.trim()),
      to: 1,
    },
    {
      id: "link",
      title: tr("Add your first link"),
      hint: tr("Your WhatsApp, phone number, Facebook or website."),
      button: tr("Add a link"),
      done: linkCount > 0,
      to: "/links",
    },
    {
      id: "share",
      title: tr("Share your card"),
      hint: tr("Done as soon as your card is opened for the first time."),
      button: tr("Share it"),
      done: views > 0,
      to: "/share",
    },
  ];
  const done = steps.filter((step) => step.done).length;
  const next = steps.find((step) => !step.done);
  if (hidden || !next) return null;

  return (
    <section
      aria-labelledby="setup-title"
      className="rounded-3xl border border-border bg-card p-4 shadow-soft sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="setup-title" className="text-lg font-bold">
            {tr("Finish your card")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {tr("{done} of {total} steps done", { done, total: steps.length })}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label={tr("Hide these steps")}
          className="-mr-2 -mt-2 h-11 w-11 shrink-0 text-muted-foreground"
          onClick={() => {
            localStorage.setItem(storageKey, "1");
            setHidden(true);
          }}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div
        role="progressbar"
        aria-labelledby="setup-title"
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-valuenow={done}
        className="mt-3 h-2 overflow-hidden rounded-full bg-secondary"
      >
        <div
          className="h-full rounded-full bg-gradient-primary transition-[width] duration-500"
          style={{ width: `${(done / steps.length) * 100}%` }}
        />
      </div>

      <ol className="mt-4 space-y-1">
        {steps.map((step) =>
          step === next ? (
            <li
              key={step.id}
              aria-current="step"
              className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-secondary/60 p-4"
            >
              <div className="min-w-0 flex-1 basis-48">
                <div className="font-semibold">{step.title}</div>
                <div className="text-sm text-muted-foreground">{step.hint}</div>
              </div>
              <Button asChild variant="hero" className="w-full sm:w-auto">
                <StepAction to={step.to} onGuide={onGuide}>
                  {step.button} <ArrowRight className="h-4 w-4" />
                </StepAction>
              </Button>
            </li>
          ) : (
            <li key={step.id}>
              <StepAction
                to={step.to}
                onGuide={onGuide}
                className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 text-sm hover:bg-secondary/40"
              >
                <span
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border ${step.done ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
                >
                  {step.done && <Check className="h-3.5 w-3.5" />}
                </span>
                <span className={step.done ? "text-muted-foreground" : "font-medium"}>
                  {step.title}
                </span>
                {step.done && <span className="sr-only">{tr("Done")}</span>}
              </StepAction>
            </li>
          ),
        )}
      </ol>
    </section>
  );
}

function StepAction({
  to,
  onGuide,
  ...props
}: {
  to: Step["to"];
  onGuide: (step: 0 | 1) => void;
  className?: string;
  children: ComponentProps<"button">["children"];
}) {
  if (typeof to === "string") return <Link to={to} {...props} />;
  return <button type="button" onClick={() => onGuide(to)} {...props} />;
}
