import React, { useEffect, useState, useCallback } from 'react';
import {
  MapPin,
  Navigation,
  ShieldCheck,
  Car,
  Siren,
  ExternalLink,
  RefreshCw,
  ArrowLeft,
  Radio,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import MapVisual from './MapVisual';
import { supabase } from '../services/supabase';
import { ZIPPY_LOGO_URL } from '../services/branding';

interface LiveTrackViewProps {
  rideId: string;
  onExit: () => void;
}

interface PublicRideTracking {
  ride_id: string;
  status: string;
  pickup_label: string;
  destination_label: string;
  pickup_lat: number | null;
  pickup_lng: number | null;
  dest_lat: number | null;
  dest_lng: number | null;
  driver_lat: number | null;
  driver_lng: number | null;
  driver_name: string | null;
  car_model: string | null;
  car_plate: string | null;
  car_color: string | null;
  taxi_number: string | null;
  sos_active: boolean;
  updated_at: string | null;
}

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  REQUESTING: { label: 'Buscando conductor', color: 'bg-yellow-500 text-black' },
  ACCEPTED: { label: 'Conductor en camino', color: 'bg-black text-[#F5B901]' },
  ARRIVED: { label: 'Conductor en punto de recogida', color: 'bg-green-600 text-white' },
  PASSENGER_READY: { label: 'Pasajero abordando', color: 'bg-green-600 text-white' },
  IN_PROGRESS: { label: 'Viaje en curso', color: 'bg-green-600 text-white' },
  PAYMENT_PENDING: { label: 'Llegó a destino', color: 'bg-black text-[#F5B901]' },
  COMPLETED: { label: 'Viaje finalizado', color: 'bg-gray-800 text-white' },
  RATING: { label: 'Viaje finalizado', color: 'bg-gray-800 text-white' },
  ARCHIVED: { label: 'Viaje finalizado', color: 'bg-gray-800 text-white' },
  CANCELLED: { label: 'Viaje cancelado', color: 'bg-red-600 text-white' },
};

