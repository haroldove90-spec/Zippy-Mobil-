
-- 1. HABILITAR RLS (Seguridad a nivel de fila)
ALTER TABLE public.rides ENABLE ROW LEVEL SECURITY;

-- 2. POLÍTICAS DE ACCESO (Eliminar antiguas y recrear para asegurar permisos)

-- Lectura: Todos los autenticados pueden ver viajes (necesario para negociación)
DROP POLICY IF EXISTS "Enable read access for all users" ON public.rides;
CREATE POLICY "Enable read access for all users" ON public.rides
FOR SELECT
USING (auth.role() = 'authenticated');

-- Inserción: Solo el pasajero puede crear su viaje
DROP POLICY IF EXISTS "Enable insert for authenticated users only" ON public.rides;
CREATE POLICY "Enable insert for authenticated users only" ON public.rides
FOR INSERT
WITH CHECK (auth.uid() = passenger_id);

-- Actualización: CRÍTICO - Conductores deben poder actualizar (aceptar, llegar, finalizar)
DROP POLICY IF EXISTS "Enable update for all users" ON public.rides;
CREATE POLICY "Enable update for all users" ON public.rides
FOR UPDATE
USING (auth.role() = 'authenticated');

-- 3. COLUMNAS EXTENDIDAS PARA CICLO COMPLETO DE VIAJE (Idempotente)
ALTER TABLE public.rides
  ADD COLUMN IF NOT EXISTS pin_code TEXT,
  ADD COLUMN IF NOT EXISTS vehicle_category TEXT DEFAULT 'ECONOMICO',
  ADD COLUMN IF NOT EXISTS distance_km NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS estimated_minutes INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS base_fare NUMERIC DEFAULT 35,
  ADD COLUMN IF NOT EXISTS distance_fare NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS time_fare NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS arrived_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS rating_tags TEXT[],
  ADD COLUMN IF NOT EXISTS driver_rating_for_passenger NUMERIC,
  ADD COLUMN IF NOT EXISTS payment_confirmed_by_driver BOOLEAN DEFAULT FALSE;

-- 4. COLUMNAS EXTENDIDAS EN PROFILES Y DRIVER_APPLICATIONS
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS full_name TEXT,
  ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'PASSENGER',
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'offline',
  ADD COLUMN IF NOT EXISTS verification_status TEXT DEFAULT 'unverified',
  ADD COLUMN IF NOT EXISTS service_type TEXT,
  ADD COLUMN IF NOT EXISTS taxi_number TEXT,
  ADD COLUMN IF NOT EXISTS car_model TEXT,
  ADD COLUMN IF NOT EXISTS car_plate TEXT,
  ADD COLUMN IF NOT EXISTS car_color TEXT,
  ADD COLUMN IF NOT EXISTS is_suspended BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS debt_amount NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS wallet_balance NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS trusted_contacts JSONB DEFAULT '[]'::jsonb;

ALTER TABLE public.driver_applications
  ADD COLUMN IF NOT EXISTS circulation_card_url TEXT,
  ADD COLUMN IF NOT EXISTS insurance_policy_url TEXT,
  ADD COLUMN IF NOT EXISTS background_check_url TEXT,
  ADD COLUMN IF NOT EXISTS license_expiry DATE,
  ADD COLUMN IF NOT EXISTS insurance_expiry DATE;

-- 5. TABLAS OPERATIVAS DE ADMINISTRACIÓN (Tarifas, Geocercas, Soporte)
CREATE TABLE IF NOT EXISTS public.app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.geofences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  center_lat DOUBLE PRECISION NOT NULL,
  center_lng DOUBLE PRECISION NOT NULL,
  radius_km NUMERIC NOT NULL DEFAULT 3,
  surcharge_percent NUMERIC NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID,
  user_name TEXT,
  ride_id UUID,
  category TEXT NOT NULL DEFAULT 'soporte',
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  refund_amount NUMERIC DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Función auxiliar segura para verificar rol ADMIN autenticado
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'ADMIN'
      AND COALESCE(is_suspended, FALSE) = FALSE
  );
$$;

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.geofences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read settings" ON public.app_settings;
CREATE POLICY "Allow read settings" ON public.app_settings
  FOR SELECT USING (true);
