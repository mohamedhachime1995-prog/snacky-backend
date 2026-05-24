import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import api, { formatApiErrorDetail } from "../lib/api";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import {
    Tabs, TabsList, TabsTrigger, TabsContent,
} from "../components/ui/tabs";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "../components/ui/select";
import {
    Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "../components/ui/dialog";
import {
    Truck, Home, LogOut, UtensilsCrossed, Bike, RefreshCw, Plus,
    Phone, KeyRound, Copy, Ban, CheckCircle2, Loader2, MapPin,
    Trophy, Clock, Wallet, Users, Package, AlertCircle, Activity,
    Trash2, MessageCircle, Link2, QrCode, RotateCcw, Percent, Edit2,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../context/AuthContext";
import { AppLogoMark } from "../context/AppSettingsContext";
import { MapContainer, TileLayer, Marker, Popup, Circle } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// Fix default marker icons (Leaflet bug with bundlers)
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
    iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
    shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

const agentIcon = L.divIcon({
    className: "snacky-agent-marker",
    html: `<div style="background:#f97316;color:#fff;border:3px solid #fff;border-radius:50%;width:36px;height:36px;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(0,0,0,.25);font-size:18px">🛵</div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
});

const refIcon = L.divIcon({
    className: "snacky-ref-marker",
    html: `<div style="background:#ef4444;color:#fff;border:3px solid #fff;border-radius:50%;width:32px;height:32px;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(0,0,0,.25);font-size:16px">🏪</div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
});

const DELIVERY_STATE_OPTIONS = [
    { value: "all", label: "الكل", chip: "bg-gray-100 text-gray-800 border-gray-200" },
    { value: "pending_pickup", label: "في انتظار الاستلام", chip: "bg-yellow-100 text-yellow-800 border-yellow-200" },
    { value: "in_delivery", label: "قيد التوصيل", chip: "bg-blue-100 text-blue-800 border-blue-200" },
    { value: "delivered", label: "تم التسليم", chip: "bg-green-100 text-green-800 border-green-200" },
    { value: "failed", label: "فشل/ملغي", chip: "bg-red-100 text-red-800 border-red-200" },
];
const STATE_MAP = Object.fromEntries(DELIVERY_STATE_OPTIONS.map((s) => [s.value, s]));

function formatRelative(iso) {
    if (!iso) return "—";
    try {
        const diff = (Date.now() - new Date(iso).getTime()) / 1000;
        if (diff < 60) return `قبل ${Math.floor(diff)}ث`;
        if (diff < 3600) return `قبل ${Math.floor(diff / 60)}د`;
        if (diff < 86400) return `قبل ${Math.floor(diff / 3600)}س`;
        return new Date(iso).toLocaleDateString("ar-MA");
    } catch { return "—"; }
}
function formatDateTime(iso) {
    try {
        return new Date(iso).toLocaleString("ar-MA", {
            month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
        });
    } catch { return iso || "—"; }
}

/** Build a wa.me deep link with prefilled OTP message. */
function buildWhatsAppLink(phone, otp) {
    let digits = String(phone || "").replace(/[^\d]/g, "");
    // Moroccan local format (0XXXXXXXXX, 10 digits) → strip leading 0, add 212
    if (digits.length === 10 && digits.startsWith("0")) {
        digits = "212" + digits.slice(1);
    }
    const deliveryUrl = `${window.location.origin}/delivery`;
    const lines = [
        "🛵 Snacky · منصة المندوبين",
        "",
        `كود الدخول ديالك: *${otp}*`,
        "",
        `الرابط: ${deliveryUrl}`,
        "",
        "الكود صالح 15 دقيقة فقط.",
    ];
    const text = encodeURIComponent(lines.join("\n"));
    return `https://wa.me/${digits}?text=${text}`;
}

export default function DeliveryAdminPage() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();

    return (
        <div className="min-h-screen bg-gradient-to-b from-blue-50/40 to-white">
            <header className="bg-white border-b border-blue-100 sticky top-0 z-30">
                <div className="container mx-auto px-4 md:px-8 py-3 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <AppLogoMark
                            fallback={
                                <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center shadow-md">
                                    <Truck className="h-5 w-5 text-white" strokeWidth={2.5} />
                                </div>
                            }
                        />
                        <div>
                            <div className="font-black text-lg leading-tight text-blue-700">
                                Snacky · Delivery
                            </div>
                            <div className="text-[11px] text-muted-foreground -mt-0.5">
                                منصة التوصيل
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <span className="hidden md:inline text-sm font-bold text-muted-foreground">
                            {user?.name}
                        </span>
                        <Button
                            data-testid="dadmin-back-admin"
                            onClick={() => navigate("/admin")}
                            variant="outline"
                            className="rounded-full border-2 border-orange-200 text-snacky-orange hover:bg-orange-50 font-bold h-10 px-3 md:px-4"
                        >
                            <UtensilsCrossed className="h-4 w-4 md:ml-1" />
                            <span className="hidden sm:inline">لوحة التحكم</span>
                        </Button>
                        <Button
                            data-testid="dadmin-back-home"
                            onClick={() => navigate("/")}
                            variant="outline"
                            className="rounded-full border-2 border-orange-200 text-snacky-orange hover:bg-orange-50 font-bold h-10 px-3 md:px-4"
                        >
                            <Home className="h-4 w-4 md:ml-1" />
                            <span className="hidden sm:inline">المتجر</span>
                        </Button>
                        <Button
                            data-testid="dadmin-logout"
                            onClick={async () => { await logout(); navigate("/login"); }}
                            variant="outline"
                            className="rounded-full border-2 border-snacky-red/40 text-snacky-red hover:bg-snacky-red hover:text-white font-bold h-10 px-3 md:px-4"
                        >
                            <LogOut className="h-4 w-4 md:ml-1" />
                            <span className="hidden sm:inline">خروج</span>
                        </Button>
                    </div>
                </div>
            </header>

            <div className="container mx-auto px-4 md:px-8 py-6 md:py-10">
                <div className="mb-6">
                    <h1 className="text-3xl sm:text-4xl font-black flex items-center gap-3">
                        <Truck className="h-8 w-8 text-blue-600" />
                        منصة التوصيل
                    </h1>
                    <p className="text-muted-foreground mt-1">
                        دير المندوبين، تابع التوصيلات والإحصائيات
                    </p>
                </div>

                <StatsRow />

                <Tabs defaultValue="orders" className="mt-6">
                    <TabsList
                        data-testid="dadmin-tabs"
                        className="bg-white border border-blue-100 rounded-2xl p-1.5 h-auto"
                    >
                        <TabsTrigger
                            value="orders"
                            data-testid="dadmin-tab-orders"
                            className="rounded-xl font-bold data-[state=active]:bg-blue-600 data-[state=active]:text-white data-[state=active]:shadow-md px-4 py-2"
                        >
                            <Package className="h-4 w-4 ml-1.5" />
                            الطلبات
                        </TabsTrigger>
                        <TabsTrigger
                            value="agents"
                            data-testid="dadmin-tab-agents"
                            className="rounded-xl font-bold data-[state=active]:bg-blue-600 data-[state=active]:text-white data-[state=active]:shadow-md px-4 py-2"
                        >
                            <Bike className="h-4 w-4 ml-1.5" />
                            المندوبين
                        </TabsTrigger>
                        <TabsTrigger
                            value="map"
                            data-testid="dadmin-tab-map"
                            className="rounded-xl font-bold data-[state=active]:bg-blue-600 data-[state=active]:text-white data-[state=active]:shadow-md px-4 py-2"
                        >
                            <MapPin className="h-4 w-4 ml-1.5" />
                            الخريطة المباشرة
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="orders" className="mt-6">
                        <DeliveryOrdersPanel />
                    </TabsContent>
                    <TabsContent value="agents" className="mt-6">
                        <DeliveryAgentsPanel />
                    </TabsContent>
                    <TabsContent value="map" className="mt-6">
                        <LiveMapPanel />
                    </TabsContent>
                </Tabs>
            </div>
        </div>
    );
}

/* -------------------- Stats Row -------------------- */
function StatsRow() {
    const [stats, setStats] = useState(null);

    const load = async () => {
        try {
            const { data } = await api.get("/admin/delivery/stats");
            setStats(data);
        } catch (e) {
            console.error(e);
        }
    };

    useEffect(() => {
        load();
        const id = setInterval(load, 30000);
        return () => clearInterval(id);
    }, []);

    const cards = [
        { label: "موصلة اليوم", value: stats?.delivered_today ?? "—", icon: <CheckCircle2 className="h-5 w-5" />, color: "from-green-400 to-green-600" },
        { label: "كاش اليوم (درهم)", value: stats?.total_cash_today != null ? Number(stats.total_cash_today).toFixed(0) : "—", icon: <Wallet className="h-5 w-5" />, color: "from-emerald-400 to-emerald-600" },
        { label: "متوسط وقت التوصيل (د)", value: stats?.avg_delivery_minutes ?? "—", icon: <Clock className="h-5 w-5" />, color: "from-orange-400 to-orange-600" },
        { label: "قيد التوصيل", value: stats?.in_delivery ?? "—", icon: <Activity className="h-5 w-5" />, color: "from-blue-400 to-blue-600" },
        { label: "في انتظار الاستلام", value: stats?.pending_pickup ?? "—", icon: <AlertCircle className="h-5 w-5" />, color: "from-yellow-400 to-yellow-600" },
        { label: "مندوبين Online", value: stats ? `${stats.online_agents}/${stats.total_agents}` : "—", icon: <Users className="h-5 w-5" />, color: "from-indigo-400 to-indigo-600" },
    ];

    return (
        <div className="space-y-4" data-testid="dadmin-stats">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {cards.map((c, i) => (
                    <div key={i} className="bg-white rounded-2xl border border-blue-100 p-4 snacky-card-shadow">
                        <div className={`h-10 w-10 rounded-xl bg-gradient-to-br ${c.color} text-white flex items-center justify-center mb-2 shadow`}>
                            {c.icon}
                        </div>
                        <div className="text-2xl font-black leading-none">{c.value}</div>
                        <div className="text-[11px] font-bold text-muted-foreground mt-1">{c.label}</div>
                    </div>
                ))}
            </div>
            {stats?.top_agent && (
                <div className="bg-gradient-to-l from-yellow-50 to-amber-50 border-2 border-amber-200 rounded-2xl p-4 flex items-center gap-3" data-testid="dadmin-top-agent">
                    <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shadow">
                        <Trophy className="h-6 w-6" />
                    </div>
                    <div className="flex-1">
                        <div className="text-[11px] font-bold text-amber-700 uppercase">🏆 أفضل مندوب اليوم</div>
                        <div className="font-black text-lg">{stats.top_agent.name}</div>
                        <div className="text-xs text-muted-foreground">
                            {stats.top_agent.count} طلب · {Number(stats.top_agent.cash).toFixed(0)} درهم
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

/* -------------------- Orders Panel -------------------- */
function DeliveryOrdersPanel() {
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState("all");

    const load = async () => {
        setLoading(true);
        try {
            const { data } = await api.get("/admin/delivery/orders");
            setOrders(data);
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
        const id = setInterval(load, 20000);
        return () => clearInterval(id);
    }, []);

    const filtered = useMemo(
        () => filter === "all" ? orders : orders.filter((o) => o.delivery_state === filter),
        [orders, filter]
    );

    return (
        <div className="bg-white rounded-3xl border border-blue-100 snacky-card-shadow overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 p-5 border-b border-blue-100">
                <div className="flex items-center gap-2">
                    <Package className="h-5 w-5 text-blue-600" />
                    <h2 className="text-lg font-black">طلبات التوصيل</h2>
                    <span className="text-xs font-bold text-muted-foreground bg-blue-50 rounded-full px-2.5 py-0.5">
                        {filtered.length}
                    </span>
                </div>
                <div className="flex items-center gap-2">
                    <Select value={filter} onValueChange={setFilter}>
                        <SelectTrigger
                            data-testid="dadmin-orders-filter"
                            className="rounded-full h-10 border-2 min-w-[160px]"
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {DELIVERY_STATE_OPTIONS.map((s) => (
                                <SelectItem key={s.value} value={s.value} data-testid={`dadmin-orders-filter-${s.value}`}>
                                    {s.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <Button
                        data-testid="dadmin-orders-refresh"
                        onClick={load}
                        variant="outline"
                        className="rounded-full h-10 w-10 p-0 border-2 border-blue-200 text-blue-600 hover:bg-blue-50"
                        aria-label="تحديث"
                    >
                        <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                    </Button>
                </div>
            </div>

            {loading && orders.length === 0 ? (
                <div className="flex justify-center py-16">
                    <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                </div>
            ) : filtered.length === 0 ? (
                <div className="text-center py-16 text-muted-foreground">
                    ما كاينش طلبات فهاد الفلتر
                </div>
            ) : (
                <div className="divide-y divide-blue-100" data-testid="dadmin-orders-list">
                    {filtered.map((o) => {
                        const state = STATE_MAP[o.delivery_state] || STATE_MAP.all;
                        return (
                            <div
                                key={o.id}
                                data-testid={`dadmin-order-${o.id}`}
                                className="p-4 hover:bg-blue-50/30 transition-colors"
                            >
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="font-black text-base" dir="ltr">
                                                #{o.id.slice(0, 8).toUpperCase()}
                                            </span>
                                            <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${state.chip}`}>
                                                {state.label}
                                            </span>
                                        </div>
                                        <div className="text-xs text-muted-foreground mt-1">
                                            {formatDateTime(o.created_at)}
                                        </div>
                                    </div>
                                    <div className="text-left">
                                        <div className="text-[10px] font-bold uppercase text-muted-foreground">المبلغ</div>
                                        <div className="text-xl font-black text-snacky-red">
                                            {Number(o.total).toFixed(0)} <span className="text-xs">د</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3 text-sm">
                                    <InfoBlock
                                        icon={<Bike className="h-3.5 w-3.5" />}
                                        label="المندوب"
                                        value={o.agent_name || <span className="italic text-muted-foreground">— لا يوجد بعد —</span>}
                                    />
                                    <InfoBlock
                                        icon={<MapPin className="h-3.5 w-3.5" />}
                                        label="نقطة الاستلام"
                                        value={o.pickup_location}
                                    />
                                    <InfoBlock
                                        icon={<Clock className="h-3.5 w-3.5" />}
                                        label={
                                            o.delivery_state === "delivered" ? "وقت التسليم" :
                                            o.delivery_state === "in_delivery" ? "تم القبول" :
                                            "وقت الاستلام"
                                        }
                                        value={
                                            o.delivery_state === "delivered" ? formatDateTime(o.delivered_at) :
                                            o.delivery_state === "in_delivery" ? formatRelative(o.accepted_at) :
                                            o.pickup_time
                                        }
                                    />
                                </div>

                                {o.delivery_state === "failed" && o.failed_reason && (
                                    <div className="mt-3 bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-xs">
                                        <span className="font-bold text-red-700">سبب الفشل:</span> {o.failed_reason}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

function InfoBlock({ icon, label, value }) {
    return (
        <div className="bg-blue-50/40 rounded-xl border border-blue-100 px-3 py-2">
            <div className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground flex items-center gap-1">
                <span className="text-blue-600">{icon}</span>
                {label}
            </div>
            <div className="text-sm font-bold text-foreground mt-0.5 truncate">
                {value}
            </div>
        </div>
    );
}

/* -------------------- Agents Panel -------------------- */
function DeliveryAgentsPanel() {
    const [agents, setAgents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [inviteOpen, setInviteOpen] = useState(false);
    const [inviteCode, setInviteCode] = useState(null);
    const [inviteLoading, setInviteLoading] = useState(false);
    const [name, setName] = useState("");
    const [phone, setPhone] = useState("");
    const [saving, setSaving] = useState(false);
    const [otpMap, setOtpMap] = useState({});
    const [commissionAgent, setCommissionAgent] = useState(null);
    const [commissionRate, setCommissionRate] = useState("");
    const [savingCommission, setSavingCommission] = useState(false);
    const [earningsOpen, setEarningsOpen] = useState(false);

    const load = async () => {
        setLoading(true);
        try {
            const { data } = await api.get("/admin/delivery/agents");
            setAgents(data);
            // Pull OTPs in parallel (legacy endpoint enriches with active_otp)
            const { data: legacy } = await api.get("/admin/delivery-agents");
            const m = {};
            for (const a of legacy) m[a.id] = a.active_otp || null;
            setOtpMap(m);
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
        const id = setInterval(load, 20000);
        return () => clearInterval(id);
    }, []);

    const create = async () => {
        if (!name.trim() || !phone.trim()) {
            toast.error("الاسم والهاتف إجباريان");
            return;
        }
        setSaving(true);
        try {
            await api.post("/admin/delivery-agents", { name: name.trim(), phone: phone.trim() });
            toast.success("تم إضافة المندوب");
            setName(""); setPhone(""); setDialogOpen(false);
            load();
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        } finally {
            setSaving(false);
        }
    };

    const toggleActive = async (agent) => {
        try {
            await api.patch(`/admin/delivery/agents/${agent.id}/active`, {
                is_active: !agent.is_active,
            });
            toast.success(agent.is_active ? "تم حظر المندوب" : "تم تفعيل المندوب");
            load();
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        }
    };

    const remove = async (agent) => {
        if (!window.confirm(`حذف المندوب "${agent.name}" نهائياً؟`)) return;
        try {
            await api.delete(`/admin/delivery-agents/${agent.id}`);
            toast.success("تم الحذف");
            load();
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        }
    };

    const openCommission = (agent) => {
        setCommissionAgent(agent);
        setCommissionRate(String(agent.commission_rate ?? 0));
    };

    const saveCommission = async () => {
        const rate = parseFloat(commissionRate);
        if (Number.isNaN(rate) || rate < 0 || rate > 100) {
            toast.error("النسبة خاصها تكون بين 0 و 100");
            return;
        }
        setSavingCommission(true);
        try {
            await api.patch(`/admin/delivery/agents/${commissionAgent.id}/commission`, {
                commission_rate: rate,
            });
            toast.success(`تم تحديد النسبة: ${rate}%`);
            setCommissionAgent(null);
            setCommissionRate("");
            load();
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        } finally {
            setSavingCommission(false);
        }
    };

    const copy = (text) => {
        navigator.clipboard.writeText(text);
        toast.success("تم النسخ");
    };

    const openInvite = async () => {
        setInviteOpen(true);
        if (inviteCode) return; // cached
        setInviteLoading(true);
        try {
            const { data } = await api.get("/admin/delivery/invite-code");
            setInviteCode(data.code);
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        } finally {
            setInviteLoading(false);
        }
    };

    const regenerateInvite = async () => {
        if (!window.confirm("تجديد الرابط؟ الرابط القديم ما يبقاش يخدم.")) return;
        setInviteLoading(true);
        try {
            const { data } = await api.post("/admin/delivery/invite-code/regenerate");
            setInviteCode(data.code);
            toast.success("تم تجديد الرابط");
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        } finally {
            setInviteLoading(false);
        }
    };

    const inviteUrl = inviteCode
        ? `${window.location.origin}/delivery-register/${inviteCode}`
        : "";

    const buildInviteWhatsAppLink = (url) => {
        const lines = [
            "🛵 Snacky · انضم لفريق المندوبين",
            "",
            "سجل برقم هاتفك ودخل مباشرة لمنطقة الطلبات:",
            url,
        ];
        return `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`;
    };

    return (
        <div className="bg-white rounded-3xl border border-blue-100 snacky-card-shadow overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 p-5 border-b border-blue-100">
                <div className="flex items-center gap-2">
                    <Bike className="h-5 w-5 text-blue-600" />
                    <h2 className="text-lg font-black">المندوبين</h2>
                    <span className="text-xs font-bold text-muted-foreground bg-blue-50 rounded-full px-2.5 py-0.5">
                        {agents.length}
                    </span>
                </div>
                <div className="flex items-center gap-2">
                    <Button onClick={load} variant="outline" className="rounded-full h-10 w-10 p-0 border-2 border-blue-200" aria-label="تحديث">
                        <RefreshCw className={`h-4 w-4 text-blue-600 ${loading ? "animate-spin" : ""}`} />
                    </Button>
                    <Button
                        data-testid="dadmin-earnings-btn"
                        onClick={() => setEarningsOpen(true)}
                        className="rounded-full bg-amber-600 hover:bg-amber-700 text-white font-bold h-10 px-4"
                    >
                        <Wallet className="h-4 w-4 ml-1" />
                        مستحقات المندوب
                    </Button>
                    <Button
                        data-testid="dadmin-invite-link-btn"
                        onClick={openInvite}
                        className="rounded-full bg-green-600 hover:bg-green-700 text-white font-bold h-10 px-4"
                    >
                        <Link2 className="h-4 w-4 ml-1" />
                        رابط تسجيل المندوب
                    </Button>
                    <Button
                        data-testid="dadmin-add-agent-btn"
                        onClick={() => setDialogOpen(true)}
                        className="rounded-full bg-blue-600 hover:bg-blue-700 text-white font-bold h-10 px-4"
                    >
                        <Plus className="h-4 w-4 ml-1" />
                        إضافة مندوب
                    </Button>
                </div>
            </div>

            {loading && agents.length === 0 ? (
                <div className="flex justify-center py-16">
                    <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                </div>
            ) : agents.length === 0 ? (
                <div className="text-center py-16 text-muted-foreground">
                    ما كاينش مندوبين بعد. زيد واحد باش يبدأ يتسلم الطلبات.
                </div>
            ) : (
                <div className="divide-y divide-blue-100" data-testid="dadmin-agents-list">
                    {agents.map((a) => {
                        const otp = otpMap[a.id];
                        const disabled = !a.is_active;
                        return (
                            <div
                                key={a.id}
                                data-testid={`dadmin-agent-${a.id}`}
                                className={`p-4 flex flex-wrap items-center gap-3 ${disabled ? "bg-red-50/30" : "hover:bg-blue-50/30"}`}
                            >
                                <div className="relative">
                                    <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center shadow">
                                        <Bike className="h-5 w-5 text-white" />
                                    </div>
                                    <span
                                        className={`absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full border-2 border-white ${a.online ? "bg-green-500" : "bg-gray-400"}`}
                                        title={a.online ? "Online" : "Offline"}
                                    />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-bold">{a.name}</span>
                                        <span className={`text-[10px] font-bold rounded-full px-2 py-0.5 border ${
                                            a.online ? "bg-green-100 text-green-700 border-green-200" :
                                                       "bg-gray-100 text-gray-600 border-gray-200"
                                        }`}>
                                            {a.online ? "● Online" : "Offline"}
                                        </span>
                                        {disabled && (
                                            <span className="text-[10px] font-bold rounded-full px-2 py-0.5 bg-red-100 text-red-700 border border-red-200">
                                                محظور
                                            </span>
                                        )}
                                    </div>
                                    <div className="text-xs text-muted-foreground flex items-center gap-3 mt-0.5" dir="ltr">
                                        <span className="flex items-center gap-1"><Phone className="h-3 w-3" /> {a.phone}</span>
                                        <span dir="rtl">طلبات اليوم: <b className="text-blue-600">{a.orders_today}</b></span>
                                        <span dir="rtl">سُلّمت: <b className="text-green-600">{a.delivered_today}</b></span>
                                    </div>
                                    <div
                                        className="text-xs flex items-center gap-3 mt-1 flex-wrap"
                                        dir="rtl"
                                        data-testid={`dadmin-agent-commission-${a.id}`}
                                    >
                                        <span className="inline-flex items-center gap-1 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5">
                                            <Percent className="h-3 w-3 text-amber-700" />
                                            <span className="font-bold text-amber-800">
                                                {Number(a.commission_rate ?? 0).toFixed(0)}%
                                            </span>
                                        </span>
                                        <span>
                                            مبيعات: <b className="text-blue-700" dir="ltr">{Number(a.total_sales ?? 0).toFixed(0)} د</b>
                                        </span>
                                        <span className="inline-flex items-center gap-1 bg-green-50 border border-green-200 rounded-full px-2.5 py-0.5">
                                            <Wallet className="h-3 w-3 text-green-700" />
                                            <span className="font-bold text-green-800">
                                                المستحقات: <span dir="ltr">{Number(a.commission_due ?? 0).toFixed(2)} د</span>
                                            </span>
                                        </span>
                                    </div>
                                    <div className="text-[10px] text-muted-foreground mt-0.5">
                                        آخر ظهور: {formatRelative(a.last_seen_at)}
                                    </div>
                                </div>

                                {otp ? (
                                    <div
                                        data-testid={`dadmin-agent-otp-${a.id}`}
                                        className="flex items-center gap-2 bg-yellow-50 border-2 border-yellow-200 rounded-2xl px-3 py-2"
                                    >
                                        <KeyRound className="h-4 w-4 text-yellow-700" />
                                        <div>
                                            <div className="text-[10px] font-bold text-yellow-700 uppercase">OTP</div>
                                            <div className="font-black text-base tracking-widest" dir="ltr">{otp}</div>
                                        </div>
                                        <button
                                            data-testid={`dadmin-agent-otp-copy-${a.id}`}
                                            onClick={() => copy(otp)}
                                            className="h-8 w-8 rounded-full hover:bg-yellow-200 flex items-center justify-center"
                                            aria-label="نسخ"
                                            title="نسخ"
                                        >
                                            <Copy className="h-3.5 w-3.5 text-yellow-700" />
                                        </button>
                                        <a
                                            data-testid={`dadmin-agent-otp-whatsapp-${a.id}`}
                                            href={buildWhatsAppLink(a.phone, otp)}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="h-8 w-8 rounded-full bg-green-500 hover:bg-green-600 text-white flex items-center justify-center shadow-sm"
                                            aria-label="إرسال عبر واتساب"
                                            title="إرسال عبر واتساب"
                                        >
                                            <MessageCircle className="h-4 w-4" />
                                        </a>
                                    </div>
                                ) : null}

                                <Button
                                    data-testid={`dadmin-agent-commission-edit-${a.id}`}
                                    onClick={() => openCommission(a)}
                                    variant="outline"
                                    className="rounded-full h-9 px-3 border-2 border-amber-200 text-amber-700 hover:bg-amber-50 font-bold text-xs"
                                >
                                    <Percent className="h-3.5 w-3.5 ml-1" />
                                    النسبة
                                </Button>
                                <Button
                                    data-testid={`dadmin-agent-toggle-${a.id}`}
                                    onClick={() => toggleActive(a)}
                                    variant="outline"
                                    className={`rounded-full h-9 px-3 border-2 font-bold text-xs ${
                                        a.is_active
                                            ? "border-red-200 text-red-600 hover:bg-red-50"
                                            : "border-green-200 text-green-600 hover:bg-green-50"
                                    }`}
                                >
                                    {a.is_active
                                        ? <><Ban className="h-3.5 w-3.5 ml-1" /> حظر</>
                                        : <><CheckCircle2 className="h-3.5 w-3.5 ml-1" /> تفعيل</>}
                                </Button>
                                <Button
                                    data-testid={`dadmin-agent-delete-${a.id}`}
                                    onClick={() => remove(a)}
                                    variant="outline"
                                    className="rounded-full h-9 w-9 p-0 border-2 border-snacky-red/30 text-snacky-red hover:bg-red-50"
                                    aria-label="حذف"
                                >
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            </div>
                        );
                    })}
                </div>
            )}

            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent dir="rtl" className="sm:max-w-md rounded-3xl">
                    <DialogHeader className="text-right">
                        <DialogTitle>إضافة مندوب جديد</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-3 py-2">
                        <div>
                            <Label className="font-bold text-sm mb-1.5">الاسم الكامل</Label>
                            <Input
                                data-testid="dadmin-agent-form-name"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="مثلاً: محمد المندوب"
                                className="rounded-xl border-2 h-11"
                            />
                        </div>
                        <div>
                            <Label className="font-bold text-sm mb-1.5">رقم الهاتف</Label>
                            <Input
                                data-testid="dadmin-agent-form-phone"
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                placeholder="+212 6 00 00 00 00"
                                dir="ltr"
                                className="rounded-xl border-2 h-11 text-right"
                            />
                        </div>
                        <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs">
                            💡 المندوب يدخل برقم هاتفه ويحصل على كود OTP. غادي يبان هنا فقائمة المندوبين بعد ما يطلبو، نسخو وصيفطو ليه فالواتساب.
                        </div>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button variant="outline" onClick={() => setDialogOpen(false)} className="rounded-full font-bold">
                            إلغاء
                        </Button>
                        <Button
                            data-testid="dadmin-agent-form-save"
                            onClick={create}
                            disabled={saving}
                            className="rounded-full bg-blue-600 hover:bg-blue-700 text-white font-bold"
                        >
                            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "إضافة"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Commission rate modal */}
            <Dialog open={!!commissionAgent} onOpenChange={(v) => !v && setCommissionAgent(null)}>
                <DialogContent dir="rtl" className="sm:max-w-md rounded-3xl" data-testid="dadmin-commission-dialog">
                    <DialogHeader className="text-right">
                        <DialogTitle className="flex items-center gap-2">
                            <Percent className="h-5 w-5 text-amber-600" />
                            نسبة العمولة — {commissionAgent?.name}
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-3 py-2">
                        <div>
                            <Label className="font-bold text-sm mb-1.5">النسبة المئوية (%)</Label>
                            <Input
                                data-testid="dadmin-commission-input"
                                type="number"
                                min="0"
                                max="100"
                                step="0.5"
                                value={commissionRate}
                                onChange={(e) => setCommissionRate(e.target.value)}
                                placeholder="مثلاً: 15"
                                className="rounded-xl border-2 h-11 text-lg font-black text-center"
                                dir="ltr"
                            />
                        </div>
                        {commissionAgent && (
                            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-sm space-y-1">
                                <div className="flex justify-between">
                                    <span>إجمالي المبيعات:</span>
                                    <b dir="ltr">{Number(commissionAgent.total_sales ?? 0).toFixed(2)} د</b>
                                </div>
                                <div className="flex justify-between border-t border-amber-300 pt-1 mt-1">
                                    <span className="font-black">المستحقات المحسوبة:</span>
                                    <b className="text-green-700 font-black" dir="ltr">
                                        {(Number(commissionAgent.total_sales ?? 0) * (parseFloat(commissionRate) || 0) / 100).toFixed(2)} د
                                    </b>
                                </div>
                            </div>
                        )}
                    </div>
                    <DialogFooter className="gap-2">
                        <Button
                            variant="outline"
                            onClick={() => setCommissionAgent(null)}
                            className="rounded-full font-bold"
                            data-testid="dadmin-commission-cancel"
                        >
                            إلغاء
                        </Button>
                        <Button
                            data-testid="dadmin-commission-save"
                            onClick={saveCommission}
                            disabled={savingCommission}
                            className="rounded-full bg-amber-600 hover:bg-amber-700 text-white font-bold"
                        >
                            {savingCommission ? <Loader2 className="h-4 w-4 animate-spin" /> : "حفظ النسبة"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Agent earnings (admin-only) */}
            <AgentEarningsDialog open={earningsOpen} onOpenChange={setEarningsOpen} />

            {/* Invite link modal */}
            <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
                <DialogContent dir="rtl" className="sm:max-w-lg rounded-3xl">
                    <DialogHeader className="text-right">
                        <DialogTitle className="flex items-center gap-2">
                            <Link2 className="h-5 w-5 text-green-600" />
                            رابط تسجيل المندوب
                        </DialogTitle>
                    </DialogHeader>

                    {inviteLoading && !inviteCode ? (
                        <div className="flex justify-center py-8">
                            <Loader2 className="h-8 w-8 animate-spin text-green-600" />
                        </div>
                    ) : (
                        <div className="space-y-4 py-2">
                            <p className="text-sm text-muted-foreground leading-relaxed">
                                أي مندوب يفتح هاد الرابط ويعمر اسمو ورقم هاتفو غادي يتسجل
                                أوتوماتيكيا فمطعمك ويدخل مباشرة لمنطقة الطلبات.
                            </p>

                            {/* QR Code */}
                            <div className="flex justify-center">
                                <div className="bg-white rounded-2xl border-2 border-green-100 p-3 shadow-sm">
                                    <img
                                        data-testid="dadmin-invite-qr"
                                        src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(inviteUrl)}`}
                                        alt="QR Code"
                                        className="h-44 w-44"
                                    />
                                </div>
                            </div>

                            {/* The URL */}
                            <div className="bg-green-50 border-2 border-green-200 rounded-2xl p-3">
                                <div className="text-[10px] font-bold text-green-700 uppercase mb-1">
                                    الرابط
                                </div>
                                <div
                                    data-testid="dadmin-invite-url"
                                    className="font-bold text-sm break-all"
                                    dir="ltr"
                                >
                                    {inviteUrl}
                                </div>
                            </div>

                            {/* Actions */}
                            <div className="flex flex-wrap gap-2">
                                <Button
                                    data-testid="dadmin-invite-copy"
                                    onClick={() => copy(inviteUrl)}
                                    className="flex-1 rounded-full bg-green-600 hover:bg-green-700 text-white font-bold h-11"
                                >
                                    <Copy className="h-4 w-4 ml-1" />
                                    نسخ الرابط
                                </Button>
                                <a
                                    data-testid="dadmin-invite-whatsapp"
                                    href={buildInviteWhatsAppLink(inviteUrl)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex-1 inline-flex items-center justify-center rounded-full bg-green-500 hover:bg-green-600 text-white font-bold h-11 px-4"
                                >
                                    <MessageCircle className="h-4 w-4 ml-1" />
                                    عبر واتساب
                                </a>
                                <Button
                                    data-testid="dadmin-invite-regenerate"
                                    onClick={regenerateInvite}
                                    disabled={inviteLoading}
                                    variant="outline"
                                    className="rounded-full border-2 border-orange-200 text-snacky-orange hover:bg-orange-50 font-bold h-11 px-4"
                                >
                                    {inviteLoading ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                        <RotateCcw className="h-4 w-4 ml-1" />
                                    )}
                                    تجديد
                                </Button>
                            </div>

                            <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-3 text-xs leading-relaxed">
                                💡 <b>نصيحة:</b> صيفط الرابط للمندوب فواتساب، أو اطبع الـ QR وحطو فالمحل ليمسحوه بكاميرا الهاتف. ملي تجدد الرابط، القديم ما يبقاش يخدم.
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}

/* -------------------- Live Map Panel -------------------- */
function LiveMapPanel() {
    const [live, setLive] = useState(null);
    const [loading, setLoading] = useState(true);

    const load = async () => {
        try {
            const { data } = await api.get("/admin/delivery/live");
            setLive(data);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
        const id = setInterval(load, 30000);
        return () => clearInterval(id);
    }, []);

    const center = live ? [live.reference_lat, live.reference_lon] : [32.374, -6.3199];

    return (
        <div className="bg-white rounded-3xl border border-blue-100 snacky-card-shadow overflow-hidden">
            <div className="flex items-center justify-between gap-3 p-5 border-b border-blue-100">
                <div className="flex items-center gap-2">
                    <MapPin className="h-5 w-5 text-blue-600" />
                    <h2 className="text-lg font-black">الخريطة المباشرة</h2>
                    {live && (
                        <span className="text-xs font-bold text-muted-foreground bg-blue-50 rounded-full px-2.5 py-0.5">
                            {live.agents.length} مندوب Online
                        </span>
                    )}
                </div>
                <Button
                    data-testid="dadmin-map-refresh"
                    onClick={load}
                    variant="outline"
                    className="rounded-full h-10 w-10 p-0 border-2 border-blue-200 text-blue-600 hover:bg-blue-50"
                    aria-label="تحديث"
                >
                    <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                </Button>
            </div>

            <div className="h-[500px] w-full" data-testid="dadmin-map-container">
                <MapContainer
                    center={center}
                    zoom={14}
                    scrollWheelZoom
                    style={{ height: "100%", width: "100%" }}
                >
                    <TileLayer
                        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />
                    {/* Reference (university / store) */}
                    {live && (
                        <>
                            <Marker position={center} icon={refIcon}>
                                <Popup>
                                    <div className="text-sm font-bold">🏪 Snacky · جامعة السلطان مولاي سليمان</div>
                                </Popup>
                            </Marker>
                            <Circle
                                center={center}
                                radius={3000}
                                pathOptions={{ color: "#f97316", fillColor: "#f97316", fillOpacity: 0.05, weight: 2, dashArray: "6 6" }}
                            />
                        </>
                    )}
                    {/* Online agents */}
                    {live?.agents.map((a) => (
                        <Marker key={a.id} position={[a.lat, a.lon]} icon={agentIcon}>
                            <Popup>
                                <div className="space-y-1 text-sm">
                                    <div className="font-bold">{a.name}</div>
                                    <div className="text-xs" dir="ltr">{a.phone}</div>
                                    <div className="text-xs">
                                        طلبات نشطة: <b>{a.active_orders}</b>
                                    </div>
                                    <div className="text-[10px] text-muted-foreground">
                                        آخر ظهور: {formatRelative(a.last_seen_at)}
                                    </div>
                                </div>
                            </Popup>
                        </Marker>
                    ))}
                </MapContainer>
            </div>

            <div className="p-4 border-t border-blue-100 bg-blue-50/40 flex flex-wrap items-center gap-4 text-xs">
                <div className="flex items-center gap-1.5">
                    <span className="inline-block h-3 w-3 rounded-full bg-orange-500 border border-white shadow"></span>
                    <span>مندوب Online (مع GPS مفعل)</span>
                </div>
                <div className="flex items-center gap-1.5">
                    <span className="inline-block h-3 w-3 rounded-full bg-red-500 border border-white shadow"></span>
                    <span>مقر Snacky (الجامعة)</span>
                </div>
                <div className="flex items-center gap-1.5">
                    <span className="inline-block h-3 w-3 rounded-full border-2 border-dashed border-orange-500"></span>
                    <span>منطقة التوصيل (3 كم)</span>
                </div>
                <div className="text-muted-foreground italic mr-auto">
                    تحديث تلقائي كل 30 ثانية
                </div>
            </div>
        </div>
    );
}


function formatDateTimeAr(iso) {
    if (!iso) return "—";
    try {
        const d = new Date(iso);
        return d.toLocaleString("ar-MA", {
            year: "numeric", month: "2-digit", day: "2-digit",
            hour: "2-digit", minute: "2-digit",
        });
    } catch {
        return iso;
    }
}

function AgentEarningsDialog({ open, onOpenChange }) {
    const [tab, setTab] = useState("current");
    const [current, setCurrent] = useState([]);
    const [archive, setArchive] = useState([]);
    const [loading, setLoading] = useState(false);
    const [archiving, setArchiving] = useState(false);

    const loadCurrent = async () => {
        setLoading(true);
        try {
            const { data } = await api.get("/admin/agents/earnings");
            setCurrent(data || []);
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        } finally {
            setLoading(false);
        }
    };

    const loadArchive = async () => {
        setLoading(true);
        try {
            const { data } = await api.get("/admin/agents/earnings/archive");
            setArchive(data || []);
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!open) return;
        if (tab === "current") loadCurrent();
        else loadArchive();
    }, [open, tab]);

    const archiveAll = async () => {
        if (!window.confirm("أرشفة المستحقات الحالية وتصفير العداد لكل المندوبين؟")) return;
        setArchiving(true);
        try {
            const { data } = await api.post("/admin/agents/earnings/archive", {});
            toast.success(`تمت أرشفة ${data.archived_count} سجل`);
            loadCurrent();
            setTab("archive");
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        } finally {
            setArchiving(false);
        }
    };

    const archiveOne = async (row) => {
        if (!window.confirm(`أرشفة مستحقات ${row.agent_name}؟ غادي يتصفر العداد ديالو.`)) return;
        try {
            await api.post("/admin/agents/earnings/archive", { agent_id: row.agent_id });
            toast.success("تمت الأرشفة");
            loadCurrent();
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        }
    };

    const deleteRecord = async (id) => {
        if (!window.confirm("حذف هاد السجل نهائياً؟")) return;
        try {
            await api.delete(`/admin/agents/earnings/archive/${id}`);
            toast.success("تم الحذف");
            loadArchive();
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        }
    };

    const totalDue = current.reduce((s, r) => s + (r.commission_due || 0), 0);
    const archiveTotalDue = archive.reduce((s, r) => s + (r.commission_due || 0), 0);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                dir="rtl"
                className="sm:max-w-3xl rounded-3xl max-h-[90vh] overflow-y-auto"
                data-testid="agent-earnings-dialog"
            >
                <DialogHeader className="text-right">
                    <DialogTitle className="flex items-center gap-2 text-xl">
                        <Wallet className="h-6 w-6 text-amber-600" />
                        مستحقات المندوبين
                    </DialogTitle>
                </DialogHeader>

                <Tabs value={tab} onValueChange={setTab} className="mt-2">
                    <TabsList className="bg-amber-50 rounded-full p-1 h-auto">
                        <TabsTrigger
                            value="current"
                            className="rounded-full px-4 py-1.5 data-[state=active]:bg-amber-600 data-[state=active]:text-white font-bold"
                            data-testid="earnings-tab-current"
                        >
                            الحالية ({current.filter((r) => r.orders_count > 0).length})
                        </TabsTrigger>
                        <TabsTrigger
                            value="archive"
                            className="rounded-full px-4 py-1.5 data-[state=active]:bg-amber-600 data-[state=active]:text-white font-bold"
                            data-testid="earnings-tab-archive"
                        >
                            الأرشيف ({archive.length})
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="current" className="mt-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3 bg-amber-50 border border-amber-200 rounded-2xl p-3">
                            <div>
                                <div className="text-xs text-amber-700 font-bold">إجمالي المستحقات المعلقة</div>
                                <div
                                    className="text-2xl font-black text-amber-800"
                                    dir="ltr"
                                    data-testid="earnings-current-total"
                                >
                                    {totalDue.toFixed(2)} د
                                </div>
                            </div>
                            <Button
                                onClick={archiveAll}
                                disabled={archiving || current.every((r) => r.orders_count === 0)}
                                className="rounded-full bg-amber-600 hover:bg-amber-700 text-white font-bold"
                                data-testid="earnings-archive-all"
                            >
                                {archiving ? <Loader2 className="h-4 w-4 animate-spin ml-1" /> : <Activity className="h-4 w-4 ml-1" />}
                                أرشفة الجميع
                            </Button>
                        </div>

                        {loading ? (
                            <div className="text-center py-8"><Loader2 className="h-6 w-6 animate-spin inline text-amber-600" /></div>
                        ) : current.length === 0 ? (
                            <div className="text-center py-8 text-muted-foreground text-sm">ما كاين حتى مندوب.</div>
                        ) : (
                            <div className="space-y-2" data-testid="earnings-current-list">
                                {current.map((r) => (
                                    <div
                                        key={r.agent_id}
                                        data-testid={`earnings-row-${r.agent_id}`}
                                        className={`border rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3 ${
                                            r.orders_count > 0 ? "bg-white border-amber-200" : "bg-gray-50 border-gray-200"
                                        }`}
                                    >
                                        <div className="flex-1 min-w-[180px]">
                                            <div className="font-bold flex items-center gap-2">
                                                <Bike className="h-4 w-4 text-blue-600" />
                                                {r.agent_name}
                                                <span className="text-[10px] font-bold rounded-full px-2 py-0.5 bg-amber-100 text-amber-700 border border-amber-200">
                                                    {Number(r.commission_rate || 0).toFixed(0)}%
                                                </span>
                                            </div>
                                            <div className="text-xs text-muted-foreground mt-0.5" dir="ltr">{r.agent_phone}</div>
                                            <div className="text-[10px] text-muted-foreground mt-0.5">
                                                منذ: {r.since ? formatDateTimeAr(r.since) : "البداية"}
                                            </div>
                                        </div>
                                        <div className="text-center min-w-[80px]">
                                            <div className="text-[10px] font-bold text-muted-foreground">طلبات</div>
                                            <div className="text-lg font-black text-blue-700">{r.orders_count}</div>
                                        </div>
                                        <div className="text-center min-w-[100px]">
                                            <div className="text-[10px] font-bold text-muted-foreground">مبيعات</div>
                                            <div className="text-lg font-black" dir="ltr">{Number(r.total_sales).toFixed(0)} د</div>
                                        </div>
                                        <div className="text-center min-w-[110px] bg-green-50 border border-green-200 rounded-xl px-3 py-1">
                                            <div className="text-[10px] font-bold text-green-700">المستحقات</div>
                                            <div className="text-xl font-black text-green-800" dir="ltr">{Number(r.commission_due).toFixed(2)} د</div>
                                        </div>
                                        <Button
                                            onClick={() => archiveOne(r)}
                                            disabled={r.orders_count === 0}
                                            variant="outline"
                                            className="rounded-full h-9 px-3 border-2 border-amber-300 text-amber-700 font-bold text-xs disabled:opacity-40"
                                            data-testid={`earnings-archive-one-${r.agent_id}`}
                                        >
                                            أرشفة
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </TabsContent>

                    <TabsContent value="archive" className="mt-4 space-y-3">
                        <div className="bg-green-50 border border-green-200 rounded-2xl p-3">
                            <div className="text-xs text-green-700 font-bold">إجمالي المؤرشف</div>
                            <div
                                className="text-2xl font-black text-green-800"
                                dir="ltr"
                                data-testid="earnings-archive-total"
                            >
                                {archiveTotalDue.toFixed(2)} د
                            </div>
                        </div>

                        {loading ? (
                            <div className="text-center py-8"><Loader2 className="h-6 w-6 animate-spin inline text-amber-600" /></div>
                        ) : archive.length === 0 ? (
                            <div className="text-center py-8 text-muted-foreground text-sm">ما كاين حتى سجل مؤرشف.</div>
                        ) : (
                            <div className="space-y-2" data-testid="earnings-archive-list">
                                {archive.map((r) => (
                                    <div
                                        key={r.id}
                                        data-testid={`earnings-archive-row-${r.id}`}
                                        className="bg-white border border-gray-200 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3"
                                    >
                                        <div className="flex-1 min-w-[180px]">
                                            <div className="font-bold flex items-center gap-2">
                                                <Bike className="h-4 w-4 text-blue-600" />
                                                {r.agent_name}
                                                <span className="text-[10px] font-bold rounded-full px-2 py-0.5 bg-amber-100 text-amber-700 border border-amber-200">
                                                    {Number(r.commission_rate || 0).toFixed(0)}%
                                                </span>
                                            </div>
                                            <div className="text-[10px] text-muted-foreground mt-0.5">
                                                أرشفة: {formatDateTimeAr(r.archived_at)}
                                            </div>
                                        </div>
                                        <div className="text-center min-w-[80px]">
                                            <div className="text-[10px] font-bold text-muted-foreground">طلبات</div>
                                            <div className="text-lg font-black text-blue-700">{r.orders_count}</div>
                                        </div>
                                        <div className="text-center min-w-[100px]">
                                            <div className="text-[10px] font-bold text-muted-foreground">مبيعات</div>
                                            <div className="text-lg font-black" dir="ltr">{Number(r.total_sales).toFixed(0)} د</div>
                                        </div>
                                        <div className="text-center min-w-[110px] bg-green-50 border border-green-200 rounded-xl px-3 py-1">
                                            <div className="text-[10px] font-bold text-green-700">المبلغ</div>
                                            <div className="text-xl font-black text-green-800" dir="ltr">{Number(r.commission_due).toFixed(2)} د</div>
                                        </div>
                                        <Button
                                            onClick={() => deleteRecord(r.id)}
                                            variant="outline"
                                            className="rounded-full h-9 w-9 p-0 border-2 border-snacky-red/30 text-snacky-red hover:bg-red-50"
                                            data-testid={`earnings-archive-delete-${r.id}`}
                                            aria-label="حذف"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </TabsContent>
                </Tabs>
            </DialogContent>
        </Dialog>
    );
}
