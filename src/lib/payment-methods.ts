import type { Text } from "@/lib/text";

/** Payment types someone can add, in the order they are offered. */
export const PAYMENT_GROUPS = [
  {
    title: "Bank account",
    types: [
      { value: "bank_bd", label: "Bangladesh bank" },
      { value: "iban", label: "International bank" },
    ],
  },
  {
    title: "Mobile banking",
    types: [
      { value: "bkash", label: "bKash" },
      { value: "nagad", label: "Nagad" },
      { value: "rocket", label: "Rocket" },
      { value: "upay", label: "Upay" },
    ],
  },
  {
    title: "Online",
    types: [
      { value: "wise", label: "Wise" },
      { value: "paypal", label: "PayPal" },
      { value: "revolut", label: "Revolut" },
      { value: "stripe", label: "Stripe link" },
    ],
  },
  {
    title: "Crypto and other",
    types: [
      { value: "binance", label: "Binance" },
      { value: "usdt", label: "USDT" },
      { value: "btc", label: "Bitcoin" },
      { value: "eth", label: "Ethereum" },
      { value: "custom", label: "Custom" },
    ],
  },
] as const;

/** Includes types that can no longer be added but may still be on a card */
export const PAYMENT_LABELS: Record<string, string> = {
  bank_bd: "Bank account",
  iban: "Bank account",
  bkash: "bKash",
  nagad: "Nagad",
  rocket: "Rocket",
  upay: "Upay",
  wise: "Wise",
  paypal: "PayPal",
  revolut: "Revolut",
  stripe: "Stripe Payment Link",
  venmo: "Venmo",
  cashapp: "Cash App",
  zelle: "Zelle",
  binance: "Binance",
  usdt: "USDT",
  btc: "Bitcoin",
  eth: "Ethereum",
  custom: "Custom",
  other: "Other",
};

export const PAYMENT_ICON_FILES: Record<string, string> = {
  bkash: "bkash.svg",
  nagad: "nagad.svg",
  rocket: "rocket.svg",
  upay: "upay.svg",
  binance: "binance.svg",
  paypal: "paypal.svg",
  venmo: "venmo.svg",
  cashapp: "cashapp.svg",
  zelle: "zelle.svg",
  revolut: "revolut.svg",
  wise: "wise.svg",
  btc: "btc.svg",
  eth: "eth.svg",
  usdt: "usdt.svg",
  stripe: "stripe.svg",
};

export const isBankType = (type: string) => type === "bank_bd" || type === "iban";

export interface Bank {
  name: string;
  /** Shown in place of a logo, and searchable */
  short: string;
  /** File in public/bank-logos. To add one, save the file there and put its name here. */
  logo?: string;
}

export const BD_BANKS: Bank[] = [
  { name: "AB Bank", short: "AB", logo: "ab.svg" },
  { name: "Agrani Bank", short: "ABL", logo: "agrani.png" },
  { name: "Al-Arafah Islami Bank", short: "AIB", logo: "al-arafah.png" },
  { name: "Bangladesh Krishi Bank", short: "BKB" },
  { name: "Bank Asia", short: "BA", logo: "bank-asia.svg" },
  { name: "BASIC Bank", short: "BASIC" },
  { name: "BRAC Bank", short: "BRAC", logo: "brac.svg" },
  { name: "City Bank", short: "CITY", logo: "city.png" },
  { name: "Dhaka Bank", short: "DBL", logo: "dhaka.png" },
  { name: "Dutch-Bangla Bank", short: "DBBL", logo: "dutch-bangla.svg" },
  { name: "Eastern Bank", short: "EBL", logo: "eastern.svg" },
  { name: "HSBC Bangladesh", short: "HSBC", logo: "hsbc.svg" },
  { name: "IFIC Bank", short: "IFIC" },
  { name: "Islami Bank Bangladesh", short: "IBBL", logo: "islami.png" },
  { name: "Jamuna Bank", short: "JBL", logo: "jamuna.svg" },
  { name: "Janata Bank", short: "JB", logo: "janata.png" },
  { name: "Mercantile Bank", short: "MBL" },
  { name: "Midland Bank", short: "MDB", logo: "midland.png" },
  { name: "Mutual Trust Bank", short: "MTB", logo: "mutual-trust.png" },
  { name: "National Bank", short: "NBL" },
  { name: "NCC Bank", short: "NCC", logo: "ncc.png" },
  { name: "NRBC Bank", short: "NRBC" },
  { name: "ONE Bank", short: "ONE", logo: "one.png" },
  { name: "Premier Bank", short: "PBL", logo: "premier.png" },
  { name: "Prime Bank", short: "PRIME", logo: "prime.png" },
  { name: "Pubali Bank", short: "PUBALI" },
  { name: "Rupali Bank", short: "RBL" },
  { name: "Sammilito Islami Bank", short: "SIB" },
  { name: "Shahjalal Islami Bank", short: "SJIBL" },
  { name: "Sonali Bank", short: "SBL", logo: "sonali.svg" },
  { name: "Southeast Bank", short: "SEBL", logo: "southeast.png" },
  { name: "Standard Bank", short: "STBL", logo: "standard.svg" },
  { name: "Standard Chartered Bangladesh", short: "SCB", logo: "sc.png" },
  { name: "Trust Bank", short: "TBL", logo: "trust.svg" },
  { name: "United Commercial Bank", short: "UCB", logo: "ucb.png" },
  { name: "Uttara Bank", short: "UBL" },
];