DROP POLICY IF EXISTS "Allow write settings" ON public.app_settings;
CREATE POLICY "Allow write settings" ON public.app_settings
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Allow read geofences" ON public.geofences;
CREATE POLICY "Allow read geofences" ON public.geofences
  FOR SELECT USING (true);
DROP POLICY IF EXISTS "Allow write geofences" ON public.geofences;
CREATE POLICY "Allow write geofences" ON public.geofences
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Allow read tickets" ON public.support_tickets;
CREATE POLICY "Allow read tickets" ON public.support_tickets
  FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
DROP POLICY IF EXISTS "Allow create tickets" ON public.support_tickets;
CREATE POLICY "Allow create tickets" ON public.support_tickets
  FOR INSERT WITH CHECK (auth.role() = 'authenticated' AND (user_id IS NULL OR auth.uid() = user_id));
DROP POLICY IF EXISTS "Allow write tickets" ON public.support_tickets;
CREATE POLICY "Allow write tickets" ON public.support_tickets
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "Allow delete tickets" ON public.support_tickets;
CREATE POLICY "Allow delete tickets" ON public.support_tickets
  FOR DELETE USING (public.is_admin());

-- 6. CORRECCIÓN REALTIME (Bloque seguro para evitar error 42710)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'rides'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.rides;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'messages'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'profiles'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
    END IF;
END $$;

-- 7. CREDENCIALES DE ADMINISTRADOR (Hash bcrypt seguro, sin contraseñas en texto plano)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Tabla privada de administradores (bloqueada para lectura/escritura directa desde clientes)
CREATE TABLE IF NOT EXISTS public.admin_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL DEFAULT 'Administrador',
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'ADMIN',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_users FROM anon, authenticated;

-- Registro idempotente del administrador: admin_1
INSERT INTO public.admin_users (username, email, full_name, password_hash, role, is_active)
VALUES (
  'admin_1',
  'admin_1@zippy.admin',
  'Administrador Principal',
  '$2a$10$TwxqGWNNyUcQAhTrE9US8O8JH.BsRYqBG8.hx7K8uv04.3Dy6ob5q',
  'ADMIN',
  TRUE
)
ON CONFLICT (username) DO UPDATE
SET email = EXCLUDED.email,
    password_hash = EXCLUDED.password_hash,
    role = 'ADMIN',
    is_active = TRUE,
    updated_at = NOW();

-- Función RPC segura para validar acceso de administrador en servidor
CREATE OR REPLACE FUNCTION public.verify_admin_login(p_username TEXT, p_password TEXT)
RETURNS TABLE (
  id UUID,
  username TEXT,
  full_name TEXT,
  role TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  RETURN QUERY
  SELECT au.id, au.username, au.full_name, au.role
  FROM public.admin_users au
  WHERE (LOWER(au.username) = LOWER(TRIM(p_username)) OR LOWER(au.email) = LOWER(TRIM(p_username)))
    AND au.is_active = TRUE
    AND crypt(p_password, au.password_hash) = au.password_hash
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.verify_admin_login(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_admin_login(TEXT, TEXT) TO anon, authenticated;

-- Sincronizar admin_1 en Supabase Auth (auth.users + auth.identities + public.profiles)
-- Esto permite iniciar sesión con JWT real de Supabase y cumplir todas las políticas RLS.
DO $$
DECLARE
  v_admin_id UUID;
  v_admin_email CONSTANT TEXT := 'admin_1@zippy.admin';
  v_password_hash CONSTANT TEXT := '$2a$10$TwxqGWNNyUcQAhTrE9US8O8JH.BsRYqBG8.hx7K8uv04.3Dy6ob5q';
BEGIN
  SELECT id INTO v_admin_id FROM auth.users WHERE email = v_admin_email LIMIT 1;

  IF v_admin_id IS NULL THEN
    v_admin_id := gen_random_uuid();

    INSERT INTO auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at,
      confirmation_token,
      email_change,
      email_change_token_new,
      recovery_token
    )
    VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_admin_id,
      'authenticated',
      'authenticated',
      v_admin_email,
      v_password_hash,
      NOW(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Administrador Principal","username":"admin_1","role":"ADMIN"}'::jsonb,
      NOW(),
      NOW(),
      '',
      '',
      '',
      ''
    );

    INSERT INTO auth.identities (
      id,
      user_id,
      provider_id,
      identity_data,
      provider,
      last_sign_in_at,
      created_at,
      updated_at
    )
    VALUES (
      gen_random_uuid(),
      v_admin_id,
      v_admin_id::text,
      jsonb_build_object(
        'sub', v_admin_id::text,
        'email', v_admin_email,
        'email_verified', true,
        'phone_verified', false
      ),
      'email',
      NOW(),
      NOW(),
      NOW()
    )
    ON CONFLICT DO NOTHING;
  ELSE
    UPDATE auth.users
    SET encrypted_password = v_password_hash,
        email_confirmed_at = COALESCE(email_confirmed_at, NOW()),
        raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) || '{"username":"admin_1","role":"ADMIN"}'::jsonb,
        updated_at = NOW()
    WHERE id = v_admin_id;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (v_admin_id, v_admin_email, 'Administrador Principal', 'ADMIN')
  ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email,
      role = 'ADMIN',
      full_name = COALESCE(public.profiles.full_name, EXCLUDED.full_name);
