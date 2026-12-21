-- Size and type limits on the three storage buckets (go-live security checklist item 3). Today they take any file of any
-- size up to the project's global cap, so a bug or a leaked key could fill the 1 GB free storage with one call.
-- The limits sit above the largest file each function writes today, so nothing the app does is refused:
--   viz       pictures the functions store (event pictures and 360s as the model returns them, before the smaller copy;
--             the emptied photo; the seating plan PNG). Model output can be a large PNG, hence 25 MB.
--   products  catalog pictures from the back office: admin savePicture() takes at most 2.6M base64 characters (~1.95 MB).
--   brief     files from the CEO questionnaire: brief/index.ts TYPES, one file at most ~11.5 MB.
-- NOT RUN YET. It is a change to the live database, so it runs only with Noam's yes. Safe to run twice.
-- Undo: update storage.buckets set file_size_limit = null, allowed_mime_types = null where id in ('viz', 'products', 'brief');
update storage.buckets set file_size_limit = 25 * 1024 * 1024,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
  where id = 'viz';
update storage.buckets set file_size_limit = 2 * 1024 * 1024,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
  where id = 'products';
update storage.buckets set file_size_limit = 12 * 1024 * 1024,
  allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
  where id = 'brief';
-- Check: select id, file_size_limit, allowed_mime_types from storage.buckets order by id;