const simplify = (name: string) =>
  name
    .toLowerCase()
    .replace(/\b(plc|ltd|limited)\b/g, "")
    .replace(/[^a-z0-9]/g, "");

/** Also matches names typed by hand, like "Dutch Bangla Bank Ltd." or "DBBL" */
export function findBdBank(name: string | null | undefined): Bank | undefined {
  const wanted = simplify(name ?? "");
  if (!wanted) return undefined;
  return BD_BANKS.find((bank) => simplify(bank.name) === wanted || simplify(bank.short) === wanted);
}

export interface PaymentDetails {
  type: string;
  value: string;
  bank_name?: string | null;
  account_holder?: string | null;
  branch_name?: string | null;
  routing_number?: string | null;
  swift_code?: string | null;
}

const filled = (value: string | null | undefined) => !!value?.trim();

/** What is still needed before someone could pay with this. */
export function missingDetails(method: PaymentDetails): string[] {
  if (isBankType(method.type)) {
    return [
      !filled(method.bank_name) && "bank name",
      !filled(method.account_holder) && "account holder name",
      !filled(method.value) &&
        (method.type === "iban" ? "IBAN or account number" : "account number"),
      method.type === "iban" && !filled(method.swift_code) && "SWIFT / BIC code",
    ].filter((item): item is string => !!item);
  }
  return filled(method.value) ? [] : ["payment details"];
}

export function routingProblem(value: string | null | undefined): string | null {
  const digits = (value ?? "").replace(/[\s-]/g, "");
  if (!digits || /^\d{9}$/.test(digits)) return null;
  return "A Bangladesh routing number has exactly 9 digits.";
}

export function swiftProblem(value: string | null | undefined, country?: "BD"): string | null {
  const code = (value ?? "").replace(/\s/g, "").toUpperCase();
  if (!code) return null;
  if (!/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(code))
    return "A SWIFT code has 8 or 11 letters and numbers.";
  if (country && code.slice(4, 6) !== country)
    return "SWIFT codes of banks in Bangladesh have BD as the 5th and 6th letters.";
  return null;
}

/** Checks the built-in check digits, so a mistyped IBAN is noticed. Other numbers pass. */
export function ibanProblem(value: string): string | null {
  const iban = value.replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}/.test(iban)) return null;
  const problem = "This IBAN doesn't look right. Check it against your bank statement.";
  if (!/^[A-Z0-9]{15,34}$/.test(iban)) return problem;
  let rest = 0;
  for (const char of iban.slice(4) + iban.slice(0, 4)) {
    const part = parseInt(char, 36);
    rest = (rest * (part > 9 ? 100 : 10) + part) % 97;
  }
  return rest === 1 ? null : problem;
}

/** Only a real Wise link opens; a Wisetag or email is shown for copying. */
export function wiseLink(value: string): string | null {
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    const isWise = url.hostname === "wise.com" || url.hostname.endsWith(".wise.com");
    return isWise && url.pathname.length > 1 && !url.username
      ? `https://${url.host}${url.pathname}${url.search}`
      : null;
  } catch {
    return null;
  }
}

/** The filled-in rows of a bank account, for the card and for "Copy all". */
export function bankRows(method: PaymentDetails, t: Text) {
  const bangladesh = method.type === "bank_bd";
  return [
    { label: t.bank, value: method.bank_name },
    { label: t.accountHolder, value: method.account_holder },
    { label: bangladesh ? t.accountNumber : t.ibanNumber, value: method.value },
    { label: t.branch, value: method.branch_name },
    { label: t.routingNumber, value: method.routing_number },
    { label: t.swift, value: method.swift_code },
  ]
    .map((row) => ({ label: row.label, value: (row.value ?? "").trim() }))
    .filter((row) => row.value);
}
