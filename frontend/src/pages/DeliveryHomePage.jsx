import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api, { formatApiErrorDetail } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { Button } from "../components/ui/button";
import {
    Loader2, Bike, LogOut, RefreshCw, Wallet, Package,
    MapPin, User, Phone, CheckCircle2, Inbox, Truck, Navigation,
    XCircle, History, Calendar,
} from "lucide-react";
import { toast } from "sonner";

function formatTime(iso) {
    try {
        return new Date(iso).toLocaleTimeString("ar-MA", { hour: "2-digit", minute: "2-digit" });
    } catch { return ""; }
}

const STATE_CONFIG = {
    accepted: { label: "مقبول", chip: "bg-yellow-100 text-yellow-800 border-yellow-200", dot: "bg-yellow-500" },
    in_transit: { label: "فالطريق", chip: "bg-blue-100 text-blue-800 border-blue-200", dot: "bg-blue-500" },
    delivered: { label: "تم التسليم", chip: "bg-green-50 text-green-700 border-green-200", dot: "bg-green-500" },
};

export default function DeliveryHomePage() {
    const { user, logout, loading: authLoading } = useAuth();
    const navigate = useNavigate();
    const [tab, setTab] = useState("available");
    const [available, setAvailable] = useState([]);
    const [myOrders, setMyOrders] = useState([]);
    const [archive, setArchive] = useState([]);
    const [loading, setLoading] = useState(true);
    const [archiveLoading, setArchiveLoading] = useState(false);
    const [busyId, setBusyId] = useState(null);

    useEffect(() => {
        if (authLoading) return;
        if (!user || user.role !== "delivery") {
            navigate("/delivery/login", { replace: true });
            return;
        }
        load();
        loadArchive(); // preload count for the tab badge
        const id = setInterval(load, 8000);
        // Heartbeat with location
        const sendBeat = () => {
            if (!navigator.geolocation) {
                api.post("/delivery/heartbeat", {}).catch(() => {});
                return;
            }
            navigator.geolocation.getCurrentPosition(
                (pos) => {
                    api.post("/delivery/heartbeat", {
                        lat: pos.coords.latitude,
                        lon: pos.coords.longitude,
                    }).catch(() => {});
                },
                () => api.post("/delivery/heartbeat", {}).catch(() => {}),
                { enableHighAccuracy: false, timeout: 8000, maximumAge: 30000 }
            );
        };
        sendBeat();
        const beatId = setInterval(sendBeat, 30000);
        return () => {
            clearInterval(id);
            clearInterval(beatId);
        };
    }, [user, authLoading, navigate]);

    const load = async () => {
        try {
            const [a, m] = await Promise.all([
                api.get("/delivery/available-orders"),
                api.get("/delivery/my-orders"),
            ]);
            setAvailable(a.data);
            setMyOrders(m.data);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const loadArchive = async () => {
        setArchiveLoading(true);
        try {
            const { data } = await api.get("/delivery/archive");
            setArchive(data);
        } catch (e) {
            console.error(e);
        } finally {
            setArchiveLoading(false);
        }
    };

    useEffect(() => {
        if (tab === "archive") loadArchive();
    }, [tab]);

    const accept = async (orderId) => {
        setBusyId(orderId);
        try {
            await api.post(`/delivery/orders/${orderId}/accept`);
            toast.success("تم قبول الطلب — مزال تقدر تقبل أكثر");
            await load();
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        } finally {
            setBusyId(null);
        }
    };

    const startTransit = async (orderId) => {
        setBusyId(orderId);
        try {
            await api.post(`/delivery/orders/${orderId}/in-transit`);
            toast.success("الطلب فالطريق 🛵");
            await load();
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        } finally {
            setBusyId(null);
        }
    };

    const markDelivered = async (orderId) => {
        if (!window.confirm("واش متأكد؟ هاد الطلب توصّل للزبون؟")) return;
        setBusyId(orderId);
        try {
            await api.post(`/delivery/orders/${orderId}/deliver`, {});
            toast.success("تم تسليم الطلب ✅ — انتقل للأرشيف");
            await Promise.all([load(), loadArchive()]);
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        } finally {
            setBusyId(null);
        }
    };

    const handleLogout = async () => {
        await logout();
        navigate("/delivery/login");
    };

    if (authLoading || !user) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <Loader2 className="h-10 w-10 animate-spin text-snacky-orange" />
            </div>
        );
    }

    const activeMine = myOrders.filter((o) => o.delivery_status !== "delivered").length;
    const list = tab === "available" ? available : myOrders;

    return (
        <div className="min-h-screen bg-gradient-to-b from-orange-50/40 to-white pb-20">
            {/* Header */}
            <header className="bg-white border-b border-orange-100 sticky top-0 z-30">
                <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-snacky-orange to-snacky-red flex items-center justify-center shadow-md">
                            <Bike className="h-5 w-5 text-white" strokeWidth={2.5} />
                        </div>
                        <div>
                            <div className="font-black text-base leading-tight text-snacky-orange">
                                مرحباً {user.name}
                            </div>
                            <div className="text-[11px] text-muted-foreground -mt-0.5">مندوب Snacky</div>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <Link to="/delivery/earnings">
                            <Button
                                variant="outline"
                                data-testid="delivery-earnings-link"
                                className="rounded-full h-10 px-3 border-2 border-orange-200 text-snacky-orange hover:bg-orange-50 font-bold text-sm"
                            >
                                <Wallet className="h-4 w-4 ml-1" />
                                <span className="hidden sm:inline">أرباحي</span>
                            </Button>
                        </Link>
                        <Button
                            data-testid="delivery-logout"
                            onClick={handleLogout}
                            variant="outline"
                            className="rounded-full h-10 w-10 p-0 border-2 border-snacky-red/40 text-snacky-red"
                            aria-label="خروج"
                        >
                            <LogOut className="h-4 w-4" />
                        </Button>
                    </div>
                </div>

                {/* Tabs */}
                <div className="max-w-3xl mx-auto px-4 pb-2 flex gap-2">
                    <button
                        data-testid="delivery-tab-available"
                        onClick={() => setTab("available")}
                        className={`flex-1 rounded-full px-4 py-2 text-sm font-bold transition-all ${
                            tab === "available"
                                ? "bg-snacky-orange text-white shadow-md"
                                : "bg-orange-50 text-foreground"
                        }`}
                    >
                        <Inbox className="h-4 w-4 inline ml-1" />
                        المتاحة ({available.length})
                    </button>
                    <button
                        data-testid="delivery-tab-mine"
                        onClick={() => setTab("mine")}
                        className={`flex-1 rounded-full px-4 py-2 text-sm font-bold transition-all relative ${
                            tab === "mine"
                                ? "bg-snacky-orange text-white shadow-md"
                                : "bg-orange-50 text-foreground"
                        }`}
                    >
                        <Package className="h-4 w-4 inline ml-1" />
                        طلباتي ({myOrders.length})
                        {activeMine > 0 && (
                            <span className={`absolute -top-1 -left-1 h-5 min-w-[20px] px-1 rounded-full text-[10px] font-black flex items-center justify-center ${tab === "mine" ? "bg-white text-snacky-orange" : "bg-snacky-red text-white"}`}>
                                {activeMine}
                            </span>
                        )}
                    </button>
                    <button
                        data-testid="delivery-tab-archive"
                        onClick={() => setTab("archive")}
                        className={`flex-1 rounded-full px-4 py-2 text-sm font-bold transition-all ${
                            tab === "archive"
                                ? "bg-snacky-orange text-white shadow-md"
                                : "bg-orange-50 text-foreground"
                        }`}
                    >
                        <History className="h-4 w-4 inline ml-1" />
                        الأرشيف ({archive.length})
                    </button>
                    <button
                        data-testid="delivery-refresh"
                        onClick={tab === "archive" ? loadArchive : load}
                        className="h-10 w-10 rounded-full bg-orange-50 text-snacky-orange flex items-center justify-center"
                        aria-label="تحديث"
                    >
                        <RefreshCw className={`h-4 w-4 ${(loading || archiveLoading) ? "animate-spin" : ""}`} />
                    </button>
                </div>
            </header>

            <main className="max-w-3xl mx-auto px-4 py-4 space-y-3">
                {tab === "archive" ? (
                    <ArchiveList rows={archive} loading={archiveLoading} />
                ) : (loading && list.length === 0) ? (
                    <div className="flex justify-center py-16">
                        <Loader2 className="h-10 w-10 animate-spin text-snacky-orange" />
                    </div>
                ) : list.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-orange-100 p-10 text-center">
                        <div className="h-16 w-16 mx-auto rounded-full bg-orange-50 flex items-center justify-center mb-3">
                            {tab === "available" ? <Inbox className="h-8 w-8 text-snacky-orange" /> : <Package className="h-8 w-8 text-snacky-orange" />}
                        </div>
                        <p className="text-muted-foreground font-bold">
                            {tab === "available" ? "ما كاينش طلبات جاهزة دابا" : "ما عندك طلبات مقبولة"}
                        </p>
                    </div>
                ) : (
                    list.map((o) => {
                        const state = STATE_CONFIG[o.delivery_status] || null;
                        const isDelivered = o.delivery_status === "delivered";
                        return (
                            <div
                                key={o.id}
                                data-testid={`delivery-order-${o.id}`}
                                className={`bg-white rounded-2xl border snacky-card-shadow p-4 ${
                                    isDelivered ? "border-green-200 opacity-90" : "border-orange-100"
                                }`}
                            >
                                <div className="flex items-start justify-between gap-2 mb-3">
                                    <div>
                                        <div className="font-black text-base" dir="ltr">
                                            #{o.id.slice(0, 8).toUpperCase()}
                                        </div>
                                        <div className="text-[11px] text-muted-foreground">
                                            طبع في {formatTime(o.printed_at)}
                                        </div>
                                    </div>
                                    {tab === "available" ? (
                                        <span className="bg-green-100 text-green-800 border border-green-200 rounded-full px-2.5 py-0.5 text-[11px] font-bold">
                                            جاهز
                                        </span>
                                    ) : state ? (
                                        <span
                                            data-testid={`delivery-order-state-${o.id}`}
                                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border flex items-center gap-1 ${state.chip}`}
                                        >
                                            <span className={`h-1.5 w-1.5 rounded-full ${state.dot}`}></span>
                                            {state.label}
                                        </span>
                                    ) : null}
                                </div>

                                <div className="space-y-1.5 text-sm mb-3">
                                    <div className="flex items-center gap-2">
                                        <User className="h-3.5 w-3.5 text-snacky-orange" />
                                        <span className="font-bold">{o.user_name}</span>
                                    </div>
                                    <div className="flex items-center gap-2" dir="ltr">
                                        <Phone className="h-3.5 w-3.5 text-snacky-orange" />
                                        <a
                                            href={`tel:${o.user_phone}`}
                                            className="font-bold text-snacky-orange-dark hover:underline"
                                        >
                                            {o.user_phone}
                                        </a>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <MapPin className="h-3.5 w-3.5 text-snacky-orange" />
                                        <span>{o.pickup_location}</span>
                                    </div>
                                </div>

                                <div className="bg-orange-50/60 rounded-xl p-2.5 mb-3 text-xs space-y-0.5">
                                    {o.items.slice(0, 3).map((it, i) => (
                                        <div key={i} className="flex justify-between">
                                            <span>
                                                {it.name}
                                                <span className="text-muted-foreground mr-1">× {it.quantity}</span>
                                            </span>
                                            <span className="font-bold">{(it.price * it.quantity).toFixed(0)} د</span>
                                        </div>
                                    ))}
                                    {o.items.length > 3 && (
                                        <div className="text-[10px] text-muted-foreground italic">
                                            + {o.items.length - 3} منتجات أخرى...
                                        </div>
                                    )}
                                </div>

                                <div className="flex items-center justify-between gap-3">
                                    <div>
                                        <div className="text-[10px] text-muted-foreground font-bold uppercase">المبلغ</div>
                                        <div className="text-2xl font-black text-snacky-red">
                                            {Number(o.total).toFixed(0)} <span className="text-sm">درهم</span>
                                        </div>
                                    </div>
                                    {tab === "available" ? (
                                        <Button
                                            data-testid={`delivery-accept-${o.id}`}
                                            onClick={() => accept(o.id)}
                                            disabled={busyId === o.id}
                                            className="rounded-full h-11 px-5 bg-snacky-orange hover:bg-snacky-orange-dark text-white font-bold shadow-md"
                                        >
                                            {busyId === o.id ? <Loader2 className="h-4 w-4 animate-spin" /> : (
                                                <><CheckCircle2 className="h-4 w-4 ml-1" /> قبول الطلب</>
                                            )}
                                        </Button>
                                    ) : (
                                        <MineActions
                                            order={o}
                                            busy={busyId === o.id}
                                            onStart={() => startTransit(o.id)}
                                            onDeliver={() => markDelivered(o.id)}
                                        />
                                    )}
                                </div>
                            </div>
                        );
                    })
                )}
            </main>
        </div>
    );
}

function MineActions({ order, busy, onStart, onDeliver }) {
    if (busy) {
        return (
            <Button disabled className="rounded-full h-11 px-5 bg-snacky-orange text-white font-bold">
                <Loader2 className="h-4 w-4 animate-spin" />
            </Button>
        );
    }
    if (order.delivery_status === "accepted") {
        return (
            <div className="flex flex-wrap gap-2 justify-end">
                <Button
                    data-testid={`delivery-start-${order.id}`}
                    onClick={onStart}
                    className="rounded-full h-11 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-md text-sm"
                >
                    <Navigation className="h-4 w-4 ml-1" />
                    بدا التوصيل
                </Button>
                <Button
                    data-testid={`delivery-deliver-${order.id}`}
                    onClick={onDeliver}
                    variant="outline"
                    className="rounded-full h-11 px-3 border-2 border-green-300 text-green-700 hover:bg-green-50 font-bold text-sm"
                >
                    <CheckCircle2 className="h-4 w-4 ml-1" />
                    توصّل
                </Button>
            </div>
        );
    }
    if (order.delivery_status === "in_transit") {
        return (
            <Button
                data-testid={`delivery-deliver-${order.id}`}
                onClick={onDeliver}
                className="rounded-full h-11 px-5 bg-green-600 hover:bg-green-700 text-white font-bold shadow-md"
            >
                <CheckCircle2 className="h-4 w-4 ml-1" />
                توصّل للزبون
            </Button>
        );
    }
    if (order.delivery_status === "delivered") {
        return (
            <Button
                data-testid={`delivery-delivered-${order.id}`}
                disabled
                className="rounded-full h-11 px-5 bg-gray-200 hover:bg-gray-200 text-gray-500 font-bold cursor-not-allowed shadow-none"
            >
                <CheckCircle2 className="h-4 w-4 ml-1" />
                تم التسليم
            </Button>
        );
    }
    return null;
}

function formatDateTime(iso) {
    if (!iso) return "—";
    try {
        return new Date(iso).toLocaleString("ar-MA", {
            year: "numeric", month: "short", day: "numeric",
            hour: "2-digit", minute: "2-digit",
        });
    } catch { return iso; }
}

function ArchiveList({ rows, loading }) {
    const [period, setPeriod] = useState("all");
    const filtered = useMemo(() => {
        if (period === "all") return rows;
        const now = new Date();
        const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const startYesterday = startToday - 86400000;
        const startWeek = startToday - 6 * 86400000;
        return rows.filter((r) => {
            if (!r.delivered_at) return false;
            const t = new Date(r.delivered_at).getTime();
            if (period === "today") return t >= startToday;
            if (period === "yesterday") return t >= startYesterday && t < startToday;
            if (period === "week") return t >= startWeek;
            return true;
        });
    }, [rows, period]);

    const PERIODS = [
        { value: "all", label: "الكل" },
        { value: "today", label: "اليوم" },
        { value: "yesterday", label: "البارح" },
        { value: "week", label: "هاد الأسبوع" },
    ];

    if (loading && rows.length === 0) {
        return (
            <div className="flex justify-center py-16">
                <Loader2 className="h-10 w-10 animate-spin text-snacky-orange" />
            </div>
        );
    }

    const groups = new Map();
    for (const r of filtered) {
        const d = r.delivered_at ? r.delivered_at.slice(0, 10) : "—";
        if (!groups.has(d)) groups.set(d, []);
        groups.get(d).push(r);
    }

    return (
        <div className="space-y-5">
            {/* Period filter pills */}
            <div className="flex items-center gap-1 bg-orange-50/60 rounded-full p-1 overflow-x-auto" data-testid="archive-period-filter">
                {PERIODS.map((p) => {
                    const count =
                        p.value === "all"
                            ? rows.length
                            : rows.filter((r) => {
                                  if (!r.delivered_at) return false;
                                  const t = new Date(r.delivered_at).getTime();
                                  const now = new Date();
                                  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
                                  const startYesterday = startToday - 86400000;
                                  const startWeek = startToday - 6 * 86400000;
                                  if (p.value === "today") return t >= startToday;
                                  if (p.value === "yesterday") return t >= startYesterday && t < startToday;
                                  if (p.value === "week") return t >= startWeek;
                                  return true;
                              }).length;
                    const active = period === p.value;
                    return (
                        <button
                            key={p.value}
                            data-testid={`archive-period-${p.value}`}
                            onClick={() => setPeriod(p.value)}
                            className={`flex-1 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition-all ${
                                active
                                    ? "bg-snacky-orange text-white shadow-md"
                                    : "text-foreground hover:bg-orange-100"
                            }`}
                        >
                            {p.label}
                            <span className={`mr-1 text-[10px] ${active ? "opacity-90" : "opacity-60"}`}>({count})</span>
                        </button>
                    );
                })}
            </div>

            {filtered.length === 0 ? (
                <div className="bg-white rounded-2xl border border-orange-100 p-10 text-center">
                    <div className="h-16 w-16 mx-auto rounded-full bg-orange-50 flex items-center justify-center mb-3">
                        <History className="h-8 w-8 text-snacky-orange" />
                    </div>
                    <p className="text-muted-foreground font-bold">
                        {rows.length === 0 ? "السجل خاوي" : "ما كاينش طلبات فهاد الفترة"}
                    </p>
                    {rows.length === 0 && (
                        <p className="text-xs text-muted-foreground mt-1">
                            الطلبات اللي توصلهم غادي تظهر هنا فورا.
                        </p>
                    )}
                </div>
            ) : (
                Array.from(groups.entries()).map(([day, items]) => {
                    const dayTotal = items.reduce((s, r) => s + (r.total || 0), 0);
                    return (
                        <div key={day} className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <Calendar className="h-4 w-4 text-snacky-orange" />
                                    <span className="font-black text-sm">
                                        {(() => {
                                            try { return new Date(day).toLocaleDateString("ar-MA", { weekday: "long", day: "numeric", month: "long" }); }
                                            catch { return day; }
                                        })()}
                                    </span>
                                </div>
                                <div className="text-xs font-bold text-muted-foreground">
                                    {items.length} طلب · <span className="text-snacky-red font-black">{dayTotal.toFixed(0)} د</span>
                                </div>
                            </div>
                            <div className="space-y-2">
                                {items.map((r) => (
                                    <div
                                        key={r.id}
                                        data-testid={`delivery-archive-row-${r.order_id}`}
                                        className="bg-white rounded-2xl border border-orange-100 p-3 flex items-center gap-3"
                                    >
                                        <div className="h-10 w-10 rounded-xl bg-green-50 flex items-center justify-center flex-shrink-0">
                                            <CheckCircle2 className="h-5 w-5 text-green-600" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2">
                                                <span className="font-black text-sm" dir="ltr">
                                                    #{r.order_id.slice(0, 8).toUpperCase()}
                                                </span>
                                                <span className="text-[10px] bg-green-100 text-green-700 rounded-full px-1.5 py-0.5 font-bold">
                                                    تم
                                                </span>
                                            </div>
                                            <div className="text-xs text-muted-foreground truncate mt-0.5 flex items-center gap-1">
                                                <MapPin className="h-3 w-3" />
                                                {r.pickup_location || "—"}
                                            </div>
                                            <div className="text-[10px] text-muted-foreground mt-0.5">
                                                توصّل: {formatDateTime(r.delivered_at)}
                                            </div>
                                        </div>
                                        <div className="text-left">
                                            <div className="font-black text-snacky-red">
                                                {Number(r.total || 0).toFixed(0)} <span className="text-xs">د</span>
                                            </div>
                                            <div className="text-[10px] text-muted-foreground">
                                                {r.items_count || 0} منتج
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    );
                })
            )}
        </div>
    );
}
