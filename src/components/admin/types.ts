export interface UserRow {
  id: string;
  display_name: string | null;
  username: string | null;
  is_pro: boolean;
  pro_until: string | null;
  created_at: string;
  referral_code: string | null;
  referred_by: string | null;
}

export interface ReqRow {
  id: string;
  user_id: string;
  status: string;
  message: string | null;
  kind: string;
  amount: number | null;
  currency: string | null;
  payment_ref: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export interface ProPaymentMethod {
  id: string;
  method: string;
  label: string;
  account: string;
  instructions: string | null;
  enabled: boolean;
  position: number;
}

export interface IntlPaymentRow {
  id: string;
  order_id: string;
  user_id: string;
  method: "binance_pay" | "wise";
  currency: string;
  expected_amount: number;
  submitted_tx_id: string | null;
  proof_url: string | null;
  status: string;
  rejection_reason: string | null;
  verified_at: string | null;
  created_at: string;
}

export type Plan = "pro" | "trial" | "free";

export function planOf(user: UserRow | undefined): Plan {
  if (user?.is_pro) return "pro";
  return user?.pro_until && new Date(user.pro_until).getTime() > Date.now() ? "trial" : "free";
}

export function userName(user: UserRow | undefined, id: string) {
  return user?.display_name || user?.username || `User ${id.slice(0, 8)}`;
}

export function shortDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
