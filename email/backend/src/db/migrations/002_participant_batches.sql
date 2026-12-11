ALTER TABLE participants
  ADD COLUMN IF NOT EXISTS batch_number INTEGER;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'participants_batch_number_positive'
  ) THEN
    ALTER TABLE participants
      ADD CONSTRAINT participants_batch_number_positive
      CHECK (batch_number IS NULL OR batch_number > 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_participants_batch_number
  ON participants (batch_number);
