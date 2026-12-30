-- Match the reader's unambiguous Korean shortcut before consulting old caches.
-- Keep the public-post check and lease completion ahead of this branch.
begin;
do $migration$
declare
  rpc regprocedure := 'public.village_translate(bigint,text,text,uuid,text)'::regprocedure;
  definition text := pg_get_functiondef(rpc);
  marker text := '  select translation into cached.translation from village_private.translations';
  shortcut text := $code$  if p_language='ko' and original collate "C" ~ '[가-힣]'
    and original collate "C" ~ '^[가-힣ㄱ-ㆎᄀ-ᇿ[:space:][:punct:][:digit:]“”‘’…]+$' then
    return jsonb_build_object('text',original,'same_language',true);
  end if;

$code$;
begin
  if position(marker in definition)=0 then
    raise exception 'Unexpected Village translation cache definition';
  end if;
  if position(shortcut in definition)=0 then
    execute replace(definition,marker,shortcut || marker);
  end if;
end $migration$;
commit;
