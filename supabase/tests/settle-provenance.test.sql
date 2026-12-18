-- Test for the 'Who may settle a bet' trigger in schema.sql. Same setup as lock-started-bets.test.sql (a THROWAWAY Postgres,
-- stub auth.role()/auth.uid() reading test.role/test.uid, both schema blocks loaded). Every line should print PASS.
\set ON_ERROR_STOP off
create or replace function try(label text, expect_block boolean, stmt text) returns void language plpgsql as $$
declare blocked boolean := false;
begin
  begin
    execute stmt;
  exception when sqlstate 'P0001' then blocked := true;
            when others then raise notice 'FAIL  % -> unexpected error: %', label, sqlerrm; return;
  end;
  if blocked = expect_block then raise notice 'PASS  %', label;
  else raise notice 'FAIL  % (expected %, got %)', label, case when expect_block then 'BLOCK' else 'ALLOW' end, case when blocked then 'BLOCK' else 'ALLOW' end; end if;
end $$;
create or replace function expect_eq(label text, got text, want text) returns void language plpgsql as $$
begin
  if got is not distinct from want then raise notice 'PASS  %', label; else raise notice 'FAIL  % (got %, wanted %)', label, got, want; end if;
end $$;

-- fixtures (superuser: role unset => the trigger passes through, nothing is stamped)
select set_config('test.role','',false), set_config('test.uid','',false) \gset
insert into groups values ('00000000-0000-0000-0000-000000000001') on conflict do nothing;
insert into profiles values ('00000000-0000-0000-0000-00000000000a', false), ('00000000-0000-0000-0000-0000000000ad', true) on conflict do nothing;
truncate bet_posts restart identity;
insert into bet_posts (id, group_id, user_id, status, stake, potential_return, selections, created_at) values
 -- 101: typed by hand (no eventId)
 (101,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','open',10,20,'[{"event":"A v B","odds":2}]', now() - interval '3 hours'),
 (102,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','open',10,20,'[{"event":"A v B","odds":2}]', now() - interval '3 hours'),
 -- 103-106: picked from the list (eventId): kicked off 1h ago / 1h ago / 80h ago / 80h ago
 (103,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','open',10,20, jsonb_build_array(jsonb_build_object('event','A v B','odds',2,'eventId','e1','kickoff',(now() - interval '1 hour')::text)), now() - interval '3 hours'),
 (104,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','open',10,20, jsonb_build_array(jsonb_build_object('event','A v B','odds',2,'eventId','e1','kickoff',(now() - interval '1 hour')::text)), now() - interval '3 hours'),
 (105,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','open',10,20, jsonb_build_array(jsonb_build_object('event','A v B','odds',2,'eventId','e1','kickoff',(now() - interval '80 hours')::text)), now() - interval '90 hours'),
 (106,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','open',10,20, jsonb_build_array(jsonb_build_object('event','A v B','odds',2,'eventId','e1','kickoff',(now() - interval '80 hours')::text)), now() - interval '90 hours'),
 (107,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','open',10,20, jsonb_build_array(jsonb_build_object('event','A v B','odds',2,'eventId','e1','kickoff',(now() - interval '1 hour')::text)), now() - interval '3 hours'),
 (108,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','open',10,20, jsonb_build_array(jsonb_build_object('event','A v B','odds',2,'eventId','e1','kickoff',(now() - interval '1 hour')::text)), now() - interval '3 hours'),
 -- 109: a legacy row whose payout predates the rule and is above what its odds allow
 (109,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','open',10,500,'[{"event":"A v B","odds":2}]', now() - interval '3 hours'),
 -- 110: a two-leg multi, odds 2 and 3
 (110,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','open',10,60,'[{"event":"A v B","odds":2},{"event":"C v D","odds":3}]', now()); -- just logged, so inside the 10-minute window where restaking is allowed

select set_config('test.role','authenticated',false), set_config('test.uid','00000000-0000-0000-0000-00000000000a',false) \gset

-- 1. a hand-typed bet can still be marked by its poster, and is stamped as theirs
select try('author: mark a hand-typed bet won (still allowed)', false, $$update bet_posts set status='won', settled_at=now() where id=101$$);
select expect_eq('author-marked bet is stamped settled_by = author', (select settled_by from bet_posts where id=101), 'author');

-- 2. a bet picked from the game list is the system's to settle
select try('author: mark a listed-match bet WON', true, $$update bet_posts set status='won' where id=103$$);
select try('author: mark a listed-match bet LOST (hiding a loss is the same cheat)', true, $$update bet_posts set status='lost' where id=103$$);
select try('author: void a listed-match bet 1 hour after kick-off', true, $$update bet_posts set status='void' where id=103$$);
select try('author: mark a listed-match bet won 80 hours after kick-off', true, $$update bet_posts set status='won' where id=105$$);
select try('author: void a listed-match bet 80 hours after kick-off (match called off / unreadable market)', false, $$update bet_posts set status='void' where id=105$$);
select expect_eq('that void is stamped author', (select settled_by from bet_posts where id=105), 'author');
select expect_eq('a blocked attempt changed nothing', (select status from bet_posts where id=103), 'open');

-- 3. the stamp is never the client's to write
select try('author: edit a caption and try to write settled_by = auto', false, $$update bet_posts set caption='x', settled_by='auto' where id=104$$);
select expect_eq('settled_by is unchanged by that', (select settled_by from bet_posts where id=104), null);
select try('author: mark a hand-typed bet and claim settled_by = auto in the same update', false, $$update bet_posts set status='lost', settled_by='auto' where id=102$$);
select expect_eq('...it is stamped author regardless', (select settled_by from bet_posts where id=102), 'author');

-- 4. new bets start open, and the payout is capped by the odds
select try('author: insert a bet that is already won', true, $$insert into bet_posts (id,group_id,user_id,status,stake,potential_return,selections) values (201,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','won',10,20,'[{"odds":2}]')$$);
select try('author: insert an open bet with a settled_by already on it', false, $$insert into bet_posts (id,group_id,user_id,stake,potential_return,selections,settled_by) values (202,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a',10,20,'[{"odds":2}]','auto')$$);
select expect_eq('...it is stored without it', (select settled_by from bet_posts where id=202), null);
select try('author: insert a bet whose return is exactly stake x odds', false, $$insert into bet_posts (id,group_id,user_id,stake,potential_return,selections) values (203,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a',10,20,'[{"odds":2}]')$$);
select try('author: insert a bet whose return is more than stake x odds', true, $$insert into bet_posts (id,group_id,user_id,stake,potential_return,selections) values (204,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a',10,200,'[{"odds":2}]')$$);
select try('author: a 2-leg multi at its full product (2 x 3 x 10 = 60)', false, $$insert into bet_posts (id,group_id,user_id,stake,potential_return,selections) values (205,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a',10,60,'[{"odds":2},{"odds":3}]')$$);
select try('author: a 2-leg multi claiming more than its product', true, $$insert into bet_posts (id,group_id,user_id,stake,potential_return,selections) values (206,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a',10,61,'[{"odds":2},{"odds":3}]')$$);
select try('author: a bet-builder total on the first leg, 1.00 on the rest', false, $$insert into bet_posts (id,group_id,user_id,stake,potential_return,selections) values (207,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a',10,55,'[{"odds":5.5,"totalOnly":true},{"odds":1,"totalOnly":true}]')$$);
select try('author: legs with no readable odds are capped at the stake', true, $$insert into bet_posts (id,group_id,user_id,stake,potential_return,selections) values (208,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a',10,30,'[{"event":"A v B"}]')$$);
select try('author: a prediction with no stake or return is fine', false, $$insert into bet_posts (id,group_id,user_id,selections) values (209,'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','[]')$$);

-- 5. an open bet's payout can't be edited past the odds either
select try('author: raise the payout of an open bet past stake x odds', true, 'update bet_posts set potential_return = 900 where id=107');
select try('author: lower the payout / edit within the odds', false, 'update bet_posts set potential_return = 15 where id=107');
select try('author: restake an open multi and recompute its return within the product', false, 'update bet_posts set stake = 20, potential_return = 120 where id=110');
select try('author: restake and claim a bigger return than the product', true, 'update bet_posts set stake = 20, potential_return = 121 where id=110');
select try('author: an unrelated edit (caption) on an old row with an over-bound payout still works', false, $$update bet_posts set caption='hi' where id=109$$);

-- 6. the settling code, admins and direct SQL
select set_config('test.role','service_role',false), set_config('test.uid','',false) \gset
select try('service role: settle a listed-match bet won (the engine)', false, $$update bet_posts set status='won', settled_at=now(), potential_return=20 where id=107$$);
select expect_eq('...stamped auto', (select settled_by from bet_posts where id=107), 'auto');
select try('service role: payout correction for a void leg (re-priced, lower)', false, $$update bet_posts set status='won', potential_return=12 where id=108$$);
select set_config('test.role','authenticated',false), set_config('test.uid','00000000-0000-0000-0000-0000000000ad',false) \gset
select try('admin: not subject to the lock', false, $$update bet_posts set status='lost' where id=106$$);
select set_config('test.role','',false), set_config('test.uid','',false) \gset
select try('direct SQL: unaffected', false, $$update bet_posts set settled_by = 'legacy' where id=109$$);
select expect_eq('direct SQL writes what it says', (select settled_by from bet_posts where id=109), 'legacy');
