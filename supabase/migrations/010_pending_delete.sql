-- Family Hub · keep a hub event until Google Calendar delete succeeds.
-- Run this in the Supabase SQL editor before redeploying family-events-sync.

alter table public.hub_events drop constraint if exists hub_events_sync_status_check;

alter table public.hub_events
  add constraint hub_events_sync_status_check
  check (sync_status in ('pending', 'synced', 'error', 'pending_delete'));
