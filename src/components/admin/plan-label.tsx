import { Clock, Crown } from "lucide-react";
import { planOf, type UserRow } from "@/components/admin/types";
import { Badge } from "@/components/ui/badge";

export function PlanLabel({ user }: { user: UserRow | undefined }) {
  const plan = planOf(user);
  if (plan === "pro")
    return (
      <Badge>
        <Crown className="mr-1 h-3 w-3" /> Pro
      </Badge>
    );
  if (plan === "trial")
    return (
      <Badge variant="secondary">
        <Clock className="mr-1 h-3 w-3" /> Trial
      </Badge>
    );
  return <Badge variant="outline">Free</Badge>;
}
