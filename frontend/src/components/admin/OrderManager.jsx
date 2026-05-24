import { useEffect, useMemo, useRef, useState } from "react";
import api, { formatApiErrorDetail } from "../../lib/api";
import { playNotification, unlockAudio } from "../../lib/sound";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "../ui/select";
import {
    Loader2,
    ScrollText,
    MapPin,
    Clock,
    User,
    Phone,
    RefreshCw,
    Printer,
    Banknote,
    Calendar,
    Receipt,
    AlertTriangle,
    Bell,
    BellOff,
} from "lucide-react";
import { Button } from "../ui/button";
import { toast } from "sonner";

const STATUS_OPTIONS = [
    { value: "pending", label: "قيد التحضير", chip: "bg-yellow-100 text-yellow-800 border-yellow-200" },
    { value: "ready", label: "جاهز للتسليم", chip: "bg-green-100 text-green-800 border-green-200" },
    { value: "completed", label: "تم التوصيل", chip: "bg-blue-100 text-blue-800 border-blue-200" },
    { value: "cancelled", label: "ملغي", chip: "bg-red-100 text-red-800 border-red-200" },
];
// Legacy "confirmed" mapping (kept for backward compat)
const STATUS_MAP = Object.fromEntries(STATUS_OPTIONS.map((s) => [s.value, s]));
STATUS_MAP.confirmed = { value: "confirmed", label: "مؤكد", chip: "bg-blue-100 text-blue-800 border-blue-200" };

const TIME_FILTERS = [
    { value: "all", label: "الكل" },
    { value: "today", label: "اليوم" },
    { value: "tomorrow", label: "غدا" },
    { value: "late", label: "متأخرين" },
];

