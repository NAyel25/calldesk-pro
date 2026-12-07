-- =============================================================================
-- Seuil — schéma initial
-- Tables, types, sécurité au niveau des lignes (RLS), stockage des photos,
-- déclencheurs et fonctions d'administration.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Types énumérés
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('user', 'admin');
create type public.transaction_type as enum ('sale', 'rent');
create type public.property_type as enum ('apartment', 'house', 'land');
create type public.listing_status as enum ('draft', 'pending', 'published', 'rejected', 'archived');
create type public.inquiry_status as enum ('new', 'read', 'replied', 'archived');
create type public.report_reason as enum ('fraud', 'wrong_info', 'duplicate', 'unavailable', 'offensive', 'other');
create type public.report_status as enum ('open', 'resolved', 'dismissed');

-- ---------------------------------------------------------------------------
-- Profils (1 ligne par utilisateur Supabase Auth)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  phone text check (phone is null or char_length(phone) <= 30),
  bio text check (bio is null or char_length(bio) <= 600),
  role public.user_role not null default 'user',
  is_suspended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Annonces
-- ---------------------------------------------------------------------------
create table public.listings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 8 and 120),
  description text not null check (char_length(description) between 40 and 5000),
  transaction public.transaction_type not null,
  property_type public.property_type not null,
  price integer not null check (price > 0 and price < 100000000),
  surface numeric(8, 2) not null check (surface > 0 and surface < 100000),
  land_surface numeric(10, 2) check (land_surface is null or land_surface >= 0),
  rooms smallint not null default 0 check (rooms between 0 and 50),
  bedrooms smallint not null default 0 check (bedrooms between 0 and 50),
  bathrooms smallint not null default 0 check (bathrooms between 0 and 20),
  floor smallint check (floor is null or floor between -5 and 200),
  year_built smallint check (year_built is null or year_built between 1000 and 2100),
  energy_class char(1) check (energy_class is null or energy_class in ('A','B','C','D','E','F','G')),
  features text[] not null default '{}',
  address text not null check (char_length(address) between 3 and 200),
  city text not null check (char_length(city) between 1 and 100),
  postal_code text not null check (postal_code ~ '^[0-9]{5}$'),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  status public.listing_status not null default 'pending',
  rejection_reason text,
  is_demo boolean not null default false,
  views_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);

create index listings_status_idx on public.listings (status, created_at desc);
create index listings_owner_idx on public.listings (owner_id);
create index listings_city_idx on public.listings (lower(city));
create index listings_postal_idx on public.listings (postal_code);
create index listings_geo_idx on public.listings (latitude, longitude);
create index listings_price_idx on public.listings (transaction, price);

-- Photos : stockées dans le bucket « listing-photos » (chemin) ou URL externe (démo)
create table public.listing_photos (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  storage_path text,
  external_url text,
  alt text not null default '',
  position smallint not null default 0,
  created_at timestamptz not null default now(),
  constraint listing_photos_source check (storage_path is not null or external_url is not null)
);
create index listing_photos_listing_idx on public.listing_photos (listing_id, position);

-- Favoris
create table public.favorites (
  user_id uuid not null references public.profiles (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);
create index favorites_listing_idx on public.favorites (listing_id);

-- Recherches enregistrées
create table public.saved_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  query text not null check (char_length(query) <= 1000),
  created_at timestamptz not null default now()
);
create index saved_searches_user_idx on public.saved_searches (user_id, created_at desc);

-- Demandes de contact
create table public.inquiries (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete set null,
  name text not null check (char_length(name) between 2 and 120),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 200),
  phone text check (phone is null or char_length(phone) <= 30),
  message text not null check (char_length(message) between 10 and 2000),
  status public.inquiry_status not null default 'new',
  created_at timestamptz not null default now()
);
create index inquiries_owner_idx on public.inquiries (owner_id, created_at desc);
create index inquiries_sender_idx on public.inquiries (sender_id, created_at desc);

