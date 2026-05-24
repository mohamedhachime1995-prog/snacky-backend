import { useEffect } from "react";
import { useLocation } from "../context/LocationContext";
import { useAuth } from "../context/AuthContext";
import { Button } from "./ui/button";
import { MapPin, MapPinOff, Loader2, AlertCircle, RefreshCw } from "lucide-react";

export default function LocationGate({ children }) {
    const { user } = useAuth();
    const { status, isWithinZone, distanceKm, zone, errorMsg, requestLocation } = useLocation();

    // Auto-request once on mount (skip for admins)
    useEffect(() => {
        if (user?.role !== "admin" && status === "idle") {
            requestLocation();
        }
    }, [status, requestLocation, user]);

    // Admins bypass the geolocation gate entirely
    if (user?.role === "admin") {
        return children;
    }

    // Granted + within zone → allow
    if (status === "granted" && isWithinZone) {
        return children;
    }

    // Loading state — also keep loading until coords + zone are ready
    if (status === "idle" || status === "requesting" || (status === "granted" && isWithinZone === null)) {
        return (
            <div
                data-testid="location-loading"
                className="min-h-screen snacky-hero-gradient flex items-center justify-center px-4"
            >
                <div className="bg-white rounded-3xl p-8 max-w-md w-full text-center shadow-xl border border-orange-100">
                    <div className="h-20 w-20 mx-auto rounded-full bg-orange-50 flex items-center justify-center mb-5">
                        <Loader2 className="h-10 w-10 text-snacky-orange animate-spin" />
                    </div>
                    <h2 className="text-2xl font-black mb-2">كنحدد موقعك...</h2>
                    <p className="text-muted-foreground text-sm">
                        سمح للتطبيق بالوصول للموقع باش نأكدو أنك فمنطقة التوصيل
                    </p>
                </div>
            </div>
        );
    }

    // Denied / error / unsupported
    if (status === "denied" || status === "error" || status === "unsupported") {
        return (
            <div
                data-testid="location-denied"
                className="min-h-screen snacky-hero-gradient flex items-center justify-center px-4 py-10"
            >
                <div className="bg-white rounded-3xl p-8 max-w-md w-full text-center shadow-xl border-2 border-red-100">
                    <div className="h-20 w-20 mx-auto rounded-full bg-red-50 flex items-center justify-center mb-5">
                        <MapPinOff className="h-10 w-10 text-snacky-red" />
                    </div>
                    <h2 className="text-2xl font-black mb-2">محتاجين الموقع ديالك</h2>
                    <p className="text-muted-foreground mb-5 leading-relaxed">
                        {errorMsg ||
                            "باش نأكدو أنك فمنطقة التوصيل، خاصنا نعرفو الموقع ديالك."}
                    </p>
                    <div className="bg-orange-50 rounded-2xl p-4 text-right text-sm mb-5 space-y-1">
                        <p className="font-bold">كيفاش تسمح بالموقع:</p>
                        <p className="text-muted-foreground">
                            • كليكي على القفل/أيقونة الموقع جنب URL
                        </p>
                        <p className="text-muted-foreground">
                            • فعّل "السماح بالوصول للموقع"
                        </p>
                        <p className="text-muted-foreground">
                            • أعد تحميل الصفحة وحاول مرة أخرى
                        </p>
                    </div>
                    <Button
                        data-testid="location-retry-btn"
                        onClick={requestLocation}
                        className="w-full rounded-full h-12 font-bold bg-snacky-orange hover:bg-snacky-orange-dark text-white"
                    >
                        <RefreshCw className="h-4 w-4 ml-2" />
                        حاول مرة أخرى
                    </Button>
                </div>
            </div>
        );
    }

    // Granted but out of zone
    if (status === "granted" && !isWithinZone) {
        return (
            <div
                data-testid="location-out-of-zone"
                className="min-h-screen snacky-hero-gradient flex items-center justify-center px-4 py-10"
            >
                <div className="bg-white rounded-3xl p-8 max-w-md w-full text-center shadow-xl border-2 border-red-100">
                    <div className="h-20 w-20 mx-auto rounded-full bg-red-50 flex items-center justify-center mb-5">
                        <AlertCircle className="h-10 w-10 text-snacky-red" />
                    </div>
                    <h2 className="text-2xl font-black mb-2 text-snacky-red">
                        ما يمكنش نوصلوك دابا
                    </h2>
                    <p className="text-base font-bold text-foreground mb-4 leading-relaxed">
                        التوصيل متاح غير فمحيط الكلية حاليا
                    </p>
                    <div className="bg-orange-50 rounded-2xl p-4 text-sm space-y-2 mb-5">
                        <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">النقطة المرجعية:</span>
                            <span className="font-bold">{zone?.reference_name || "FST"}</span>
                        </div>
                        <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">المسافة منك:</span>
                            <span data-testid="distance-value" className="font-black text-snacky-red">
                                {Number.isFinite(distanceKm) ? `${distanceKm.toFixed(2)} كلم` : "—"}
                            </span>
                        </div>
                        <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">الحد الأقصى:</span>
                            <span className="font-bold">
                                {Number.isFinite(zone?.max_km) ? `${zone.max_km} كلم` : "—"}
                            </span>
                        </div>
                    </div>
                    <p className="text-xs text-muted-foreground mb-5">
                        كنخدمو غير مع الطلبة اللي قريبين للكلية باش نوصل ليهم بسرعة 🛵
                    </p>
                    <Button
                        data-testid="location-retry-btn"
                        onClick={requestLocation}
                        variant="outline"
                        className="w-full rounded-full h-12 font-bold border-2 border-snacky-orange/40 text-snacky-orange hover:bg-orange-50"
                    >
                        <MapPin className="h-4 w-4 ml-2" />
                        تحقق من الموقع مرة أخرى
                    </Button>
                </div>
            </div>
        );
    }

    return children;
}
