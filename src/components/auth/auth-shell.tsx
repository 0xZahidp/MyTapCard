import { Link } from "@tanstack/react-router";
import { Contact, Nfc, QrCode } from "lucide-react";
import type { ReactNode } from "react";
import { MyTapCardLogo, MyTapCardMark } from "@/components/brand/mytapcard-logo";
import { LanguageSwitch } from "@/components/language-switch";
import { useText } from "@/hooks/use-language";

const POINTS = [
  { icon: Nfc, text: "pointShare" },
  { icon: Contact, text: "pointSave" },
  { icon: QrCode, text: "pointNoApp" },
] as const;

/** Phones: brand header with the form in a sheet below. Desktop: two columns. */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const t = useText();
  return (
    <div className="flex min-h-dvh flex-col bg-night lg:grid lg:grid-cols-2 lg:bg-none lg:bg-card">
      <aside className="flex flex-col text-white lg:bg-night lg:p-12">
        <div className="pt-safe">
          <div className="flex items-center justify-between">
            <Link to="/" className="inline-flex p-5 lg:p-0" aria-label={t.home}>
              <MyTapCardLogo size="lg" />
            </Link>
            <LanguageSwitch className="mr-3 h-11 rounded-full px-3 text-sm text-white/90 hover:bg-white/10 lg:mr-0" />
          </div>
        </div>
        <div className="hidden flex-1 flex-col justify-center lg:flex">
          <CardArt />
          <p className="mt-10 max-w-md font-display text-4xl font-bold leading-tight tracking-tight">
            {t.slogan}
          </p>
          <ul className="mt-6 space-y-3 text-white/80">
            {POINTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <Icon className="h-5 w-5 text-[#c084fc]" /> {t[text]}
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <main className="flex flex-1 flex-col rounded-t-[2rem] bg-card px-5 pb-6 pt-8 sm:px-8 lg:justify-center lg:rounded-none">
        <div className="mx-auto w-full max-w-sm">
          <h1 className="text-[1.75rem] font-bold leading-tight">{title}</h1>
          {subtitle && <p className="mt-1.5 text-muted-foreground">{subtitle}</p>}
          <div className="mt-6">{children}</div>
          {footer && <div className="mt-6 text-center text-sm text-muted-foreground">{footer}</div>}
        </div>
        <div className="pb-safe" />
      </main>
    </div>
  );
}

/** A sentence with the email address in bold where it says {email} */
export function WithEmail({ text, email }: { text: string; email: string }) {
  const [before, after] = text.split("{email}");
  return (
    <>
      {before}
      <strong className="break-all">{email}</strong>
      {after}
    </>
  );
}

function CardArt() {
  return (
    <div
      aria-hidden="true"
      className="flex aspect-[1.586] w-80 -rotate-6 flex-col justify-between rounded-3xl border border-white/15 bg-white/10 p-6 shadow-glow backdrop-blur"
    >
      <div className="flex items-start justify-between">
        <MyTapCardMark className="h-10 w-10" />
        <Nfc className="h-7 w-7 text-[#c084fc]" />
      </div>
      <div className="space-y-2">
        <div className="h-3 w-36 rounded-full bg-white/70" />
        <div className="h-2.5 w-24 rounded-full bg-white/30" />
      </div>
    </div>
  );
}

export function AuthLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline"
    >
      {children}
    </Link>
  );
}