const LiveTrackView: React.FC<LiveTrackViewProps> = ({ rideId, onExit }) => {
  const [tracking, setTracking] = useState<PublicRideTracking | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<Date | null>(null);

  const fetchTracking = useCallback(async () => {
    try {
      const { data, error } = await supabase.rpc('get_public_ride_tracking', {
        p_ride_id: rideId,
      });

      if (error) {
        // Respaldo si el usuario tiene sesión activa y aún no se ha ejecutado el SQL sección 10
        const { data: rideRow, error: rideErr } = await supabase
          .from('rides')
          .select('*')
          .eq('id', rideId)
          .maybeSingle();

        if (rideErr || !rideRow) {
          setErrorMsg('No se encontró el viaje o el enlace de seguimiento expiró.');
          setLoading(false);
          return;
        }

        let driverInfo: {
          full_name?: string;
          car_model?: string;
          car_plate?: string;
          car_color?: string;
          taxi_number?: string;
        } | null = null;
        if (rideRow.driver_id) {
          const { data: prof } = await supabase
            .from('profiles')
            .select('full_name, car_model, car_plate, car_color, taxi_number')
            .eq('id', rideRow.driver_id)
            .maybeSingle();
          driverInfo = prof;
        }

        setTracking({
          ride_id: rideRow.id,
          status: rideRow.status,
          pickup_label: rideRow.pickup_label || 'Origen',
          destination_label: rideRow.destination_label || 'Destino',
          pickup_lat: rideRow.pickup_lat ?? null,
          pickup_lng: rideRow.pickup_lng ?? null,
          dest_lat: rideRow.dest_lat ?? null,
          dest_lng: rideRow.dest_lng ?? null,
          driver_lat: rideRow.driver_lat ?? null,
          driver_lng: rideRow.driver_lng ?? null,
          driver_name: driverInfo?.full_name || 'Conductor Zippy',
          car_model: driverInfo?.car_model || null,
          car_plate: driverInfo?.car_plate || null,
          car_color: driverInfo?.car_color || null,
          taxi_number: driverInfo?.taxi_number || null,
          sos_active: Boolean(rideRow.sos_active),
          updated_at: rideRow.created_at || null,
        });
        setErrorMsg(null);
        setLastSync(new Date());
        setLoading(false);
        return;
      }

      const row = Array.isArray(data) ? data[0] : data;
      if (!row) {
        setErrorMsg('No se encontró este viaje o el enlace ya no está activo.');
      } else {
        setTracking(row as PublicRideTracking);
        setErrorMsg(null);
        setLastSync(new Date());
      }
    } catch {
      setErrorMsg('Error de conexión al consultar la ubicación en tiempo real.');
    } finally {
      setLoading(false);
    }
  }, [rideId]);

  useEffect(() => {
    fetchTracking();
    const interval = setInterval(fetchTracking, 4000);

    const channel = supabase
      .channel(`sigueme-live-${rideId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'rides', filter: `id=eq.${rideId}` },
        () => {
          fetchTracking();
        }
      )
      .subscribe();

    return () => {
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [fetchTracking, rideId]);

  const driverCoords: [number, number] | undefined =
    tracking?.driver_lat && tracking?.driver_lng
      ? [tracking.driver_lat, tracking.driver_lng]
      : undefined;

  const pickupCoords: [number, number] | undefined =
    tracking?.pickup_lat && tracking?.pickup_lng
      ? [tracking.pickup_lat, tracking.pickup_lng]
      : undefined;

  const destCoords: [number, number] | undefined =
    tracking?.dest_lat && tracking?.dest_lng
      ? [tracking.dest_lat, tracking.dest_lng]
      : undefined;

  const focusCoords = driverCoords || pickupCoords;
  const routeStart = driverCoords || pickupCoords;
  const routeEnd =
    tracking?.status === 'IN_PROGRESS' ? destCoords : pickupCoords || destCoords;

  const statusMeta =
    STATUS_LABELS[tracking?.status || ''] || {
      label: tracking?.status || 'En seguimiento',
      color: 'bg-black text-[#F5B901]',
    };

  const isEnded =
    tracking?.status === 'COMPLETED' ||
    tracking?.status === 'RATING' ||
    tracking?.status === 'ARCHIVED' ||
    tracking?.status === 'CANCELLED';

  return (
    <div className="relative w-full h-screen h-[100dvh] bg-black flex flex-col overflow-hidden font-sans">
      {/* Live Map Background */}
      <MapVisual
        status={tracking?.status || 'IN_PROGRESS'}
        userLocation={pickupCoords || focusCoords}
        driverLocation={driverCoords}
        routeStart={routeStart}
        routeEnd={routeEnd}
      />

      {/* Top Header */}
      <div className="absolute top-0 left-0 right-0 z-20 p-4 flex items-center justify-between bg-gradient-to-b from-black/85 via-black/50 to-transparent">
        <div className="flex items-center gap-3">
          <img
            src={ZIPPY_LOGO_URL}
            alt="Zippy Taxi"
            className="h-10 w-auto object-contain"
          />
          <div>
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F5B901] text-black text-[10px] font-black uppercase tracking-wider">
                <Radio size={11} className={!isEnded ? 'animate-pulse' : ''} /> SÍGUEME EN VIVO
              </span>
            </div>
            {lastSync && (
              <p className="text-[10px] text-white/80 font-bold mt-0.5">
                Actualizado {lastSync.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchTracking}
            title="Actualizar ubicación"
            className="p-2.5 bg-white/90 text-black rounded-xl shadow-lg active:scale-95 transition-transform"
          >
            <RefreshCw size={18} />
          </button>
          <button
            type="button"
            onClick={onExit}
            title="Ir a Zippy Taxi"
            className="px-3 py-2.5 bg-black/80 text-white border border-white/20 rounded-xl text-xs font-black uppercase flex items-center gap-1.5 shadow-lg"
          >
            <ArrowLeft size={16} /> App
          </button>
        </div>
      </div>

      {/* SOS Banner if active */}
      {tracking?.sos_active && (
        <div className="absolute top-20 inset-x-4 z-30 bg-red-600 text-white p-3.5 rounded-2xl shadow-2xl flex items-center gap-3 animate-pulse border-2 border-white">
          <Siren size={24} className="shrink-0" />
          <div className="text-xs font-black uppercase">
            ¡ALERTA S.O.S. ACTIVADA POR EL PASAJERO! Contacta al 911 o al centro de monitoreo.
          </div>
        </div>
      )}

      {/* Bottom Live Info Sheet */}
      <div className="absolute inset-x-0 bottom-0 z-20 p-4">
        <div className="bg-white rounded-[32px] p-5 shadow-2xl border-t-4 border-[#F5B901] max-w-lg mx-auto">
          {loading ? (
            <div className="py-6 text-center">
              <RefreshCw className="animate-spin mx-auto text-[#F5B901] mb-2" size={28} />
              <p className="text-xs font-black uppercase text-gray-500">Conectando con GPS en tiempo real...</p>
            </div>
          ) : errorMsg || !tracking ? (
            <div className="py-4 text-center space-y-3">
              <AlertCircle size={36} className="text-red-500 mx-auto" />
              <p className="text-sm font-black text-black">{errorMsg || 'Viaje no disponible'}</p>
              <button
                type="button"
                onClick={onExit}
                className="px-6 py-3 rounded-2xl bg-black text-[#F5B901] text-xs font-black uppercase"
              >
                Abrir Zippy Taxi
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${statusMeta.color}`}>
                  {statusMeta.label}
                </span>
                {isEnded ? (
                  <span className="flex items-center gap-1 text-[10px] font-black text-green-600 uppercase">
                    <CheckCircle2 size={14} /> Trayecto Cerrado
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-[10px] font-black text-black uppercase">
                    <ShieldCheck size={14} /> Monitoreo Activo
                  </span>
                )}
              </div>

              {/* Driver & Vehicle */}
              <div className="bg-gray-50 p-3.5 rounded-2xl border border-gray-100 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-black text-[#F5B901] flex items-center justify-center shrink-0">
                    <Car size={22} />
                  </div>
                  <div className="min-w-0">
                    <p className="font-black text-sm text-black truncate">
                      {tracking.driver_name || 'Conductor Asignado'}
                    </p>
                    <p className="text-[11px] font-bold text-gray-500 truncate">
                      {tracking.car_model || 'Unidad Zippy'}
                      {tracking.car_color ? ` • ${tracking.car_color}` : ''}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="block bg-white border border-gray-200 px-2.5 py-1 rounded-lg font-mono font-black text-xs text-black">
                    {tracking.car_plate || '---'}
                  </span>
                  {tracking.taxi_number && (
                    <span className="text-[9px] font-black text-gray-400 uppercase">
                      Econ. {tracking.taxi_number}
                    </span>
                  )}
                </div>
              </div>

              {/* Route */}
              <div className="space-y-2 text-xs">
                <div className="flex items-start gap-2.5">
                  <MapPin size={15} className="text-green-600 shrink-0 mt-0.5" />
                  <p className="font-bold text-gray-600 line-clamp-1">{tracking.pickup_label}</p>
                </div>
                <div className="flex items-start gap-2.5">
                  <Navigation size={15} className="text-red-500 shrink-0 mt-0.5" />
                  <p className="font-black text-black line-clamp-1">{tracking.destination_label}</p>
                </div>
              </div>

              {/* Open in Google Maps */}
              {focusCoords && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${focusCoords[0]},${focusCoords[1]}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3 rounded-2xl bg-[#F5B901] text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg hover:bg-black hover:text-[#F5B901] transition-colors"
                >
                  Ver posición en Google Maps <ExternalLink size={14} />
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default LiveTrackView;
