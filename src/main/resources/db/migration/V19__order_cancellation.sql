-- A paid order can be cancelled by its member; the confirmation row records the refund.
ALTER TABLE payment_confirmations DROP CONSTRAINT payment_confirmations_status_check;
ALTER TABLE payment_confirmations ADD CONSTRAINT payment_confirmations_status_check
    CHECK (status IN ('PENDING', 'PAID', 'CANCELLED'));
ALTER TABLE payment_confirmations ADD COLUMN cancelled_at timestamptz;
