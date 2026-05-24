import { createContext, useContext, useEffect, useState, useCallback } from "react";
import api from "../lib/api";

const LocationContext = createContext(null);

function toFiniteNumber(v) {
    if (v === null || v === undefined) return null;
    const n = typeof v === "number" ? v : Number(v);
    return Number.isFinite(n) ? n : null;
}

function haversineKm(lat1, lon1, lat2, lon2) {
    const a1 = toFiniteNumber(lat1);
    const o1 = toFiniteNumber(lon1);
    const a2 = toFiniteNumber(lat2);
    const o2 = toFiniteNumber(lon2);
    if (a1 === null || o1 === null || a2 === null || o2 === null) return null;
    const R = 6371;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(a2 - a1);
    const dLon = toRad(o2 - o1);
    const h =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(a1)) * Math.cos(toRad(a2)) * Math.sin(dLon / 2) ** 2;
    const d = 2 * R * Math.asin(Math.sqrt(h));
    return Number.isFinite(d) ? d : null;
}

// status: 'idle' | 'requesting' | 'granted' | 'denied' | 'unsupported' | 'error'
export function LocationProvider({ children }) {
    const [status, setStatus] = useState("idle");
    const [coords, setCoords] = useState(null); // {lat, lon}
    const [zone, setZone] = useState(null); // {reference_lat, reference_lon, max_km, reference_name}
    const [errorMsg, setErrorMsg] = useState("");

    useEffect(() => {
        api.get("/delivery-zone")
            .then(({ data }) => {
                const refLat = toFiniteNumber(data?.reference_lat);
                const refLon = toFiniteNumber(data?.reference_lon);
                const maxKm = toFiniteNumber(data?.max_km);
                if (refLat === null || refLon === null || maxKm === null) {
                    // Malformed zone payload — don't set, leaves gate in idle until retry
                    return;
                }
                setZone({
                    reference_name: data?.reference_name || "",
                    reference_lat: refLat,
                    reference_lon: refLon,
                    max_km: maxKm,
                });
            })
            .catch(() => {});
    }, []);

    const requestLocation = useCallback(() => {
        if (typeof navigator === "undefined" || !navigator.geolocation) {
            setStatus("unsupported");
            setErrorMsg("جهازك ما كيدعمش تحديد الموقع");
            return;
        }
        setStatus("requesting");

        const onSuccess = (pos) => {
            const lat = toFiniteNumber(pos?.coords?.latitude);
            const lon = toFiniteNumber(pos?.coords?.longitude);
            if (lat === null || lon === null) {
                setStatus("error");
                setErrorMsg("ما قدرناش نقراو الإحداثيات، حاول مرة أخرى");
                return;
            }
            setCoords({ lat, lon });
            setStatus("granted");
            setErrorMsg("");
        };

        const fallbackTry = () => {
            // Second attempt: relaxed accuracy + longer timeout — works indoors / weak GPS
            navigator.geolocation.getCurrentPosition(
                onSuccess,
                (err2) => {
                    if (err2.code === 1) {
                        setStatus("denied");
                        setErrorMsg("ما سمحتيش بالوصول للموقع");
                    } else if (err2.code === 3) {
                        setStatus("error");
                        setErrorMsg("الموقع طوّل بزاف. تأكد أن GPS مفعّل وحاول مرة أخرى");
                    } else {
                        setStatus("error");
                        setErrorMsg("ما قدرناش نحددو الموقع، حاول مرة أخرى");
                    }
                },
                { enableHighAccuracy: false, timeout: 30000, maximumAge: 300000 }
            );
        };

        // First attempt: high accuracy. If it fails (typically timeout indoors), fall back.
        navigator.geolocation.getCurrentPosition(
            onSuccess,
            (err) => {
                if (err.code === 1) {
                    // Permission explicitly denied — no point retrying
                    setStatus("denied");
                    setErrorMsg("ما سمحتيش بالوصول للموقع");
                    return;
                }
                // Timeout or position-unavailable → retry with relaxed settings
                fallbackTry();
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
        );
    }, []);

    // distanceKm is either a finite number or null. Never NaN.
    const distanceKm =
        coords && zone
            ? haversineKm(zone.reference_lat, zone.reference_lon, coords.lat, coords.lon)
            : null;

    const isWithinZone =
        distanceKm !== null && zone && Number.isFinite(zone.max_km)
            ? distanceKm <= zone.max_km
            : null;

    return (
        <LocationContext.Provider
            value={{
                status,
                coords,
                zone,
                distanceKm,
                isWithinZone,
                errorMsg,
                requestLocation,
            }}
        >
            {children}
        </LocationContext.Provider>
    );
}

export function useLocation() {
    const ctx = useContext(LocationContext);
    if (!ctx) throw new Error("useLocation must be used within LocationProvider");
    return ctx;
}
