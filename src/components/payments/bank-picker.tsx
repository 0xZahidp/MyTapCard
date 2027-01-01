import { useState } from "react";
import { Check, ChevronsUpDown, Landmark } from "lucide-react";
import { BankLogo } from "@/components/payments/payment-icon";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { BD_BANKS, findBdBank } from "@/lib/payment-methods";
import { useTr } from "@/hooks/use-tr";

/** Choose a Bangladeshi bank from the list, or type one that isn't in it. */
export function BankPicker({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (name: string) => void;
}) {
  const { tr } = useTr();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const chosen = findBdBank(value);
  const typed = query.trim();
  const words = typed.toLowerCase();
  const banks = BD_BANKS.filter(
    (bank) =>
      bank.name.toLowerCase().includes(words) ||
      bank.short.toLowerCase().includes(words) ||
      bank === findBdBank(typed),
  );

  function pick(name: string) {
    onChange(name);
    setOpen(false);
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setQuery("");
      }}
    >
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          className="flex h-12 w-full items-center gap-3 rounded-md border border-input bg-transparent px-2 text-left text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          {chosen ? (
            <BankLogo bank={chosen} />
          ) : (
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-secondary text-primary">
              <Landmark className="h-4 w-4" />
            </span>
          )}
          <span className={`min-w-0 flex-1 truncate ${value ? "" : "text-muted-foreground"}`}>
            {chosen?.name || value || tr("Choose your bank")}
          </span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-0">
        <Command shouldFilter={false}>
          <CommandInput value={query} onValueChange={setQuery} placeholder={tr("Search banks")} />
          <CommandList>
            {!typed && <CommandEmpty>{tr("No banks found.")}</CommandEmpty>}
            <CommandGroup>
              {banks.map((bank) => (
                <CommandItem key={bank.name} value={bank.name} onSelect={() => pick(bank.name)}>
                  <BankLogo bank={bank} />
                  <span className="min-w-0 flex-1">{bank.name}</span>
                  {bank === chosen && <Check className="text-primary" />}
                </CommandItem>
              ))}
              {typed && !findBdBank(typed) && (
                <CommandItem value={`use ${typed}`} onSelect={() => pick(typed)}>
                  <Landmark /> {tr("Use “{name}”", { name: typed })}
                </CommandItem>
              )}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
