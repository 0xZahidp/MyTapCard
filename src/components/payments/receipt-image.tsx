import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

const BUCKET = "payment-proofs";
const LINK_SECONDS = 60 * 60;

/** Saved receipts hold a full storage URL. Anything outside our own bucket is ignored. */
function receiptPath(proofUrl: string): string | null {
  const path = proofUrl.split(`/${BUCKET}/`)[1]?.split("?")[0];
  if (!path) return null;
  try {
    return decodeURIComponent(path);
  } catch {
    return null;
  }
}

/** Receipts are private, so this asks for a link that works for one hour. */
export function ReceiptImage({ proofUrl, orderId }: { proofUrl: string; orderId: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setUrl(null);
    setFailed(false);
    const path = receiptPath(proofUrl);
    if (!path) {
      setFailed(true);
      return;
    }
    supabase.storage
      .from(BUCKET)
      .createSignedUrl(path, LINK_SECONDS)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setFailed(true);
        else setUrl(data.signedUrl);
      });
    return () => {
      active = false;
    };
  }, [proofUrl]);

  if (failed) return <p className="text-xs text-destructive">The receipt couldn't be opened.</p>;
  if (!url) return <p className="text-xs text-muted-foreground">Loading receipt…</p>;
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="inline-block overflow-hidden rounded-lg border border-border"
    >
      <img
        src={url}
        alt={`Receipt for ${orderId}`}
        className="h-24 w-auto max-w-[220px] object-cover"
      />
    </a>
  );
}