END $$;

-- 8. CREDENCIALES OPERATIVAS (Pasajero, Conductor y Proveedor con hash bcrypt único)
DO $$
DECLARE
  v_user_id UUID;
  v_rec RECORD;
BEGIN
  FOR v_rec IN
    SELECT *
    FROM (
      VALUES
        (
          'pasejero_1',
          'pasejero_1@zippy.app',
          'Pasajero 1',
          'PASSENGER',
          '$2a$10$bwNmbTUxue8JDhp.SVE0c.5iYC9gIF45/8UMnHSx0JcDRYbU5HoQi',
          'unverified',
          NULL::TEXT,
          NULL::TEXT,
          NULL::TEXT,
          NULL::TEXT,
          NULL::TEXT
        ),
        (
          'conductor_1',
          'conductor_1@zippy.app',
          'Conductor 1',
          'DRIVER',
          '$2a$10$hXxpOf2aFHeM.L.dziUKvOBss1f7U4rpvo2wC/5KAFyYePxv4xpoy',
          'verified',
          NULL::TEXT,
          'Z-101',
          'Nissan Versa',
          'ZPY-101',
          'Blanco'
        ),
        (
          'proveedor_1',
          'proveedor_1@zippy.app',
          'Proveedor 1',
          'PROVIDER',
          '$2a$10$TPW9cdobkZVWtYdfrhwPq.pHWfZAay.fyb7jydNeVgs4mJ9uVPbLa',
          'verified',
          'GRUA',
          NULL::TEXT,
          NULL::TEXT,
          NULL::TEXT,
          NULL::TEXT
        )
    ) AS t(
      username,
      email,
      full_name,
      role,
      password_hash,
      verification_status,
      service_type,
      taxi_number,
      car_model,
      car_plate,
      car_color
    )
  LOOP
    SELECT id INTO v_user_id FROM auth.users WHERE email = v_rec.email LIMIT 1;

    IF v_user_id IS NULL THEN
      v_user_id := gen_random_uuid();

      INSERT INTO auth.users (
        instance_id,
        id,
        aud,
        role,
        email,
        encrypted_password,
        email_confirmed_at,
        raw_app_meta_data,
        raw_user_meta_data,
        created_at,
        updated_at,
        confirmation_token,
        email_change,
        email_change_token_new,
        recovery_token
      )
      VALUES (
        '00000000-0000-0000-0000-000000000000',
        v_user_id,
        'authenticated',
        'authenticated',
        v_rec.email,
        v_rec.password_hash,
        NOW(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        jsonb_build_object(
          'full_name', v_rec.full_name,
          'username', v_rec.username,
          'role', v_rec.role
        ),
        NOW(),
        NOW(),
        '',
        '',
        '',
        ''
      );

      INSERT INTO auth.identities (
        id,
        user_id,
        provider_id,
        identity_data,
        provider,
        last_sign_in_at,
        created_at,
        updated_at
      )
      VALUES (
        gen_random_uuid(),
        v_user_id,
        v_user_id::text,
        jsonb_build_object(
          'sub', v_user_id::text,
          'email', v_rec.email,
          'email_verified', true,
          'phone_verified', false
        ),
        'email',
        NOW(),
        NOW(),
        NOW()
      )
      ON CONFLICT DO NOTHING;
    ELSE
      UPDATE auth.users
      SET encrypted_password = v_rec.password_hash,
          email_confirmed_at = COALESCE(email_confirmed_at, NOW()),
          raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object(
            'full_name', v_rec.full_name,
            'username', v_rec.username,
            'role', v_rec.role
          ),
          updated_at = NOW()
      WHERE id = v_user_id;
    END IF;

    INSERT INTO public.profiles (
      id,
      email,
      full_name,
      role,
      status,
      verification_status,
      service_type,
      taxi_number,
      car_model,
      car_plate,
      car_color,
      is_suspended
    )
    VALUES (
      v_user_id,
      v_rec.email,
      v_rec.full_name,
      v_rec.role,
      'offline',
      v_rec.verification_status,
      v_rec.service_type,
      v_rec.taxi_number,
      v_rec.car_model,
      v_rec.car_plate,
      v_rec.car_color,
      FALSE
    )
    ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        role = EXCLUDED.role,
        full_name = COALESCE(public.profiles.full_name, EXCLUDED.full_name),
        verification_status = EXCLUDED.verification_status,
        service_type = COALESCE(public.profiles.service_type, EXCLUDED.service_type),
        taxi_number = COALESCE(public.profiles.taxi_number, EXCLUDED.taxi_number),
        car_model = COALESCE(public.profiles.car_model, EXCLUDED.car_model),
        car_plate = COALESCE(public.profiles.car_plate, EXCLUDED.car_plate),
        car_color = COALESCE(public.profiles.car_color, EXCLUDED.car_color),
        is_suspended = FALSE;
  END LOOP;
END $$;

-- 9. SINCRONIZACIÓN REALTIME Y RLS ENTRE TODOS LOS MÓDULOS (Pasajero, Conductor, Proveedor y Admin)
ALTER TABLE public.ride_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.provider_requests ENABLE ROW LEVEL SECURITY;

-- Políticas de ride_offers (negociación Pasajero <-> Conductor)
DROP POLICY IF EXISTS "Enable read ride_offers for authenticated" ON public.ride_offers;
CREATE POLICY "Enable read ride_offers for authenticated" ON public.ride_offers
  FOR SELECT USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Enable insert ride_offers for driver" ON public.ride_offers;
CREATE POLICY "Enable insert ride_offers for driver" ON public.ride_offers
  FOR INSERT WITH CHECK (auth.uid() = driver_id);

DROP POLICY IF EXISTS "Enable update ride_offers for driver or admin" ON public.ride_offers;
CREATE POLICY "Enable update ride_offers for driver or admin" ON public.ride_offers
  FOR UPDATE USING (auth.uid() = driver_id OR public.is_admin())
  WITH CHECK (auth.uid() = driver_id OR public.is_admin());

-- Políticas de provider_requests (auxilio vial Pasajero <-> Proveedor)
DROP POLICY IF EXISTS "Enable read provider_requests for authenticated" ON public.provider_requests;
CREATE POLICY "Enable read provider_requests for authenticated" ON public.provider_requests
  FOR SELECT USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Enable insert provider_requests for authenticated" ON public.provider_requests;
CREATE POLICY "Enable insert provider_requests for authenticated" ON public.provider_requests
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Enable update provider_requests for provider or admin" ON public.provider_requests;
CREATE POLICY "Enable update provider_requests for provider or admin" ON public.provider_requests
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid()
        AND role IN ('PROVIDER', 'ADMIN')
        AND COALESCE(is_suspended, FALSE) = FALSE
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid()
        AND role IN ('PROVIDER', 'ADMIN')
        AND COALESCE(is_suspended, FALSE) = FALSE
    )
  );

