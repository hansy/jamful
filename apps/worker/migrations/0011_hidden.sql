-- Hidden, chosen in the menu, holds in every browser someone is signed in on.
ALTER TABLE users ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;
