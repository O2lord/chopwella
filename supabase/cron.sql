-- Run once in the Supabase SQL editor after deploying. Not a migration: it needs the live address and secret.
-- Replace YOUR-SITE and YOUR-CRON-SECRET (the same value as CRON_SECRET on Netlify). Do not commit the secret.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('chopwella-expire', '* * * * *', $$
  select net.http_post(
    url := 'https://YOUR-SITE.netlify.app/api/cron/expire',
    headers := jsonb_build_object('Authorization', 'Bearer YOUR-CRON-SECRET'),
    timeout_milliseconds := 30000
  );
$$);
