-- Money that went into a pot, such as HyperJar: which pot. Only adds.
alter table public.variable_expenses add column if not exists pot text check (char_length(pot) <= 60);
alter table public.fixed_expenses add column if not exists pot text check (char_length(pot) <= 60);
