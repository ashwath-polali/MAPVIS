-- what the tables got after the first day. it runs every time a database opens, so every line has to work twice and leave everything alone that's in there
-- on the internet it runs once for every new version of this file, when the next server starts. tables.sql is the first day and never changes again, because a database up there only ever gets what's in here

-- a viewer can only look
alter table members drop constraint if exists members_role_check;
alter table members add constraint members_role_check check (role in ('asked', 'viewer', 'member', 'helper'));

-- how long the link of a group lets people in, and what they may do then. without an end it works until the owner turns it off
-- a link from before only let somebody ask. now it lets him right in, so an old one goes off once and the owner turns it on himself
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'groups' and column_name = 'link_until') then update groups set link_on = false; end if;
end $$;
alter table groups add column if not exists link_until timestamptz;
alter table groups add column if not exists link_role text not null default 'member' check (link_role in ('member', 'viewer'));

-- which version of the game an old one was, and a draft that somebody threw away
alter table versions add column if not exists number integer;
alter table versions drop constraint if exists versions_why_check;
alter table versions add constraint versions_why_check check (why in ('saved', 'aside', 'asked', 'live', 'thrown'));
update versions v set number = p.version from (select id, map_id, row_number() over (partition by map_id order by rev desc) n from versions where why = 'live') l
  join (select map_id, version, row_number() over (partition by map_id order by version desc) n from published) p on p.map_id = l.map_id and p.n = l.n where v.id = l.id and v.number is null;

-- a group has folders too, and a folder can lie in another one. one without a group is somebody's own
-- a folder from before could hold maps of a group. when all of them are from one group of his, it lies in that group now, because it would look empty in his own maps
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'folders' and column_name = 'group_id') then
    alter table folders add column group_id uuid references groups on delete cascade;
    update folders f set group_id = g.id from groups g where g.owner_id = f.user_id
      and exists (select 1 from maps m where m.id = any(f.maps) and m.group_id = g.id)
      and not exists (select 1 from maps m where m.id = any(f.maps) and m.group_id is distinct from g.id);
  end if;
end $$;
alter table folders add column if not exists parent uuid references folders on delete set null;
create index if not exists folders_group on folders (group_id, sort);

-- a group just makes maps. only one that makes islands on an ocean for a game is an ocean group, and that's everyone who had places or a game when this came in
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'groups' and column_name = 'kit') then
    alter table groups add column kit text not null default 'plain' check (kit in ('plain', 'ocean'));
    -- a database from long ago gets its game_key only after this, so it isn't there yet
    update groups g set kit = 'ocean' where to_jsonb(g)->>'game_key' is not null or coalesce(places->'places', '[]'::jsonb) not in ('[]'::jsonb, 'null'::jsonb);
  end if;
end $$;
-- what its maps are for: { name, url, code }
alter table groups add column if not exists game jsonb;

-- nobody needs a group for a game: somebody's own maps have the same three
alter table users add column if not exists kit text not null default 'plain' check (kit in ('plain', 'ocean'));
alter table users add column if not exists game jsonb;
alter table users add column if not exists game_key text unique;
-- when a program last got the maps with that key, so whoever owns them sees that it works
alter table groups add column if not exists game_at timestamptz;
alter table users add column if not exists game_at timestamptz;

-- a yes can be about one giant thing out of somebody's words, before the island gets painted. then these are the words
alter table reviews add column if not exists thing text;
