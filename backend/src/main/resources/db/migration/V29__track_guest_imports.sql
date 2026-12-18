-- A visitor's copy is added to one account only once: its uid is kept from then on
CREATE TABLE imported_copies (
    uid VARCHAR(64) PRIMARY KEY
);

-- Whether the Pokémon of the starting batch a claimed wallet got go to the account that claimed it
ALTER TABLE guest_wallet_claims
    ADD COLUMN starter_copies BOOLEAN NOT NULL DEFAULT FALSE;
