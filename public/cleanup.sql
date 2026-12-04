-- Remove the messages and profiles created by the setup verification scripts.
-- Safe to run more than once. It only targets the known test markers.

delete from public.messages
where body like 'Realtime check %'
   or body like 'frontend live test %'
   or body like 'debug live %'
   or body = 'Setup check — deleting this now.';

delete from public.profiles
where display_name in ('Setup Check', 'Realtime Listener', 'Realtime Sender');
