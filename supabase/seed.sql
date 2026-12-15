-- VivaX Reference Seed Data (Subjects only - NO users or passwords)
insert into public.subjects (name, code)
values
    ('Data Visualization', 'CBB1403'),
    ('UDSA', 'CBB1401'),
    ('Database Management Systems', 'CBB1402'),
    ('Operating Systems', 'CBB1404')
on conflict (code) do nothing;
