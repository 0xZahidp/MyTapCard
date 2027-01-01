import { useState } from "react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTr } from "@/hooks/use-tr";

const PHONE_COUNTRIES = [
  { code: "+880", label: "BD +880" },
  { code: "+1", label: "US/CA +1" },
  { code: "+44", label: "UK +44" },
  { code: "+91", label: "IN +91" },
  { code: "+92", label: "PK +92" },
  { code: "+971", label: "UAE +971" },
  { code: "+966", label: "SA +966" },
  { code: "+60", label: "MY +60" },
  { code: "+65", label: "SG +65" },
  { code: "+61", label: "AU +61" },
  { code: "+49", label: "DE +49" },
];

export function PhoneNumberInput({
  id,
  value,
  onChange,
  placeholder,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  const { tr } = useTr();
  const [selectedCode, setSelectedCode] = useState(detectDialCode(value) ?? "+880");
  const selected = detectDialCode(value) ?? selectedCode;
  const localValue = getLocalPhoneValue(value, selected);

  return (
    <div className="space-y-1">
      <div className="grid gap-2 sm:grid-cols-[140px_1fr]">
        <Select
          value={selected}
          onValueChange={(code) => {
            setSelectedCode(code);
            onChange(formatInternationalPhone(localValue, code));
          }}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PHONE_COUNTRIES.map((country) => (
              <SelectItem key={country.code} value={country.code}>
                {country.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          id={id}
          type="tel"
          inputMode="tel"
          placeholder={placeholder}
          value={localValue}
          onChange={(e) => onChange(formatInternationalPhone(e.target.value, selected))}
          onBlur={(e) => onChange(formatInternationalPhone(e.target.value, selected))}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        {tr("Saved as {number}.", {
          number: formatInternationalPhone(localValue, selected) || "…",
        })}
      </p>
    </div>
  );
}

function detectDialCode(value: string) {
  const compact = value.replace(/[^\d+]/g, "");
  return PHONE_COUNTRIES.find((country) => compact.startsWith(country.code))?.code ?? null;
}

function getLocalPhoneValue(value: string, dialCode: string) {
  const compact = value.trim().replace(/[^\d+]/g, "");
  if (compact.startsWith(dialCode)) return compact.slice(dialCode.length);
  if (compact.startsWith("+")) return compact;
  return compact.replace(/^0+/, "");
}

function formatInternationalPhone(value: string, dialCode: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("+")) return `+${trimmed.slice(1).replace(/\D/g, "")}`;
  const digits = trimmed.replace(/\D/g, "").replace(/^0+/, "");
  // Pasted with the country code but without the plus
  if (dialCode === "+880" && /^8801\d{9}$/.test(digits)) return `+${digits}`;
  return digits ? `${dialCode}${digits}` : "";
}
