-- The switch of Gentle Hit, kept between battles; without a row it is off
CREATE TABLE gentle_hits (
    user_id BIGINT  PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    active  BOOLEAN NOT NULL
);

-- With Lasting Berries several different ones work at once
ALTER TABLE active_berries DROP CONSTRAINT active_berries_pkey;
ALTER TABLE active_berries ADD PRIMARY KEY (user_id, berry_id);
