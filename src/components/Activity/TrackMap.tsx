import { useEffect, useMemo, useRef } from 'react';
import { CircleMarker, MapContainer, Polyline, TileLayer, useMap } from 'react-leaflet';
import * as L from 'leaflet';
import { splitSegments } from '../../lib/activityMetrics';
import type { TrackPoint } from '../../types/activity';

interface TrackMapProps {
    points: TrackPoint[];
    /** `live` follows the rider; `overview` fits the whole route. */
    mode: 'live' | 'overview';
    className?: string;
}

/** Keeps the viewport in sync with the track: follows the rider when live, fits the route otherwise. */
const TrackViewport = ({ points, mode }: { points: TrackPoint[]; mode: 'live' | 'overview' }) => {
    const map = useMap();
    const centeredRef = useRef(false);

    useEffect(() => {
        if (points.length === 0) return;

        if (mode === 'overview') {
            if (points.length === 1) {
                map.setView([points[0].lat, points[0].lon], 16);
                return;
            }
            const bounds = L.latLngBounds(points.map((point) => [point.lat, point.lon] as L.LatLngTuple));
            map.fitBounds(bounds, { padding: [28, 28], maxZoom: 17 });
            return;
        }

        const last = points[points.length - 1];
        const latLng = L.latLng(last.lat, last.lon);
        if (!centeredRef.current) {
            map.setView(latLng, 17);
            centeredRef.current = true;
        } else if (!map.getBounds().pad(-0.25).contains(latLng)) {
            // Only move the camera when the rider nears the edge, so the user can still pan around.
            map.panTo(latLng, { animate: true });
        }
    }, [points, mode, map]);

    return null;
};

export const TrackMap = ({ points, mode, className = '' }: TrackMapProps) => {
    const segments = useMemo(() => splitSegments(points), [points]);
    const first = points[0];
    const last = points[points.length - 1];

    // The map is absolutely positioned so it fills the wrapper whatever height the caller gives it.
    // A `height: 100%` map inside an auto-height parent collapses to zero and draws nothing.
    return (
        <div className={`relative overflow-hidden ${className}`}>
            <MapContainer
                center={first ? [first.lat, first.lon] : [0, 0]}
                zoom={first ? 16 : 2}
                zoomControl={false}
                style={{ position: 'absolute', inset: 0 }}
                className="z-0"
            >
                <TileLayer
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    attribution="&copy; OpenStreetMap contributors"
                />
                <TrackViewport points={points} mode={mode} />
                {segments.map((segment, index) => (
                    <Polyline
                        key={`halo-${index}`}
                        positions={segment}
                        pathOptions={{ color: '#ffffff', weight: 10, opacity: 0.95, lineCap: 'round', lineJoin: 'round' }}
                    />
                ))}
                {segments.map((segment, index) => (
                    <Polyline
                        key={`route-${index}`}
                        positions={segment}
                        pathOptions={{ color: '#047857', weight: 6, opacity: 1, lineCap: 'round', lineJoin: 'round' }}
                    />
                ))}
                {mode === 'overview' && first && (
                    <CircleMarker
                        center={[first.lat, first.lon]}
                        radius={7}
                        pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#059669', fillOpacity: 1 }}
                    />
                )}
                {mode === 'overview' && last && last !== first && (
                    <CircleMarker
                        center={[last.lat, last.lon]}
                        radius={7}
                        pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#e11d48', fillOpacity: 1 }}
                    />
                )}
                {mode === 'live' && last && (
                    <CircleMarker
                        center={[last.lat, last.lon]}
                        radius={8}
                        pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 }}
                    />
                )}
            </MapContainer>
        </div>
    );
};