-- Signalements
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  reporter_id uuid references public.profiles (id) on delete set null,
  reason public.report_reason not null,
  details text check (details is null or char_length(details) <= 1000),
  status public.report_status not null default 'open',
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index reports_status_idx on public.reports (status, created_at desc);

-- Vues quotidiennes (statistiques vendeur)
create table public.listing_daily_views (
  listing_id uuid not null references public.listings (id) on delete cascade,
  day date not null default current_date,
  views integer not null default 0,
  primary key (listing_id, day)
);

-- ---------------------------------------------------------------------------
-- Fonctions utilitaires
-- ---------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and not is_suspended
  );
$$;

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and not is_suspended
  );
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger listings_updated_at before update on public.listings
  for each row execute function public.set_updated_at();

-- Création automatique du profil à l'inscription
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(left(new.raw_user_meta_data ->> 'full_name', 120), ''));
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Un utilisateur ne peut pas modifier son rôle ni sa suspension
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.role is distinct from old.role or new.is_suspended is distinct from old.is_suspended)
     and not public.is_admin()
     and auth.uid() is not null then
    raise exception 'Seul un administrateur peut modifier le rôle ou la suspension.';
  end if;
  if new.id = auth.uid() and new.role is distinct from old.role then
    raise exception 'Un administrateur ne peut pas modifier son propre rôle.';
  end if;
  return new;
end;
$$;

create trigger profiles_protect before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- Workflow de modération : seul un administrateur publie ou refuse.
-- Toute modification par le propriétaire renvoie l'annonce en validation.
create or replace function public.enforce_listing_workflow()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    -- Appels serveur avec la clé service (script de démo) : aucune contrainte.
    if new.status = 'published' and new.published_at is null then
      new.published_at = now();
    end if;
    return new;
  end if;

  if public.is_admin() then
    if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
      new.published_at = now();
      new.rejection_reason = null;
    end if;
    return new;
  end if;

  -- Propriétaire (non administrateur)
  if tg_op = 'INSERT' then
    new.owner_id = auth.uid();
    new.is_demo = false;
    new.views_count = 0;
    new.rejection_reason = null;
    new.published_at = null;
    if new.status not in ('draft', 'pending') then
      new.status = 'pending';
    end if;
    return new;
  end if;

  -- UPDATE
  new.owner_id = old.owner_id;
  new.is_demo = old.is_demo;
  new.views_count = old.views_count;
  new.published_at = old.published_at;
  new.rejection_reason = old.rejection_reason;

  if new.status = 'archived' then
    return new;            -- retrait volontaire de l'annonce
  end if;
  if new.status = 'draft' then
    return new;
  end if;
  -- Tout autre changement (contenu ou statut) repasse par la modération
  new.status = 'pending';
  new.rejection_reason = null;
  return new;
end;
$$;

create trigger listings_workflow before insert or update on public.listings
  for each row execute function public.enforce_listing_workflow();

-- Demande de contact : le destinataire est toujours le propriétaire réel
create or replace function public.prepare_inquiry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
begin
  select owner_id into v_owner
  from public.listings
  where id = new.listing_id and status = 'published';

  if v_owner is null then
    raise exception 'Annonce introuvable ou non publiée.';
  end if;
  if v_owner = auth.uid() then
    raise exception 'Vous ne pouvez pas contacter votre propre annonce.';
  end if;

  new.owner_id = v_owner;
  new.sender_id = auth.uid();
  new.status = 'new';
  return new;
end;
$$;

create trigger inquiries_prepare before insert on public.inquiries
  for each row execute function public.prepare_inquiry();

-- Le propriétaire ne peut changer que le statut d'une demande
create or replace function public.protect_inquiry_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.listing_id <> old.listing_id or new.owner_id <> old.owner_id
     or new.sender_id is distinct from old.sender_id or new.name <> old.name
     or new.email <> old.email or new.phone is distinct from old.phone
     or new.message <> old.message or new.created_at <> old.created_at then
    raise exception 'Seul le statut d''une demande peut être modifié.';
  end if;
  return new;
