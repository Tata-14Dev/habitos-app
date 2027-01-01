-- Evening reminder ("te faltan 2 hábitos"): the last day it was sent, like the morning one.
alter table public.reminder_log add column if not exists last_evening_date date;