-- Publicación Realtime completa para los 4 módulos (idempotente)
DO $$
DECLARE
  v_tbl TEXT;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY['rides', 'ride_offers', 'messages', 'profiles', 'provider_requests', 'driver_applications', 'support_tickets']
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = v_tbl
    ) AND NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = v_tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_tbl);
    END IF;
  END LOOP;
END $$;

-- 10. FUNCIONES SEGURAS: "SÍGUEME" EN TIEMPO REAL Y ALTA DE PROVEEDORES SOLO POR ADMINISTRADOR

-- 10A. Lectura pública de solo-rastreo para enlace "SÍGUEME" (?track=<ride_id>)
CREATE OR REPLACE FUNCTION public.get_public_ride_tracking(p_ride_id UUID)
RETURNS TABLE (
  ride_id UUID,
  status TEXT,
  pickup_label TEXT,
  destination_label TEXT,
  pickup_lat DOUBLE PRECISION,
  pickup_lng DOUBLE PRECISION,
  dest_lat DOUBLE PRECISION,
  dest_lng DOUBLE PRECISION,
  driver_lat DOUBLE PRECISION,
  driver_lng DOUBLE PRECISION,
  driver_name TEXT,
  car_model TEXT,
  car_plate TEXT,
  car_color TEXT,
  taxi_number TEXT,
  sos_active BOOLEAN,
  updated_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    r.id AS ride_id,
    r.status::TEXT,
    r.pickup_label,
    r.destination_label,
    r.pickup_lat,
    r.pickup_lng,
    r.dest_lat,
    r.dest_lng,
    COALESCE(r.driver_lat, p.lat) AS driver_lat,
    COALESCE(r.driver_lng, p.lng) AS driver_lng,
    p.full_name AS driver_name,
    p.car_model,
    p.car_plate,
    p.car_color,
    p.taxi_number,
    COALESCE(r.sos_active, FALSE) AS sos_active,
    r.created_at AS updated_at
  FROM public.rides r
  LEFT JOIN public.profiles p ON p.id = r.driver_id
  WHERE r.id = p_ride_id
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_public_ride_tracking(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_ride_tracking(UUID) TO anon, authenticated;

-- 10B. Alta exclusiva de Proveedores con Convenio por el Administrador (sin cerrar sesión del Admin)
CREATE OR REPLACE FUNCTION public.admin_create_provider(
  p_full_name TEXT,
  p_email TEXT,
  p_password TEXT,
  p_phone TEXT DEFAULT '',
  p_service_type TEXT DEFAULT 'GRUA'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_email TEXT := LOWER(TRIM(p_email));
  v_user_id UUID;
  v_hash TEXT;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Solo el Administrador puede dar de alta proveedores con convenio.';
  END IF;

  IF LENGTH(TRIM(COALESCE(p_full_name, ''))) < 2 THEN
    RAISE EXCEPTION 'El nombre de la empresa es obligatorio.';
  END IF;

  IF v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' THEN
    RAISE EXCEPTION 'Correo o usuario de acceso inválido.';
  END IF;

  IF LENGTH(COALESCE(p_password, '')) < 6 THEN
    RAISE EXCEPTION 'La contraseña debe tener al menos 6 caracteres.';
  END IF;

  IF EXISTS (SELECT 1 FROM auth.users WHERE email = v_email) THEN
    RAISE EXCEPTION 'Ya existe una cuenta registrada con ese usuario/correo.';
  END IF;

  v_user_id := gen_random_uuid();
  v_hash := crypt(p_password, gen_salt('bf', 10));

  INSERT INTO auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at,
    confirmation_token,
    email_change,
    email_change_token_new,
    recovery_token
  )
  VALUES (
    '00000000-0000-0000-0000-000000000000',
    v_user_id,
    'authenticated',
    'authenticated',
    v_email,
    v_hash,
    NOW(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object(
      'full_name', TRIM(p_full_name),
      'phone', TRIM(COALESCE(p_phone, '')),
      'role', 'PROVIDER'
    ),
    NOW(),
    NOW(),
    '',
    '',
    '',
    ''
  );

  INSERT INTO auth.identities (
    id,
    user_id,
    provider_id,
    identity_data,
    provider,
    last_sign_in_at,
    created_at,
    updated_at
  )
  VALUES (
    gen_random_uuid(),
    v_user_id,
    v_user_id::text,
    jsonb_build_object(
      'sub', v_user_id::text,
      'email', v_email,
      'email_verified', true,
      'phone_verified', false
    ),
    'email',
    NOW(),
    NOW(),
    NOW()
  )
  ON CONFLICT DO NOTHING;

  INSERT INTO public.profiles (
    id,
    email,
    full_name,
    phone,
    role,
    status,
    verification_status,
    service_type,
    is_suspended
  )
  VALUES (
    v_user_id,
    v_email,
    TRIM(p_full_name),
    TRIM(COALESCE(p_phone, '')),
    'PROVIDER',
    'offline',
    'verified',
    UPPER(COALESCE(NULLIF(TRIM(p_service_type), ''), 'GRUA')),
    FALSE
  )
  ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email,
      full_name = EXCLUDED.full_name,
      phone = EXCLUDED.phone,
      role = 'PROVIDER',
      verification_status = 'verified',
      service_type = EXCLUDED.service_type,
      is_suspended = FALSE;

  RETURN v_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_create_provider(TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_create_provider(TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;

-- =========================================================================
-- 11. GARANTÍA DE PIN DE VALIDACIÓN Y MÉTODOS DE PAGO (EFECTIVO / TARJETA / BILLETERA)
-- =========================================================================

ALTER TABLE public.rides
  ADD COLUMN IF NOT EXISTS pin_code TEXT,
  ADD COLUMN IF NOT EXISTS payment_method TEXT DEFAULT 'cash',
  ADD COLUMN IF NOT EXISTS vehicle_category TEXT DEFAULT 'ECONOMICO',
  ADD COLUMN IF NOT EXISTS distance_km NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS estimated_minutes INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS base_fare NUMERIC DEFAULT 35,
  ADD COLUMN IF NOT EXISTS distance_fare NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS time_fare NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS arrived_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS rating_tags TEXT[],
  ADD COLUMN IF NOT EXISTS driver_rating_for_passenger NUMERIC,
  ADD COLUMN IF NOT EXISTS payment_confirmed_by_driver BOOLEAN DEFAULT FALSE;

-- Eliminar cualquier restricción CHECK heredada sobre payment_method que bloquee 'card' o 'wallet'
DO $$
DECLARE
  v_con_name TEXT;
BEGIN
  FOR v_con_name IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'rides'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%payment_method%'
  LOOP
    EXECUTE format('ALTER TABLE public.rides DROP CONSTRAINT IF EXISTS %I', v_con_name);
  END LOOP;
END $$;

ALTER TABLE public.rides
  ADD CONSTRAINT rides_payment_method_valid_chk
  CHECK (payment_method IS NULL OR payment_method IN ('cash', 'card', 'wallet'));

-- =========================================================================
-- 12. PERFIL PÚBLICO DEL CONDUCTOR PARA PASAJEROS (RPC SEGURA + RLS)
-- =========================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS rating NUMERIC DEFAULT 5.0,
  ADD COLUMN IF NOT EXISTS trips_completed INTEGER DEFAULT 0;

-- Permitir que usuarios autenticados consulten perfiles de conductores activos
DROP POLICY IF EXISTS "Allow authenticated read driver profiles" ON public.profiles;
CREATE POLICY "Allow authenticated read driver profiles" ON public.profiles
  FOR SELECT
  USING (auth.uid() = id OR role = 'DRIVER' OR public.is_admin());

-- RPC segura para que el Pasajero siempre pueda visualizar la ficha completa del taxista asignado
CREATE OR REPLACE FUNCTION public.get_driver_public_profile(p_driver_id UUID)
RETURNS TABLE (
  id UUID,
  full_name TEXT,
  avatar_url TEXT,
  phone TEXT,
  rating NUMERIC,
  trips_completed INTEGER,
  car_model TEXT,
  car_plate TEXT,
  car_color TEXT,
  taxi_number TEXT,
  verification_status TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.id,
    COALESCE(p.full_name, 'Conductor Zippy') AS full_name,
    p.avatar_url,
    p.phone,
    COALESCE(p.rating, 5.0) AS rating,
    GREATEST(
      COALESCE(p.trips_completed, 0),
      (
        SELECT COUNT(*)::INTEGER
        FROM public.rides r
        WHERE r.driver_id = p.id
          AND r.status IN ('COMPLETED', 'ARCHIVED')
      )
    ) AS trips_completed,
    COALESCE(p.car_model, 'Unidad Zippy') AS car_model,
    COALESCE(p.car_plate, '---') AS car_plate,
    COALESCE(p.car_color, 'Blanco') AS car_color,
    COALESCE(p.taxi_number, '---') AS taxi_number,
    COALESCE(p.verification_status, 'verified') AS verification_status
  FROM public.profiles p
  WHERE p.id = p_driver_id
    AND auth.role() = 'authenticated'
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_driver_public_profile(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_driver_public_profile(UUID) TO authenticated;

-- Refrescar caché de esquema de PostgREST (Supabase API)
NOTIFY pgrst, 'reload schema';



