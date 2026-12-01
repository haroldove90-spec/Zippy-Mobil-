import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, Loader2 } from 'lucide-react';
import { MapEntity } from '../types';

declare var google: any;

interface MapVisualProps {
  status: string;
  userLocation?: [number, number]; // [lat, lng] Pasajero
  driverLocation?: [number, number]; // [lat, lng] Conductor
  entities?: MapEntity[];
  routeStart?: [number, number];
  routeEnd?: [number, number];
  gpsAccuracy?: number; // Nueva prop para precisión
  draggablePickup?: boolean;
  onPickupPinDragEnd?: (coords: [number, number]) => void;
}

// Icono de Auto Amarillo Zippy (SVG Path Optimizado)
const CAR_ICON_PATH =
  'M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-0.66 0-1.21 0.42-1.42 1.01L3 12v8c0 0.55 0.45 1 1 1h1c0.55 0 1-0.45 1-1v-1h12v1c0 0.55 0.45 1 1 1h1c0.55 0 1-0.45 1-1v-8l-2.08-5.99zM6.5 16c-0.83 0-1.5-0.67-1.5-1.5S5.67 13 6.5 13s1.5 0.67 1.5 1.5S7.33 16 6.5 16zM17.5 16c-0.83 0-1.5-0.67-1.5-1.5s0.67-1.5 1.5-1.5 1.5 0.67 1.5 1.5 -0.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z';

const createCarMarkerElement = (
  fillColor: string,
  strokeColor: string,
  sizePx: number
): HTMLDivElement => {
  const wrapper = document.createElement('div');
  wrapper.style.width = `${sizePx}px`;
  wrapper.style.height = `${sizePx}px`;
  wrapper.style.display = 'flex';
  wrapper.style.alignItems = 'center';
  wrapper.style.justifyContent = 'center';
  wrapper.style.transform = 'translateY(50%)';
  wrapper.style.filter = 'drop-shadow(0 3px 6px rgba(0, 0, 0, 0.35))';

  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', `${sizePx}`);
  svg.setAttribute('height', `${sizePx}`);

  const path = document.createElementNS(svgNS, 'path');
  path.setAttribute('d', CAR_ICON_PATH);
  path.setAttribute('fill', fillColor);
  path.setAttribute('stroke', strokeColor);
  path.setAttribute('stroke-width', '1.4');
  path.setAttribute('stroke-linejoin', 'round');

  svg.appendChild(path);
  wrapper.appendChild(svg);
  return wrapper;
};

const createPassengerDotElement = (draggable: boolean): HTMLDivElement => {
  const sizePx = draggable ? 22 : 18;
  const dot = document.createElement('div');
  dot.style.width = `${sizePx}px`;
  dot.style.height = `${sizePx}px`;
  dot.style.borderRadius = '9999px';
  dot.style.backgroundColor = '#005EDD';
  dot.style.border = '3px solid #FFFFFF';
  dot.style.boxShadow = '0 3px 10px rgba(0, 94, 221, 0.45)';
  dot.style.transform = 'translateY(50%)';
  dot.style.cursor = draggable ? 'grab' : 'default';
  return dot;
};

const extractCoords = (pos: any): [number, number] | null => {
  if (!pos) return null;
  const lat = typeof pos.lat === 'function' ? pos.lat() : pos.lat;
  const lng = typeof pos.lng === 'function' ? pos.lng() : pos.lng;
  if (typeof lat === 'number' && typeof lng === 'number' && !Number.isNaN(lat) && !Number.isNaN(lng)) {
    return [lat, lng];
  }
  return null;
};

