-- The leader and the team drawn for the weekly challenge of each user; the week is the date of its Monday
create table weekly_challenges (
    user_id bigint not null references users (id) on delete cascade,
    week varchar(10) not null,
    leader varchar(20) not null,
    team text not null,
    primary key (user_id, week)
);

-- Its battle waits apart from those of the other modes
ALTER TABLE battles DROP CONSTRAINT battles_mode_check;
ALTER TABLE battles ADD CONSTRAINT battles_mode_check
    CHECK (mode IN ('story', 'arcade', 'wild', 'gym', 'league', 'tournament', 'weekly'));
DROP INDEX battles_one_per_user;
CREATE UNIQUE INDEX battles_one_per_user ON battles (user_id) WHERE mode NOT IN ('gym', 'league', 'tournament', 'weekly');
CREATE UNIQUE INDEX battles_one_weekly_per_user ON battles (user_id) WHERE mode = 'weekly';
