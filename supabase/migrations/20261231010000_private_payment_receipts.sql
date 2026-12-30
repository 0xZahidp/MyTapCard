-- Payment receipts: only the person who uploaded one, and admins, can open it.
-- Before this, anyone could list and open every receipt.
-- Deletes nothing. Safe to run more than once.

-- 1. Turn off public links for the bucket
UPDATE storage.buckets SET public = false WHERE id = 'payment-proofs';

-- 2. Replace the "everyone can read" rule
DROP POLICY IF EXISTS "Payment proofs are publicly readable" ON storage.objects;
DROP POLICY IF EXISTS "Payment proofs: owner and admins can read" ON storage.objects;
CREATE POLICY "Payment proofs: owner and admins can read"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'payment-proofs'
    AND (
      auth.uid()::text = (storage.foldername(name))[1]
      OR public.has_role(auth.uid(), 'admin')
    )
  );