const MapVisual: React.FC<MapVisualProps> = ({
  status,
  userLocation,
  driverLocation,
  entities,
  routeStart,
  routeEnd,
  gpsAccuracy = 0,
  draggablePickup = false,
  onPickupPinDragEnd,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const advancedMarkerCtorRef = useRef<any>(null);

  const userMarkerRef = useRef<any>(null);
  const driverMarkerRef = useRef<any>(null);
  const entityMarkersRef = useRef<any[]>([]);
  const accuracyCircleRef = useRef<any>(null);
  const routePolylinesRef = useRef<any[]>([]);
  const routeReqIdRef = useRef<number>(0);
  const hasCenteredRef = useRef<boolean>(false);
  const hasFittedEntitiesRef = useRef<boolean>(false);
  const dragListenerRef = useRef<any>(null);

  const [mapLoaded, setMapLoaded] = useState(false);
  const [isUserInteracting, setIsUserInteracting] = useState(false);

  const clearRoutePolylines = () => {
    routePolylinesRef.current.forEach((poly) => {
      if (poly && typeof poly.setMap === 'function') {
        poly.setMap(null);
      }
    });
    routePolylinesRef.current = [];
  };

  // 1. Inicializar Mapa con mapId (requerido para AdvancedMarkerElement) y atribución GMP
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    let cancelled = false;

    const initMap = async () => {
      if (typeof google === 'undefined' || !google.maps) {
        return;
      }

      try {
        let AdvancedMarkerElement = google.maps.marker?.AdvancedMarkerElement;
        if (!AdvancedMarkerElement && typeof google.maps.importLibrary === 'function') {
          const markerLib = await google.maps.importLibrary('marker');
          AdvancedMarkerElement = markerLib?.AdvancedMarkerElement;
        }
        if (cancelled || !mapContainerRef.current || mapInstanceRef.current) return;

        advancedMarkerCtorRef.current = AdvancedMarkerElement || null;

        const defaultCenter = { lat: 19.4326, lng: -99.1332 };
        const map = new google.maps.Map(mapContainerRef.current, {
          center: defaultCenter,
          zoom: 15,
          mapId: 'DEMO_MAP_ID',
          disableDefaultUI: true,
          zoomControl: false,
          clickableIcons: false,
          gestureHandling: 'greedy',
          internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
        });

        mapInstanceRef.current = map;
        map.addListener('dragstart', () => setIsUserInteracting(true));
        map.addListener('zoom_changed', () => setIsUserInteracting(true));

        setMapLoaded(true);
      } catch (err) {
        console.error('Error inicializando Google Maps:', err);
      }
    };

    initMap();

    return () => {
      cancelled = true;
    };
  }, []);

  // Limpieza al desmontar
  useEffect(() => {
    return () => {
      clearRoutePolylines();
      if (userMarkerRef.current) {
        userMarkerRef.current.map = null;
        userMarkerRef.current = null;
      }
      if (driverMarkerRef.current) {
        driverMarkerRef.current.map = null;
        driverMarkerRef.current = null;
      }
      entityMarkersRef.current.forEach((m) => {
        if (m) m.map = null;
      });
      entityMarkersRef.current = [];
      if (accuracyCircleRef.current) {
        accuracyCircleRef.current.setMap(null);
        accuracyCircleRef.current = null;
      }
    };
  }, []);

  // 2. Marcador del Usuario Principal (AdvancedMarkerElement) + Soporte de Pin Arrastrable
  useEffect(() => {
    if (!mapInstanceRef.current || !mapLoaded || !userLocation) return;
    const AdvancedMarkerElement =
      advancedMarkerCtorRef.current || google.maps.marker?.AdvancedMarkerElement;
    if (!AdvancedMarkerElement) return;

    const pos = { lat: userLocation[0], lng: userLocation[1] };
    const isDriverView = userLocation === driverLocation;
    const canDrag = !isDriverView && draggablePickup;

    const contentEl = isDriverView
      ? createCarMarkerElement('#F5B901', '#000000', 40)
      : createPassengerDotElement(canDrag);

    if (!userMarkerRef.current) {
      userMarkerRef.current = new AdvancedMarkerElement({
        position: pos,
        map: mapInstanceRef.current,
        content: contentEl,
        gmpDraggable: canDrag,
        zIndex: 100,
        title: canDrag ? 'Arrastra para ajustar punto de recogida' : 'Tú',
      });
    } else {
      userMarkerRef.current.position = pos;
      userMarkerRef.current.content = contentEl;
      userMarkerRef.current.gmpDraggable = canDrag;
      userMarkerRef.current.title = canDrag ? 'Arrastra para ajustar punto de recogida' : 'Tú';
      if (!userMarkerRef.current.map) {
        userMarkerRef.current.map = mapInstanceRef.current;
      }
    }

    if (dragListenerRef.current) {
      google.maps.event.removeListener(dragListenerRef.current);
      dragListenerRef.current = null;
    }

    if (canDrag && onPickupPinDragEnd && userMarkerRef.current) {
      dragListenerRef.current = userMarkerRef.current.addListener('dragend', (evt: any) => {
        const coords = extractCoords(evt?.latLng) || extractCoords(userMarkerRef.current?.position);
        if (coords) {
          onPickupPinDragEnd(coords);
        }
      });
    }

    // Círculo de Precisión
    if (!accuracyCircleRef.current) {
      accuracyCircleRef.current = new google.maps.Circle({
        strokeColor: '#005EDD',
        strokeOpacity: 0.4,
        strokeWeight: 1,
        fillColor: '#005EDD',
        fillOpacity: 0.15,
        map: mapInstanceRef.current,
        center: pos,
        radius: gpsAccuracy,
      });
    } else {
      accuracyCircleRef.current.setCenter(pos);
      accuracyCircleRef.current.setRadius(gpsAccuracy);
    }

    // Centrado Inicial
    if (!hasCenteredRef.current) {
      mapInstanceRef.current.panTo(pos);
      mapInstanceRef.current.setZoom(16);
      hasCenteredRef.current = true;
    }
  }, [
    userLocation,
    gpsAccuracy,
    mapLoaded,
    isUserInteracting,
    driverLocation,
    draggablePickup,
    onPickupPinDragEnd,
  ]);

  // 3. Marcador del "Otro" (El Taxi que ve el Pasajero con AdvancedMarkerElement)
  useEffect(() => {
    if (!mapInstanceRef.current || !mapLoaded) return;
    if (userLocation === driverLocation) return;

    const AdvancedMarkerElement =
      advancedMarkerCtorRef.current || google.maps.marker?.AdvancedMarkerElement;
    if (!AdvancedMarkerElement) return;

    if (driverLocation && driverLocation[0] !== 0) {
      const pos = { lat: driverLocation[0], lng: driverLocation[1] };

      if (!driverMarkerRef.current) {
        driverMarkerRef.current = new AdvancedMarkerElement({
          position: pos,
          map: mapInstanceRef.current,
          content: createCarMarkerElement('#F5B901', '#000000', 40),
          zIndex: 200,
          title: 'Tu Zippy',
        });
      } else {
        driverMarkerRef.current.position = pos;
        if (!driverMarkerRef.current.map) {
          driverMarkerRef.current.map = mapInstanceRef.current;
        }
      }
    } else if (driverMarkerRef.current) {
      driverMarkerRef.current.map = null;
    }
  }, [driverLocation, userLocation, mapLoaded]);

  // 3B. Renderizado de Entidades (Vista de Dios Admin y Conductores Cercanos Pasajero)
  useEffect(() => {
    if (!mapInstanceRef.current || !mapLoaded) return;

    // Limpiar marcadores previos
    entityMarkersRef.current.forEach((m) => {
      if (m) m.map = null;
    });
    entityMarkersRef.current = [];

    if (!entities || entities.length === 0) return;

    const AdvancedMarkerElement =
      advancedMarkerCtorRef.current || google.maps.marker?.AdvancedMarkerElement;
    if (!AdvancedMarkerElement) return;

    const bounds = new google.maps.LatLngBounds();
    let validCount = 0;

    entities.forEach((entity) => {
      if (!entity.lat || !entity.lng || (entity.lat === 0 && entity.lng === 0)) return;
      validCount++;
      const pos = { lat: entity.lat, lng: entity.lng };
      bounds.extend(pos);

      const isSos = entity.status === 'SOS';
      const isOnlineFree = entity.status === 'online';
      const fillColor = isSos ? '#DC2626' : isOnlineFree ? '#22C55E' : '#F5B901';
      const strokeColor = isSos ? '#FFFFFF' : '#000000';
      const sizePx = isSos ? 42 : 34;

      const marker = new AdvancedMarkerElement({
        position: pos,
        map: mapInstanceRef.current,
        title: entity.label,
        zIndex: isSos ? 300 : 150,
        gmpClickable: true,
        content: createCarMarkerElement(fillColor, strokeColor, sizePx),
      });

      const labelEl = document.createElement('div');
      labelEl.style.fontFamily = 'Inter, sans-serif';
      labelEl.style.fontSize = '12px';
      labelEl.style.fontWeight = '700';
      labelEl.style.color = '#000000';
      labelEl.style.padding = '2px 4px';
      labelEl.textContent = entity.label;

      const infoWindow = new google.maps.InfoWindow({
        content: labelEl,
      });

      marker.addListener('gmp-click', () => {
        infoWindow.open({ anchor: marker, map: mapInstanceRef.current });
      });

      entityMarkersRef.current.push(marker);
    });

    if (status === 'live_map' && validCount > 0 && !hasFittedEntitiesRef.current && !isUserInteracting) {
      if (validCount === 1) {
        mapInstanceRef.current.panTo(bounds.getCenter());
        mapInstanceRef.current.setZoom(14);
      } else {
        mapInstanceRef.current.fitBounds(bounds, { top: 80, right: 60, bottom: 80, left: 60 });
      }
      hasFittedEntitiesRef.current = true;
    }
  }, [entities, mapLoaded, status, isUserInteracting]);

  // 4. Ruta moderna con Routes Library (Route.computeRoutes) + Polyline (sin DirectionsRenderer)
  useEffect(() => {
    if (!mapInstanceRef.current || !mapLoaded || !routeStart || !routeEnd) {
      clearRoutePolylines();
      return;
    }

    const reqId = ++routeReqIdRef.current;
    const origin = { lat: routeStart[0], lng: routeStart[1] };
    const destination = { lat: routeEnd[0], lng: routeEnd[1] };

    const drawFallbackPolyline = () => {
      if (reqId !== routeReqIdRef.current || !mapInstanceRef.current) return;
      clearRoutePolylines();
      const poly = new google.maps.Polyline({
        path: [origin, destination],
        geodesic: true,
        strokeColor: '#005EDD',
        strokeWeight: 5,
        strokeOpacity: 0.85,
        map: mapInstanceRef.current,
      });
      routePolylinesRef.current = [poly];
    };

    const computeAndRenderRoute = async () => {
      try {
        if (typeof google.maps.importLibrary === 'function') {
          const routesLib = await google.maps.importLibrary('routes');
          if (reqId !== routeReqIdRef.current || !mapInstanceRef.current) return;

          if (routesLib?.Route && typeof routesLib.Route.computeRoutes === 'function') {
            const response = await routesLib.Route.computeRoutes({
              origin,
              destination,
              travelMode: 'DRIVING',
              fields: ['path'],
            });
            if (reqId !== routeReqIdRef.current || !mapInstanceRef.current) return;

            const route = response?.routes?.[0];
            if (route) {
              clearRoutePolylines();
              if (typeof route.createPolylines === 'function') {
                const polylines = route.createPolylines({
                  polylineOptions: {
                    strokeColor: '#005EDD',
                    strokeWeight: 6,
                    strokeOpacity: 0.9,
                  },
                });
                if (Array.isArray(polylines) && polylines.length > 0) {
                  polylines.forEach((p: any) => p.setMap(mapInstanceRef.current));
                  routePolylinesRef.current = polylines;
                  return;
                }
              }
              if (Array.isArray(route.path) && route.path.length > 0) {
                const poly = new google.maps.Polyline({
                  path: route.path,
                  strokeColor: '#005EDD',
                  strokeWeight: 6,
                  strokeOpacity: 0.9,
                  map: mapInstanceRef.current,
                });
                routePolylinesRef.current = [poly];
                return;
              }
            }
          }
        }
        drawFallbackPolyline();
      } catch {
        drawFallbackPolyline();
      }
    };

    computeAndRenderRoute();
  }, [routeStart, routeEnd, mapLoaded]);

  // 5. Auto-Zoom Dinámico
  useEffect(() => {
    if (!mapInstanceRef.current || !mapLoaded || isUserInteracting) return;

    const bounds = new google.maps.LatLngBounds();
    let points = 0;

    if (userLocation) {
      bounds.extend({ lat: userLocation[0], lng: userLocation[1] });
      points++;
    }

    if (
      driverLocation &&
      driverLocation[0] !== 0 &&
      (status === 'ACCEPTED' || status === 'ARRIVED' || status === 'IN_PROGRESS')
    ) {
      bounds.extend({ lat: driverLocation[0], lng: driverLocation[1] });
      points++;
    }

    if (routeEnd && (status === 'REQUESTING' || status === 'IN_PROGRESS' || status === 'ACCEPTED')) {
      bounds.extend({ lat: routeEnd[0], lng: routeEnd[1] });
      points++;
    }

    if (points > 1) {
      mapInstanceRef.current.fitBounds(bounds, {
        top: 100,
        right: 50,
        bottom: 200,
        left: 50,
      });
    }
  }, [userLocation, driverLocation, routeEnd, status, mapLoaded, isUserInteracting]);

  const handleRecenter = () => {
    setIsUserInteracting(false);
    if (mapInstanceRef.current && userLocation) {
      mapInstanceRef.current.panTo({ lat: userLocation[0], lng: userLocation[1] });
      mapInstanceRef.current.setZoom(17);
    }
  };

  return (
    <div className="absolute inset-0 w-full h-full z-0">
      <div ref={mapContainerRef} className="w-full h-full bg-gray-100" />

      {!mapLoaded && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-50 z-20">
          <div className="flex flex-col items-center">
            <Loader2 className="animate-spin text-zippy-dark w-10 h-10 mb-2" />
            <p className="text-xs font-bold text-gray-400 uppercase tracking-widest animate-pulse">
              Cargando Mapa...
            </p>
          </div>
        </div>
      )}

      {mapLoaded && userLocation && status !== 'ADMIN' && status !== 'live_map' && (
        <button
          onClick={handleRecenter}
          className="absolute right-4 bottom-32 z-[1] p-3 bg-white text-zippy-dark rounded-full shadow-xl border border-gray-200 active:scale-95 transition-transform"
          title="Mi Ubicación"
        >
          <Crosshair className="w-6 h-6" />
        </button>
      )}

      <div className="absolute bottom-0 left-0 w-full h-24 bg-gradient-to-t from-white/90 to-transparent pointer-events-none z-0"></div>
    </div>
  );
};

export default MapVisual;
