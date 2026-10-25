-- Time limit up to 4 h 55 min: a Vercel Pro sandbox runs five hours at most, and a
-- workspace lives the time limit plus a five minute buffer. Was 1 to 40 minutes (the Hobby cap).
alter table public.challenges drop constraint if exists challenges_time_limit_minutes_check;
alter table public.challenges
  add constraint challenges_time_limit_minutes_check check (time_limit_minutes between 1 and 295);
