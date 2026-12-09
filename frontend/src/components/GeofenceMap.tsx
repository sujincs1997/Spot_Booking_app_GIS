import L from 'leaflet';
import { useEffect, useRef } from 'react';

interface GeofenceMapProps {
  templeLat: number;
  templeLng: number;
  templeName: string;
  geofenceRadius: number;
  userLat?: number | null;
  userLng?: number | null;
  userAccuracy?: number | null;
  insideGeofence?: boolean | null;
  distanceMeters?: number | null;
  heightClass?: string;
  editable?: boolean;
  onSelectCoordinates?: (lat: number, lng: number) => void;
}

export function GeofenceMap({
  templeLat,
  templeLng,
  templeName,
  geofenceRadius,
  userLat,
  userLng,
  userAccuracy,
  insideGeofence,
  distanceMeters,
  heightClass = 'h-80',
  editable = false,
  onSelectCoordinates,
}: GeofenceMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [templeLat, templeLng],
      zoom: 16,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handler = (e: L.LeafletMouseEvent) => {
      if (editable && onSelectCoordinates) {
        onSelectCoordinates(
          Number(e.latlng.lat.toFixed(6)),
          Number(e.latlng.lng.toFixed(6)),
        );
      }
    };

    map.on('click', handler);
    return () => {
      map.off('click', handler);
    };
  }, [editable, onSelectCoordinates]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const fenceColor =
      insideGeofence === true ? '#15803D' : insideGeofence === false ? '#B91C1C' : '#D97706';

    // Geofence circle
    const fenceCircle = L.circle([templeLat, templeLng], {
      radius: geofenceRadius,
      color: fenceColor,
      weight: 2.5,
      fillColor: fenceColor,
      fillOpacity: 0.14,
      dashArray: insideGeofence === false ? '6 6' : undefined,
    }).addTo(group);

    // Temple marker icon (custom SVG divIcon to avoid broken Vite image paths)
    const templeIcon = L.divIcon({
      className: '',
      html: `<div style="width:34px;height:34px;border-radius:50%;background:#6B1D2F;border:3px solid #FFFDF8;box-shadow:0 3px 10px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;color:#FBBF24;font-weight:bold;font-size:15px;">ॐ</div>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17],
    });

    L.marker([templeLat, templeLng], { icon: templeIcon })
      .bindPopup(
        `<strong>${templeName}</strong><br/>Geofence Radius: ${geofenceRadius}m`,
      )
      .addTo(group);

    if (typeof userLat === 'number' && typeof userLng === 'number') {
      if (typeof userAccuracy === 'number' && userAccuracy > 0) {
        L.circle([userLat, userLng], {
          radius: userAccuracy,
          color: '#2563EB',
          weight: 1,
          fillColor: '#3B82F6',
          fillOpacity: 0.12,
        }).addTo(group);
      }

      const userIcon = L.divIcon({
        className: '',
        html: `<div style="width:20px;height:20px;border-radius:50%;background:#2563EB;border:3px solid #FFFFFF;box-shadow:0 2px 8px rgba(37,99,235,0.6);"></div>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      });

      const userMarker = L.marker([userLat, userLng], { icon: userIcon }).addTo(group);
      const distText =
        typeof distanceMeters === 'number' ? `${Math.round(distanceMeters)}m from temple` : 'Your GPS Location';
      userMarker.bindPopup(`<strong>Your Location</strong><br/>${distText}`);

      const line = L.polyline(
        [
          [userLat, userLng],
          [templeLat, templeLng],
        ],
        {
          color: fenceColor,
          weight: 2.5,
          dashArray: '8 6',
        },
      ).addTo(group);

      if (typeof distanceMeters === 'number') {
        line.bindTooltip(`${Math.round(distanceMeters)}m`, {
          permanent: true,
          direction: 'center',
          className: 'bg-white text-xs font-bold px-1.5 py-0.5 rounded shadow border',
        });
      }

      const bounds = fenceCircle.getBounds().extend([userLat, userLng]);
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 17 });
    } else {
      map.fitBounds(fenceCircle.getBounds(), { padding: [24, 24], maxZoom: 16 });
    }
  }, [
    templeLat,
    templeLng,
    templeName,
    geofenceRadius,
    userLat,
    userLng,
    userAccuracy,
    insideGeofence,
    distanceMeters,
  ]);

  return (
    <div className="relative rounded-2xl overflow-hidden border border-[#E7D8BE] shadow-sm bg-[#F7EFE0]">
      <div ref={containerRef} className={`w-full ${heightClass}`} />
      {editable && (
        <div className="absolute bottom-3 left-3 z-[400] bg-white/95 backdrop-blur px-3 py-1.5 rounded-lg border border-[#D4B98C] text-xs font-medium text-[#4A121F] shadow">
          Click anywhere on the map to update temple coordinates
        </div>
      )}
    </div>
  );
}