end;
$$;

create trigger inquiries_protect before update on public.inquiries
  for each row execute function public.protect_inquiry_fields();

create or replace function public.prepare_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.reporter_id = auth.uid();
  new.status = 'open';
  new.resolved_by = null;
  new.resolved_at = null;
  return new;
end;
$$;

create trigger reports_prepare before insert on public.reports
  for each row execute function public.prepare_report();

-- Comptage des vues (appelable par tous, uniquement sur une annonce publiée)
create or replace function public.record_listing_view(p_listing_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.listings
     set views_count = views_count + 1
   where id = p_listing_id and status = 'published';
  if found then
    insert into public.listing_daily_views (listing_id, day, views)
    values (p_listing_id, current_date, 1)
    on conflict (listing_id, day) do update set views = public.listing_daily_views.views + 1;
  end if;
end;
$$;

-- Nombre de favoris par annonce (pour le vendeur ou l'admin)
create or replace function public.listing_favorite_counts(p_listing_ids uuid[])
returns table (listing_id uuid, favorites bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select f.listing_id, count(*)::bigint
  from public.favorites f
  join public.listings l on l.id = f.listing_id
  where f.listing_id = any (p_listing_ids)
    and (l.owner_id = auth.uid() or public.is_admin())
  group by f.listing_id;
$$;

-- Statistiques globales (administrateur uniquement)
create or replace function public.admin_platform_stats()
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Accès réservé aux administrateurs.';
  end if;
  return json_build_object(
    'users', (select count(*) from public.profiles),
    'users_last_30d', (select count(*) from public.profiles where created_at > now() - interval '30 days'),
    'listings_published', (select count(*) from public.listings where status = 'published'),
    'listings_pending', (select count(*) from public.listings where status = 'pending'),
    'listings_rejected', (select count(*) from public.listings where status = 'rejected'),
    'inquiries', (select count(*) from public.inquiries),
    'inquiries_last_30d', (select count(*) from public.inquiries where created_at > now() - interval '30 days'),
    'reports_open', (select count(*) from public.reports where status = 'open'),
    'views_total', (select coalesce(sum(views_count), 0) from public.listings),
    'favorites', (select count(*) from public.favorites)
  );
end;
$$;

-- Liste des utilisateurs avec e-mail (administrateur uniquement)
create or replace function public.admin_list_users()
returns table (
  id uuid,
  email text,
  full_name text,
  role public.user_role,
  is_suspended boolean,
  created_at timestamptz,
  listings_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Accès réservé aux administrateurs.';
  end if;
  return query
    select p.id, u.email::text, p.full_name, p.role, p.is_suspended, p.created_at,
           (select count(*) from public.listings l where l.owner_id = p.id)
    from public.profiles p
    join auth.users u on u.id = p.id
    order by p.created_at desc;
end;
$$;

-- ---------------------------------------------------------------------------
-- Sécurité au niveau des lignes
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.listings enable row level security;
alter table public.listing_photos enable row level security;
alter table public.favorites enable row level security;
alter table public.saved_searches enable row level security;
alter table public.inquiries enable row level security;
alter table public.reports enable row level security;
alter table public.listing_daily_views enable row level security;

-- profiles
create policy "profil : lecture de soi ou admin" on public.profiles
  for select to authenticated using (id = (select auth.uid()) or public.is_admin());
create policy "profil : mise à jour de soi ou admin" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or public.is_admin())
  with check (id = (select auth.uid()) or public.is_admin());

-- listings
create policy "annonces : publiées visibles par tous" on public.listings
  for select to anon, authenticated
  using (status = 'published' or owner_id = (select auth.uid()) or public.is_admin());
create policy "annonces : création par un utilisateur actif" on public.listings
  for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.is_active_user());
create policy "annonces : modification par le propriétaire ou admin" on public.listings
  for update to authenticated
  using ((owner_id = (select auth.uid()) and public.is_active_user()) or public.is_admin())
  with check ((owner_id = (select auth.uid()) and public.is_active_user()) or public.is_admin());
create policy "annonces : suppression par le propriétaire ou admin" on public.listings
  for delete to authenticated
  using (owner_id = (select auth.uid()) or public.is_admin());

-- listing_photos
create policy "photos : visibles si l'annonce l'est" on public.listing_photos
  for select to anon, authenticated
  using (exists (select 1 from public.listings l where l.id = listing_id));
create policy "photos : ajout par le propriétaire" on public.listing_photos
  for insert to authenticated
  with check (exists (select 1 from public.listings l
                      where l.id = listing_id and l.owner_id = (select auth.uid())));
create policy "photos : modification par le propriétaire" on public.listing_photos
  for update to authenticated
  using (exists (select 1 from public.listings l
                 where l.id = listing_id and l.owner_id = (select auth.uid())));
create policy "photos : suppression par le propriétaire ou admin" on public.listing_photos
  for delete to authenticated
  using (public.is_admin() or exists (select 1 from public.listings l
                 where l.id = listing_id and l.owner_id = (select auth.uid())));

-- favorites
create policy "favoris : lecture des siens" on public.favorites
  for select to authenticated using (user_id = (select auth.uid()));
create policy "favoris : ajout des siens" on public.favorites
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "favoris : suppression des siens" on public.favorites
  for delete to authenticated using (user_id = (select auth.uid()));

-- saved_searches
create policy "recherches : lecture des siennes" on public.saved_searches
  for select to authenticated using (user_id = (select auth.uid()));
create policy "recherches : ajout des siennes" on public.saved_searches
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "recherches : suppression des siennes" on public.saved_searches
  for delete to authenticated using (user_id = (select auth.uid()));

-- inquiries
create policy "demandes : envoi par tous" on public.inquiries
  for insert to anon, authenticated with check (true);
create policy "demandes : lecture destinataire, expéditeur ou admin" on public.inquiries
  for select to authenticated
  using (owner_id = (select auth.uid()) or sender_id = (select auth.uid()) or public.is_admin());
create policy "demandes : statut par le destinataire" on public.inquiries
  for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "demandes : suppression par le destinataire" on public.inquiries
  for delete to authenticated using (owner_id = (select auth.uid()) or public.is_admin());

-- reports
create policy "signalements : envoi par un utilisateur connecté" on public.reports
  for insert to authenticated with check (public.is_active_user());
create policy "signalements : lecture des siens ou admin" on public.reports
  for select to authenticated using (reporter_id = (select auth.uid()) or public.is_admin());
create policy "signalements : traitement par admin" on public.reports
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- listing_daily_views
create policy "vues : lecture par le propriétaire ou admin" on public.listing_daily_views
  for select to authenticated
  using (public.is_admin() or exists (select 1 from public.listings l
                 where l.id = listing_id and l.owner_id = (select auth.uid())));

-- Droits sur les fonctions
revoke execute on function public.admin_platform_stats() from public, anon;
revoke execute on function public.admin_list_users() from public, anon;
grant execute on function public.record_listing_view(uuid) to anon, authenticated;
grant execute on function public.listing_favorite_counts(uuid[]) to authenticated;
grant execute on function public.admin_platform_stats() to authenticated;
grant execute on function public.admin_list_users() to authenticated;

-- ---------------------------------------------------------------------------
-- Stockage des photographies
-- Chemin imposé : {user_id}/{listing_id}/{fichier}
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-photos', 'listing-photos', true, 8388608,
        array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do nothing;

create policy "photos stockage : lecture publique" on storage.objects
  for select to anon, authenticated using (bucket_id = 'listing-photos');
create policy "photos stockage : envoi dans son dossier" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'listing-photos'
              and (storage.foldername(name))[1] = (select auth.uid())::text
              and public.is_active_user());
create policy "photos stockage : suppression dans son dossier" on storage.objects
  for delete to authenticated
  using (bucket_id = 'listing-photos'
         and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_admin()));