function formatDateTime(iso) {
    try {
        return new Date(iso).toLocaleString("ar-MA", {
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
    } catch {
        return iso;
    }
}

/**
 * Combine the order's created_at date with pickup_time "HH:MM" string into a Date.
 * If pickup_time is earlier than created_at's time, assume it's next day.
 * Returns null if anything goes wrong.
 */
function computePickupDate(order) {
    try {
        if (!order?.pickup_time || !order?.created_at) return null;
        const m = /^(\d{1,2}):(\d{2})/.exec(order.pickup_time);
        if (!m) return null;
        const h = parseInt(m[1], 10);
        const min = parseInt(m[2], 10);
        const created = new Date(order.created_at);
        const pickup = new Date(created);
        pickup.setHours(h, min, 0, 0);
        if (pickup.getTime() < created.getTime() - 60 * 1000) {
            // pickup is next day
            pickup.setDate(pickup.getDate() + 1);
        }
        return pickup;
    } catch {
        return null;
    }
}

function isSameLocalDay(a, b) {
    return (
        a.getFullYear() === b.getFullYear() &&
        a.getMonth() === b.getMonth() &&
        a.getDate() === b.getDate()
    );
}

export default function OrderManager({ onChange }) {
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [statusFilter, setStatusFilter] = useState("all");
    const [timeFilter, setTimeFilter] = useState("all");
    const [updatingId, setUpdatingId] = useState(null);
    const [now, setNow] = useState(() => new Date());
    const [soundOn, setSoundOn] = useState(() => {
        const v = localStorage.getItem("snacky_admin_sound");
        return v === null ? true : v === "1";
    });
    const [audioUnlocked, setAudioUnlocked] = useState(false);
    const seenIds = useRef(null); // null means "first load — don't beep"

    const load = async () => {
        setLoading(true);
        try {
            const { data } = await api.get("/admin/orders");
            // Detect newly arrived orders by id
            if (seenIds.current === null) {
                seenIds.current = new Set(data.map((o) => o.id));
            } else {
                const newOnes = data.filter((o) => !seenIds.current.has(o.id));
                if (newOnes.length > 0) {
                    seenIds.current = new Set(data.map((o) => o.id));
                    if (soundOn) {
                        try {
                            playNotification();
                        } catch (e) {
                            // ignore
                        }
                    }
                    toast.success(
                        newOnes.length === 1
                            ? `طلب جديد وصل! #${newOnes[0].id.slice(0, 8).toUpperCase()}`
                            : `${newOnes.length} طلبات جديدة وصلات!`,
                        { duration: 8000 }
                    );
                }
            }
            setOrders(data);
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
        const id = setInterval(load, 12000);
        // Keep "now" fresh so late-orders highlight updates without page refresh
        const tick = setInterval(() => setNow(new Date()), 30000);
        // First user gesture → unlock audio so the notification beep works
        const tryUnlock = async () => {
            const ok = await unlockAudio();
            if (ok) {
                setAudioUnlocked(true);
                window.removeEventListener("click", tryUnlock);
                window.removeEventListener("keydown", tryUnlock);
            }
        };
        window.addEventListener("click", tryUnlock);
        window.addEventListener("keydown", tryUnlock);
        return () => {
            clearInterval(id);
            clearInterval(tick);
            window.removeEventListener("click", tryUnlock);
            window.removeEventListener("keydown", tryUnlock);
        };
    }, []);

    const toggleSound = async () => {
        const next = !soundOn;
        setSoundOn(next);
        localStorage.setItem("snacky_admin_sound", next ? "1" : "0");
        if (next) {
            const ok = await unlockAudio();
            setAudioUnlocked(ok);
            if (ok) {
                playNotification();
                toast.success("صوت الإشعار مفعّل");
            } else {
                toast.info("اضغط أي زر مرة وحدة باش يخدم الصوت فالمتصفح");
            }
        } else {
            toast.info("صوت الإشعار معطّل");
        }
    };

    const handleStatusChange = async (orderId, status) => {
        setUpdatingId(orderId);
        try {
            await api.patch(`/admin/orders/${orderId}/status`, { status });
            toast.success(`تم تحديث الحالة إلى: ${STATUS_MAP[status]?.label || status}`);
            setOrders((prev) =>
                prev.map((o) => (o.id === orderId ? { ...o, status } : o))
            );
            onChange?.();
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        } finally {
            setUpdatingId(null);
        }
    };

    const handlePrint = (orderId) => {
        window.open(`/admin/orders/${orderId}/print`, "_blank", "noopener,noreferrer");
        // Optimistically mark as printed locally (backend marks it on print-page load)
        const printed_at = new Date().toISOString();
        setOrders((prev) =>
            prev.map((o) => (o.id === orderId && !o.printed_at ? { ...o, printed_at } : o))
        );
    };

    /**
     * Enrich + sort by (pickup_time asc, then created_at asc) so the soonest
     * pickup goes to the top.
     */
    const enriched = useMemo(() => {
        const today = new Date(now);
        const tomorrow = new Date(now);
        tomorrow.setDate(tomorrow.getDate() + 1);
        const list = orders.map((o) => {
            const pickupAt = computePickupDate(o);
            const isPending = o.status === "pending" || o.status === "confirmed";
            const isLate = pickupAt && pickupAt.getTime() < now.getTime() && isPending;
            const isToday = pickupAt ? isSameLocalDay(pickupAt, today) : false;
            const isTomorrow = pickupAt ? isSameLocalDay(pickupAt, tomorrow) : false;
            return { ...o, _pickupAt: pickupAt, _isLate: isLate, _isToday: isToday, _isTomorrow: isTomorrow };
        });
        list.sort((a, b) => {
            const ap = a._pickupAt ? a._pickupAt.getTime() : Number.MAX_SAFE_INTEGER;
            const bp = b._pickupAt ? b._pickupAt.getTime() : Number.MAX_SAFE_INTEGER;
            if (ap !== bp) return ap - bp;
            const ac = new Date(a.created_at).getTime();
            const bc = new Date(b.created_at).getTime();
            return ac - bc; // older first when same pickup time
        });
        return list;
    }, [orders, now]);

    const filtered = useMemo(() => {
        let list = enriched;
        if (statusFilter !== "all") {
            list = list.filter((o) => o.status === statusFilter);
        }
        if (timeFilter === "today") list = list.filter((o) => o._isToday);
        else if (timeFilter === "tomorrow") list = list.filter((o) => o._isTomorrow);
        else if (timeFilter === "late") list = list.filter((o) => o._isLate);
        return list;
    }, [enriched, statusFilter, timeFilter]);

    const lateCount = enriched.filter((o) => o._isLate).length;

    return (
        <div className="bg-white rounded-3xl border border-orange-100 snacky-card-shadow overflow-hidden">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-5 border-b border-orange-100">
                <div className="flex items-center gap-2">
                    <ScrollText className="h-5 w-5 text-snacky-orange" />
                    <h2 className="text-lg font-black">الطلبات</h2>
                    <span className="text-xs font-bold text-muted-foreground bg-orange-50 rounded-full px-2.5 py-0.5">
                        {filtered.length}
                    </span>
                    {lateCount > 0 && (
                        <span
                            data-testid="admin-orders-late-badge"
                            className="text-xs font-bold text-white bg-snacky-red rounded-full px-2.5 py-0.5 flex items-center gap-1 animate-pulse"
                        >
                            <AlertTriangle className="h-3 w-3" />
                            {lateCount} متأخرين
                        </span>
                    )}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    {/* Time filter */}
                    <div className="flex items-center gap-1 bg-orange-50/60 rounded-full p-1" data-testid="admin-orders-time-filter">
                        {TIME_FILTERS.map((f) => {
                            const count =
                                f.value === "all" ? enriched.length :
                                f.value === "today" ? enriched.filter((o) => o._isToday).length :
                                f.value === "tomorrow" ? enriched.filter((o) => o._isTomorrow).length :
                                lateCount;
                            const active = timeFilter === f.value;
                            const isLateBtn = f.value === "late";
                            return (
                                <button
                                    key={f.value}
                                    data-testid={`admin-orders-time-${f.value}`}
                                    onClick={() => setTimeFilter(f.value)}
                                    className={`rounded-full px-3 py-1.5 text-xs font-bold transition-all ${
                                        active
                                            ? isLateBtn
                                                ? "bg-snacky-red text-white shadow-md"
                                                : "bg-snacky-orange text-white shadow-md"
                                            : isLateBtn && count > 0
                                                ? "text-snacky-red hover:bg-red-50"
                                                : "text-foreground hover:bg-orange-100"
                                    }`}
                                >
                                    {f.label}
                                    <span className={`mr-1 text-[10px] ${active ? "opacity-90" : "opacity-60"}`}>
                                        ({count})
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                        <SelectTrigger
                            data-testid="admin-orders-filter"
                            className="rounded-full h-10 border-2 min-w-[140px]"
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all" data-testid="filter-all">كل الحالات</SelectItem>
                            {STATUS_OPTIONS.map((s) => (
                                <SelectItem key={s.value} value={s.value} data-testid={`filter-${s.value}`}>
                                    {s.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <Button
                        data-testid="admin-orders-sound-toggle"
                        onClick={toggleSound}
                        variant="outline"
                        className={`rounded-full h-10 w-10 p-0 border-2 transition-colors ${
                            soundOn
                                ? "border-green-200 text-green-600 hover:bg-green-50"
                                : "border-gray-200 text-gray-400 hover:bg-gray-50"
                        }`}
                        aria-label={soundOn ? "إيقاف صوت الإشعار" : "تشغيل صوت الإشعار"}
                        title={soundOn ? "صوت الإشعار مفعّل" : "صوت الإشعار معطّل"}
                    >
                        {soundOn ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
                    </Button>
                    <Button
                        data-testid="admin-orders-refresh"
                        onClick={load}
                        variant="outline"
                        className="rounded-full h-10 w-10 p-0 border-2 border-orange-200 text-snacky-orange hover:bg-orange-50"
                        aria-label="تحديث"
                    >
                        <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                    </Button>
                </div>
            </div>

            {loading && orders.length === 0 ? (
                <div className="flex justify-center py-16">
                    <Loader2 className="h-8 w-8 animate-spin text-snacky-orange" />
                </div>
            ) : filtered.length === 0 ? (
                <div className="text-center py-16 text-muted-foreground">
                    لا توجد طلبات
                </div>
            ) : (
                <div className="divide-y divide-orange-100" data-testid="admin-orders-list">
                    {filtered.map((o) => {
                        const status = STATUS_MAP[o.status] || STATUS_OPTIONS[0];
                        return (
                            <div
                                key={o.id}
                                data-testid={`admin-order-${o.id}`}
                                className={`p-4 sm:p-5 transition-colors ${
                                    o._isLate
                                        ? "bg-red-50/70 hover:bg-red-50 border-r-4 border-snacky-red"
                                        : "hover:bg-orange-50/30"
                                }`}
                            >
                                {/* Top row: ID + status + actions */}
                                <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                                    <div>
                                        <div className="flex items-center gap-2 flex-wrap">
                                            {o.daily_number != null && (
                                                <span
                                                    data-testid={`admin-order-daynum-${o.id}`}
                                                    className="font-black text-lg sm:text-xl bg-snacky-orange text-white px-3 py-0.5 rounded-full"
                                                    dir="ltr"
                                                >
                                                    #{o.daily_number}
                                                </span>
                                            )}
                                            <span className="font-bold text-xs text-muted-foreground" dir="ltr">
                                                {o.id.slice(0, 8).toUpperCase()}
                                            </span>
                                            <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${status.chip}`}>
                                                {status.label}
                                            </span>
                                            {o._isLate && (
                                                <span
                                                    data-testid={`admin-order-late-${o.id}`}
                                                    className="px-2.5 py-0.5 rounded-full text-xs font-black border bg-snacky-red text-white border-snacky-red flex items-center gap-1"
                                                >
                                                    <AlertTriangle className="h-3 w-3" />
                                                    متأخر
                                                </span>
                                            )}
                                        </div>
                                        <div className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                                            <Calendar className="h-3 w-3" />
                                            طُلب: {formatDateTime(o.created_at)}
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <Select
                                            value={o.status}
                                            onValueChange={(v) => handleStatusChange(o.id, v)}
                                            disabled={updatingId === o.id}
                                        >
                                            <SelectTrigger
                                                data-testid={`admin-order-status-${o.id}`}
                                                className="rounded-full h-9 border-2 min-w-[140px] text-sm font-bold"
                                            >
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {STATUS_OPTIONS.map((s) => (
                                                    <SelectItem
                                                        key={s.value}
                                                        value={s.value}
                                                        data-testid={`admin-order-status-opt-${o.id}-${s.value}`}
                                                    >
                                                        {s.label}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        <Button
                                            data-testid={`admin-order-print-${o.id}`}
                                            onClick={() => handlePrint(o.id)}
                                            className={`rounded-full h-9 px-4 text-white font-bold text-sm transition-colors ${
                                                o.printed_at
                                                    ? "bg-green-600 hover:bg-green-700"
                                                    : "bg-red-600 hover:bg-red-700"
                                            }`}
                                        >
                                            <Printer className="h-4 w-4 ml-1" />
                                            {o.printed_at ? "تمت الطباعة" : "طباعة"}
                                        </Button>
                                    </div>
                                </div>

                                {/* Customer + pickup info */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
                                    <InfoBlock
                                        icon={<User className="h-3.5 w-3.5" />}
                                        label="الزبون"
                                        value={o.user_name || "—"}
                                    />
                                    <InfoBlock
                                        icon={<Phone className="h-3.5 w-3.5" />}
                                        label="الهاتف"
                                        value={o.user_phone || "—"}
                                        ltr
                                    />
                                    <InfoBlock
                                        icon={<MapPin className="h-3.5 w-3.5" />}
                                        label="نقطة الاستلام"
                                        value={o.pickup_location}
                                    />
                                    <InfoBlock
                                        icon={<Clock className="h-3.5 w-3.5" />}
                                        label="وقت التسليم"
                                        value={o.pickup_time}
                                        ltr
                                        highlight
                                        late={o._isLate}
                                    />
                                </div>

                                {/* Items */}
                                <div className="bg-orange-50/60 rounded-xl overflow-hidden">
                                    <div className="px-4 py-2 bg-orange-100/60 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-snacky-orange-dark">
                                        <Receipt className="h-3.5 w-3.5" />
                                        المنتجات ({o.items.length})
                                    </div>
                                    <div className="divide-y divide-orange-200/50 text-sm">
                                        {o.items.map((it, i) => (
                                            <div key={i} className="flex justify-between px-4 py-2">
                                                <span>
                                                    <span className="font-bold">{it.name}</span>
                                                    {it.sauce && (
                                                        <span className="text-xs text-snacky-orange font-bold mr-1">
                                                            ({it.sauce})
                                                        </span>
                                                    )}
                                                    <span className="text-muted-foreground mr-2">
                                                        × {it.quantity} · {it.price} درهم
                                                    </span>
                                                </span>
                                                <span className="font-bold whitespace-nowrap">
                                                    {(it.price * it.quantity).toFixed(0)} درهم
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                    {o.notes && (
                                        <div className="px-4 py-2 text-xs text-muted-foreground border-t border-orange-200/60 bg-yellow-50/50">
                                            <span className="font-bold">📝 ملاحظة:</span> {o.notes}
                                        </div>
                                    )}
                                </div>

                                {/* Payment + total */}
                                <div className="flex flex-wrap items-center justify-between gap-3 mt-3 pt-3 border-t border-orange-100">
                                    <div className="inline-flex items-center gap-1.5 bg-green-50 text-green-700 rounded-full px-3 py-1 text-xs font-bold border border-green-200">
                                        <Banknote className="h-3.5 w-3.5" />
                                        نقداً عند الاستلام
                                    </div>
                                    <div className="flex items-baseline gap-1">
                                        <span className="text-xs font-bold text-muted-foreground">المجموع</span>
                                        <span className="font-black text-xl text-snacky-red">
                                            {Number(o.total).toFixed(0)}
                                        </span>
                                        <span className="text-sm font-bold text-snacky-red">درهم</span>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

function InfoBlock({ icon, label, value, ltr, highlight, late }) {
    return (
        <div
            className={`rounded-xl border px-3 py-2 ${
                late
                    ? "bg-red-100 border-red-300"
                    : highlight
                        ? "bg-snacky-orange/10 border-snacky-orange/40"
                        : "bg-white border-orange-100"
            }`}
        >
            <div className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground flex items-center gap-1">
                <span className={late ? "text-snacky-red" : highlight ? "text-snacky-orange" : "text-snacky-orange"}>
                    {icon}
                </span>
                {label}
            </div>
            <div
                className={`mt-0.5 truncate ${
                    highlight
                        ? `font-black text-lg ${late ? "text-snacky-red" : "text-snacky-orange-dark"}`
                        : "text-sm font-bold text-foreground"
                }`}
                dir={ltr ? "ltr" : "rtl"}
                style={ltr ? { textAlign: "right" } : undefined}
            >
                {value}
            </div>
        </div>
    );
}
