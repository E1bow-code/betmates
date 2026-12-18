-- Test for the 'bets lock at kick-off' trigger in schema.sql. Run against a THROWAWAY Postgres, never prod:
--   1. create a scratch DB; load a stub schema (auth.role()/auth.uid() reading current_setting('test.role'/'test.uid'),
--      tables profiles(id,is_admin), groups(id), bet_posts(id,group_id references groups on delete cascade,user_id,status,visibility default 'group',
--      stake,stake_hidden,potential_return,selections jsonb,created_at,caption,settled_at,outcomes)); insert profile ...0a (author) and ...ad (admin)
--      and group ...0001;
--   2. load the 'Bets lock at kick-off' AND 'Who may settle a bet' blocks from schema.sql (the second needs bet_starts_at from the first);
--   3. psql -f this file; every line should print PASS.
\set ON_ERROR_STOP off
create or replace function try(label text, expect_block boolean, stmt text) returns void language plpgsql as $$
declare blocked boolean := false; msg text;
begin
  begin
    execute stmt;
  exception when sqlstate 'P0001' then blocked := true; msg := sqlerrm;
            when others then raise notice 'FAIL  % -> unexpected error: %', label, sqlerrm; return;
  end;
  if blocked = expect_block then raise notice 'PASS  %', label;
  else raise notice 'FAIL  % (expected %, got %)', label, case when expect_block then 'BLOCK' else 'ALLOW' end, case when blocked then 'BLOCK' else 'ALLOW' end; end if;
end $$;

-- fixtures (as superuser: role unset => trigger passes through)
truncate bet_posts restart identity;
insert into bet_posts (id, group_id, user_id, status, stake, selections, created_at) values
 (1,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','open',10,'[{"event":"A v B"}]', now()),
 (2,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','open',10,'[{"event":"A v B"}]', now() - interval '11 minutes'),
 (3,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','open',10, jsonb_build_array(jsonb_build_object('kickoff', (now() + interval '1 hour')::text)), now() - interval '2 hours'),
 (4,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','open',10, jsonb_build_array(jsonb_build_object('kickoff', (now() - interval '30 minutes')::text)), now() - interval '2 hours'),
 (5,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','open',10, jsonb_build_array(jsonb_build_object('kickoff', (now() + interval '3 hours')::text), jsonb_build_object('kickoff', (now() - interval '5 minutes')::text)), now() - interval '2 hours'),
 (6,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','open',10,'[{"kickoff":"not a date"}]', now() - interval '2 hours'),
 (7,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','won',10,'[{"event":"A v B"}]', now() - interval '2 hours'),
 (8,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','open',10,'[{"event":"A v B","odds":3.5}]', now() - interval '3 hours'),
 (9,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','open',10,'[{"event":"A v B"}]', now() - interval '3 hours'),
 (10,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','open',10, null, now() - interval '3 hours');

select set_config('test.role','authenticated',false), set_config('test.uid','00000000-0000-0000-0000-00000000000a',false) \gset
select try('author: delete a bet logged just now (inside the 10-minute oops window)', false, 'delete from bet_posts where id=1');
select try('author: delete a no-kickoff bet logged 11 minutes ago', true,  'delete from bet_posts where id=2');
select try('author: delete a bet whose match is still in the future', false, 'delete from bet_posts where id=3');
select try('author: delete a bet whose match has kicked off', true,  'delete from bet_posts where id=4');
select try('author: delete a multi where one leg has kicked off', true, 'delete from bet_posts where id=5');
select try('author: malformed kickoff text does not crash; falls back to the 10-minute rule', true, 'delete from bet_posts where id=6');
select try('author: delete with NULL selections falls back to 10-minute rule', true, 'delete from bet_posts where id=10');
select try('author: change stake after kick-off', true,  'update bet_posts set stake=1 where id=2');
select try('author: hide stake after kick-off (would drop the loss off the board)', true, 'update bet_posts set stake_hidden=true where id=2');
select try('author: mark result after kick-off (must keep working)', false, $$update bet_posts set status='won' where id=2$$);
select try('author: settlement payout correction after kick-off, within the odds (must keep working)', false, 'update bet_posts set potential_return=33 where id=8');
select try('author: edit caption after kick-off', false, $$update bet_posts set caption='nice' where id=9$$);
select try('author: change stake before kick-off', false, 'update bet_posts set stake=25 where id=3');
select try('author: trigger does not interfere with an already-settled bet (RLS handles those)', false, 'delete from bet_posts where id=7');

-- tamper attempts (added after code review)
insert into bet_posts (id, group_id, user_id, status, stake, selections, created_at) values
 (31,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','open',10,'[{"event":"x"}]', now() - interval '2 hours'),
 (32,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','open',10,'[{"event":"x"}]', now() - interval '2 hours'),
 (33,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','open',10,'[{"event":"x"}]', now() - interval '2 hours'),
 (34,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','open',10,'[{"event":"x"}]', now());
select try('author: moving created_at forward does not un-lock a started bet', true, $$update bet_posts set created_at = now() + interval '1 day', caption='x' where id=31; delete from bet_posts where id=31$$);
select try('author: created_at is pinned on update', false, $$update bet_posts set created_at = now() + interval '1 day' where id=34$$);
select case when (select created_at from bet_posts where id=34) > now() + interval '1 minute' then 'FAIL  created_at was moved by the author' else 'PASS  author: created_at is unchanged after the attempt' end;
select try('author: take a started bet out of its group (group_id -> null)', true, 'update bet_posts set group_id = null where id=32');
select try('author: change visibility of a started bet', true, $$update bet_posts set visibility = 'private' where id=33$$);
select try('author: move an UNSTARTED bet to another visibility (still allowed)', false, $$update bet_posts set visibility = 'public' where id=34$$);

-- other roles
insert into bet_posts (id, group_id, user_id, status, stake, selections, created_at) values
 (21,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','open',10,'[{"event":"x"}]', now() - interval '2 hours'),
 (22,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','open',10,'[{"event":"x"}]', now() - interval '2 hours');
select set_config('test.role','service_role',false) \gset
select try('service role: delete a started bet (cron / delete-account)', false, 'delete from bet_posts where id=21');
select set_config('test.role','authenticated',false), set_config('test.uid','00000000-0000-0000-0000-0000000000ad',false) \gset
select try('admin: remove a started bet (reported-post moderation)', false, 'delete from bet_posts where id=22');
select set_config('test.role','anon',false), set_config('test.uid','',false) \gset
select try('anon: cannot delete a started bet', true, 'delete from bet_posts where id=8');

-- cascade: deleting the parent group removes started bets without tripping the lock
select set_config('test.role','authenticated',false), set_config('test.uid','00000000-0000-0000-0000-00000000000a',false) \gset
select try('cascade: deleting the group removes its started bets', false, $$delete from groups where id='00000000-0000-0000-0000-000000000001'$$);
select 'remaining bets after cascade: ' || count(*) from bet_posts;
