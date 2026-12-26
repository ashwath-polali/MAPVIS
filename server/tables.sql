-- every table there is. an empty database gets all of them in one go with  npm run tables

-- nothing about a person but a nickname he made up. no address, no real name, no device
create table users (
  id          uuid primary key default gen_random_uuid(),
  nick        text not null check (nick ~ '^[A-Za-z0-9][A-Za-z0-9_-]{1,19}$'),
  pass        text not null,
  new_pass    boolean not null default false,
  tries       integer not null default 0,
  tried_at    timestamptz,
  home_id     uuid,
  paint_key   text,
  -- the number of the person at PixelLab that shows it how the people of the game look. it belongs to the key
  paint_style text,
  -- { done, of, at }: how many tests of his lighthouse work, and since when. null as long as play.py never said anything
  lighthouse  jsonb,
  made_at     timestamptz not null default now()
);
create unique index users_nick on users (lower(nick));

-- token is only the sha256 of what the browser has, so a stolen table lets nobody in
create table sessions (
  token       text primary key,
  user_id     uuid not null references users on delete cascade,
  ends_at     timestamptz not null
);
create index sessions_user on sessions (user_id);

-- what play.py on somebody's computer shows to read the maps he may see
create table keys (
  id          uuid primary key default gen_random_uuid(),
  token       text not null unique,
  user_id     uuid not null references users on delete cascade,
  made_at     timestamptz not null default now()
);
create index keys_user on keys (user_id);

-- the owner is a column here and not a line in members, so there's always exactly one
create table groups (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  about       text not null default '',
  owner_id    uuid not null references users on delete restrict,
  code        text not null unique,
  link_on     boolean not null default false,
  most        integer not null default 0 check (most >= 0),
  paint_key   text,
  paint_style text,
  places      jsonb not null default '{}',
  -- what the repo of the game shows to put its islands in here and to take them out. only the sha256
  game_key    text unique,
  made_at     timestamptz not null default now()
);
create index groups_owner on groups (owner_id);
alter table users add constraint users_home foreign key (home_id) references groups on delete set null;

create table members (
  group_id    uuid not null references groups on delete cascade,
  user_id     uuid not null references users on delete cascade,
  role        text not null check (role in ('asked', 'member', 'helper')),
  at          timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index members_user on members (user_id);

-- files is { name: [sha256, bytes] }. the bytes are in the storage under maps/<id>/<sha256>
create table maps (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z][a-z0-9-]{0,47}$'),
  title       text not null,
  user_id     uuid references users on delete cascade,
  group_id    uuid references groups on delete cascade,
  made_by     uuid references users on delete set null,
  spot        text,
  rev         integer not null default 1,
  files       jsonb not null default '{}',
  spots       jsonb not null default '[]',
  changed_by  uuid references users on delete set null,
  changed_at  timestamptz not null default now(),
  kept_at     timestamptz,
  hand_id     uuid references users on delete set null,
  hand_at     timestamptz,
  live        integer,
  gone_at     timestamptz,
  made_at     timestamptz not null default now(),
  check ((user_id is null) <> (group_id is null))
);
create index maps_user on maps (user_id);
create index maps_group on maps (group_id);
create unique index maps_spot on maps (group_id, spot) where spot is not null and gone_at is null;

create table builders (
  map_id      uuid not null references maps on delete cascade,
  user_id     uuid not null references users on delete cascade,
  primary key (map_id, user_id)
);
create index builders_user on builders (user_id);

create table versions (
  id          uuid primary key default gen_random_uuid(),
  map_id      uuid not null references maps on delete cascade,
  rev         integer not null,
  files       jsonb not null,
  spots       jsonb not null,
  by_id       uuid references users on delete set null,
  at          timestamptz not null default now(),
  why         text not null check (why in ('saved', 'aside', 'asked', 'live'))
);
create unique index versions_rev on versions (map_id, rev) where why <> 'aside';
create index versions_map on versions (map_id, at desc);

-- a published version never changes again
create table published (
  map_id      uuid not null references maps on delete cascade,
  version     integer not null,
  title       text not null,
  files       jsonb not null,
  spots       jsonb not null,
  -- how big it is: w, h and base
  size        jsonb not null,
  at          timestamptz not null default now(),
  primary key (map_id, version)
);

-- somebody asks for a yes: for the idea, before the big painting, and before it goes into the game
create table reviews (
  id          uuid primary key default gen_random_uuid(),
  map_id      uuid not null references maps on delete cascade,
  what        text not null check (what in ('idea', 'paint', 'game')),
  version_id  uuid not null references versions on delete cascade,
  says        text not null default '',
  by_id       uuid references users on delete set null,
  at          timestamptz not null default now(),
  answer      text check (answer in ('yes', 'not yet')),
  words       text not null default '',
  answered_by uuid references users on delete set null,
  answered_at timestamptz,
  -- how many big paintings one yes is good for
  tries       integer not null default 1
);
create unique index reviews_open on reviews (map_id, what) where answer is null;
create index reviews_map on reviews (map_id, at desc);

create table notes (
  id          uuid primary key default gen_random_uuid(),
  review_id   uuid not null references reviews on delete cascade,
  x           real not null,
  y           real not null,
  place       text not null default 'blocks',
  says        text not null,
  by_id       uuid references users on delete set null,
  at          timestamptz not null default now(),
  done        boolean not null default false
);
create index notes_review on notes (review_id, at);

create table folders (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  name        text not null,
  sort        integer not null default 0,
  maps        uuid[] not null default '{}'
);
create index folders_user on folders (user_id, sort);

create table things (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references users on delete cascade,
  group_id    uuid references groups on delete cascade,
  made_by     uuid references users on delete set null,
  name        text not null,
  what        text not null default '',
  kind        text not null check (kind in ('shapes', 'picture')),
  files       jsonb not null default '{}',
  in_game     boolean not null default false,
  at          timestamptz not null default now(),
  check ((user_id is null) <> (group_id is null))
);
create index things_user on things (user_id);
create index things_group on things (group_id);

-- how much went into the storage today, for everybody together (who is 'all') and for every person
create table stored (
  day         date not null,
  who         text not null,
  files       integer not null,
  bytes       bigint not null,
  primary key (day, who)
);

-- one line for every painting, written before it's asked for. held and lost count as paid until a person looked
create table paintings (
  id          uuid primary key default gen_random_uuid(),
  group_id    uuid references groups on delete cascade,
  user_id     uuid references users on delete set null,
  map_id      uuid references maps on delete set null,
  review_id   uuid references reviews on delete set null,
  what        text not null,
  -- what should be different this time, in the words of the one who asked
  wish        text not null default '',
  -- stands for everything that got sent, so the same thing never goes out twice
  same        text not null default '',
  -- one painting can need a few requests, like the eight sides of a person. every one of them is in here before it goes out
  parts       jsonb not null default '[]',
  cost        numeric(8, 2) not null,
  state       text not null check (state in ('held', 'painting', 'done', 'refused', 'lost')),
  job         text,
  says        text not null default '',
  files       jsonb not null default '[]',
  at          timestamptz not null default now()
);
create index paintings_group on paintings (group_id, at);
create index paintings_map on paintings (map_id);
