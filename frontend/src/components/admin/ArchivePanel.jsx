import { useEffect, useState } from "react";
import api, { formatApiErrorDetail } from "../../lib/api";
import { Button } from "../ui/button";
import {
    Archive, RefreshCw, Loader2, Calendar, TrendingUp, Receipt,
    Trophy, ChevronDown, ChevronUp, Banknote, ShoppingBag, User,
    Phone, MapPin, Clock, Trash2, Bike, Wallet, Percent, Printer,
} from "lucide-react";
import { toast } from "sonner";
import {
    Tabs, TabsList, TabsTrigger, TabsContent,
} from "../ui/tabs";
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "../ui/alert-dialog";

function formatDateTime(iso) {
    try {
        return new Date(iso).toLocaleString("ar-MA", {
            year: "numeric", month: "short", day: "numeric",
            hour: "2-digit", minute: "2-digit",
        });
    } catch { return iso || "—"; }
}
function formatDate(s) {
    try { return new Date(s).toLocaleDateString("ar-MA", { weekday: "long", year: "numeric", month: "long", day: "numeric" }); }
    catch { return s; }
}

const STATUS_LABEL = {
    pending: "قيد التحضير",
    confirmed: "مؤكد",
    ready: "جاهز للتسليم",
    completed: "تم التوصيل",
    cancelled: "ملغي",
};

export default function ArchivePanel({ refreshKey = 0 }) {
    const [snapshots, setSnapshots] = useState([]);
    const [loading, setLoading] = useState(true);
    const [expanded, setExpanded] = useState(null);
    const [details, setDetails] = useState({});
    const [loadingDetail, setLoadingDetail] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);

    const load = async () => {
        setLoading(true);
        try {
            const { data } = await api.get("/admin/archive");
            setSnapshots(data);
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { load(); }, [refreshKey]);

    const openSnapshot = async (snap) => {
        if (expanded === snap.id) {
            setExpanded(null);
            return;
        }
        setExpanded(snap.id);
        if (details[snap.id]) return;
        setLoadingDetail(snap.id);
        try {
            const { data } = await api.get(`/admin/archive/${snap.id}`);
            setDetails((prev) => ({ ...prev, [snap.id]: data }));
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        } finally {
            setLoadingDetail(null);
        }
    };

    const confirmDelete = async () => {
        if (!deleteTarget) return;
        try {
            await api.delete(`/admin/archive/${deleteTarget.id}`);
            toast.success("تم حذف الأرشيف");
            setDeleteTarget(null);
            load();
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        }
    };

    return (
        <div className="bg-white rounded-3xl border border-orange-100 snacky-card-shadow overflow-hidden">
            <Tabs defaultValue="orders" className="w-full">
                <div className="flex flex-wrap items-center justify-between gap-3 p-5 border-b border-orange-100">
                    <div className="flex items-center gap-2">
                        <Archive className="h-5 w-5 text-snacky-orange" />
                        <h2 className="text-lg font-black">الأرشيف</h2>
                    </div>
                    <TabsList className="bg-orange-50 rounded-full p-1 h-auto">
                        <TabsTrigger
                            value="orders"
                            className="rounded-full px-4 py-1.5 data-[state=active]:bg-snacky-orange data-[state=active]:text-white font-bold text-xs"
                            data-testid="archive-tab-orders"
                        >
                            <Archive className="h-3.5 w-3.5 ml-1 inline" />
                            أرشيف الطلبات ({snapshots.length})
                        </TabsTrigger>
                        <TabsTrigger
                            value="earnings"
                            className="rounded-full px-4 py-1.5 data-[state=active]:bg-amber-600 data-[state=active]:text-white font-bold text-xs"
                            data-testid="archive-tab-earnings"
                        >
                            <Wallet className="h-3.5 w-3.5 ml-1 inline" />
                            مستحقات المندوبين
                        </TabsTrigger>
                    </TabsList>
                    <Button
                        data-testid="archive-refresh"
                        onClick={load}
                        variant="outline"
                        className="rounded-full h-10 w-10 p-0 border-2 border-orange-200 text-snacky-orange hover:bg-orange-50"
                        aria-label="تحديث"
                    >
                        <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                    </Button>
                </div>

                <TabsContent value="orders" className="mt-0">

            {loading && snapshots.length === 0 ? (
                <div className="flex justify-center py-16">
                    <Loader2 className="h-8 w-8 animate-spin text-snacky-orange" />
                </div>
            ) : snapshots.length === 0 ? (
                <div className="text-center py-20">
                    <Archive className="h-12 w-12 text-orange-200 mx-auto mb-3" />
                    <div className="text-muted-foreground">ما كاينش أرشيف بعد.</div>
                    <div className="text-xs text-muted-foreground mt-1">
                        دير "أرشفة اليوم" من فوق فآخر النهار باش يبدا الأرشيف.
                    </div>
                </div>
            ) : (
                <div className="divide-y divide-orange-100" data-testid="archive-list">
                    {snapshots.map((s) => {
                        const isOpen = expanded === s.id;
                        const stats = s.stats || {};
                        return (
                            <div key={s.id} data-testid={`archive-row-${s.id}`}>
                                <div
                                    onClick={() => openSnapshot(s)}
                                    role="button"
                                    tabIndex={0}
                                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && openSnapshot(s)}
                                    className="w-full text-right p-4 sm:p-5 hover:bg-orange-50/40 transition-colors flex items-center gap-4 cursor-pointer"
                                >
                                    <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-snacky-orange to-snacky-red flex flex-col items-center justify-center text-white shadow flex-shrink-0">
                                        <Calendar className="h-4 w-4" />
                                        <span className="text-[10px] font-black mt-0.5">{s.label?.split("-")[2] || "—"}</span>
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="font-black text-base sm:text-lg">{formatDate(s.label)}</div>
                                        <div className="text-xs text-muted-foreground mt-0.5">
                                            أرشف: {formatDateTime(s.archived_at)} {s.archived_by_name ? `· بواسطة ${s.archived_by_name}` : ""}
                                        </div>
                                    </div>
                                    <div className="hidden sm:flex items-center gap-4 text-sm">
                                        <Stat icon={<Receipt className="h-4 w-4" />} label="طلبات" value={stats.order_count ?? 0} />
                                        <Stat icon={<TrendingUp className="h-4 w-4" />} label="المداخيل" value={`${Number(stats.total_revenue || 0).toFixed(0)} د`} highlight />
                                    </div>
                                    {/* Delete trash button (admin only — backend enforces) */}
                                    <button
                                        data-testid={`archive-row-delete-${s.id}`}
                                        onClick={(e) => { e.stopPropagation(); setDeleteTarget(s); }}
                                        className="h-10 w-10 rounded-full hover:bg-red-50 text-snacky-red flex items-center justify-center transition-colors flex-shrink-0 border border-transparent hover:border-red-200"
                                        aria-label="حذف أرشيف اليوم"
                                        title={`حذف أرشيف ${s.label}`}
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </button>
                                    {isOpen ? <ChevronUp className="h-5 w-5 text-snacky-orange flex-shrink-0" /> : <ChevronDown className="h-5 w-5 text-muted-foreground flex-shrink-0" />}
                                </div>

                                {isOpen && (
                                    <div className="bg-orange-50/40 border-t border-orange-100 px-4 sm:px-6 py-5 space-y-5">
                                        {loadingDetail === s.id && !details[s.id] ? (
                                            <div className="flex justify-center py-6">
                                                <Loader2 className="h-6 w-6 animate-spin text-snacky-orange" />
                                            </div>
                                        ) : (
                                            <SnapshotDetail
                                                snapshot={s}
                                                detail={details[s.id]}
                                                onDelete={() => setDeleteTarget(s)}
                                            />
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

                </TabsContent>

                <TabsContent value="earnings" className="mt-0">
                    <AgentEarningsArchiveTab />
                </TabsContent>
            </Tabs>

            <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
                <AlertDialogContent dir="rtl" className="rounded-3xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-right flex items-center gap-2">
                            <Trash2 className="h-5 w-5 text-snacky-red" />
                            حذف الأرشيف
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-right leading-relaxed">
                            واش متأكد بغيتي تمسح أرشيف نهار <b dir="ltr" className="inline-block mx-1">{deleteTarget?.label}</b>؟
                            <br />
                            <span className="text-snacky-red font-bold">هاد العملية ما كترجعش.</span>
                            <br />
                            <span className="block mt-2 text-xs text-muted-foreground">
                                غادي تمسح {deleteTarget?.stats?.order_count ?? 0} طلب + كل الإحصائيات ديال هاد النهار فقط. باقي النهارات ما يتمسحوش.
                            </span>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="gap-2">
                        <AlertDialogCancel className="rounded-full font-bold">إلغاء</AlertDialogCancel>
                        <AlertDialogAction
                            data-testid="archive-delete-confirm"
                            onClick={confirmDelete}
                            className="rounded-full bg-snacky-red hover:bg-red-700 font-bold"
                        >
                            مسح نهائي
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

function Stat({ icon, label, value, highlight }) {
    return (
        <div className="flex items-center gap-1.5">
            <span className={highlight ? "text-snacky-red" : "text-snacky-orange"}>{icon}</span>
            <div className="leading-tight">
                <div className="text-[10px] font-bold text-muted-foreground uppercase">{label}</div>
                <div className={`font-black ${highlight ? "text-snacky-red" : "text-foreground"}`}>{value}</div>
            </div>
        </div>
    );
}

function SnapshotDetail({ snapshot, detail, onDelete }) {
    const stats = snapshot.stats || {};
    const orders = detail?.orders || [];

    const statusEntries = Object.entries(stats.by_status || {});
    const topItems = stats.top_items || [];
    const agents = stats.agents || [];

    return (
        <div className="space-y-5">
            {/* KPIs row */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <Kpi
                    icon={<Receipt />}
                    label="عدد الطلبات"
                    value={stats.order_count ?? 0}
                    color="from-orange-400 to-orange-600"
                />
                <Kpi
                    icon={<Banknote />}
                    label="إجمالي المداخيل"
                    value={`${Number(stats.total_revenue || 0).toFixed(0)} د`}
                    color="from-red-400 to-red-600"
                />
                <Kpi
                    icon={<TrendingUp />}
                    label="المكتمل"
                    value={`${Number(stats.completed_revenue || 0).toFixed(0)} د`}
                    color="from-green-400 to-green-600"
                />
                <Kpi
                    icon={<ShoppingBag />}
                    label="منتجات مباعة"
                    value={topItems.reduce((s, i) => s + (i.qty || 0), 0)}
                    color="from-blue-400 to-blue-600"
                />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Status breakdown */}
                <Box title="حسب الحالة">
                    {statusEntries.length === 0 ? (
                        <Empty>لا توجد بيانات</Empty>
                    ) : (
                        <ul className="space-y-1.5 text-sm">
                            {statusEntries.map(([s, n]) => (
                                <li key={s} className="flex justify-between">
                                    <span className="font-bold">{STATUS_LABEL[s] || s}</span>
                                    <span className="font-black text-snacky-orange">{n}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </Box>

                {/* Top items */}
                <Box title="أكثر المنتجات مبيعاً">
                    {topItems.length === 0 ? (
                        <Empty>لا توجد بيانات</Empty>
                    ) : (
                        <ul className="space-y-1.5 text-sm">
                            {topItems.slice(0, 6).map((it, i) => (
                                <li key={i} className="flex justify-between">
                                    <span className="font-bold truncate flex items-center gap-1">
                                        <span className={`text-[10px] rounded-full px-1.5 py-0.5 ${i === 0 ? "bg-yellow-100 text-yellow-700" : "bg-orange-100 text-orange-700"}`}>
                                            #{i + 1}
                                        </span>
                                        {it.name}
                                    </span>
                                    <span className="font-black text-snacky-orange">{it.qty}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </Box>

                {/* Agents */}
                <Box title="أداء المندوبين">
                    {agents.length === 0 ? (
                        <Empty>ما كانش توصيل اليوم</Empty>
                    ) : (
                        <ul className="space-y-1.5 text-sm">
                            {agents.map((a, i) => (
                                <li key={i} className="flex justify-between items-center">
                                    <span className="font-bold flex items-center gap-1 truncate">
                                        {i === 0 && stats.top_agent ? <Trophy className="h-3.5 w-3.5 text-yellow-500" /> : <Bike className="h-3.5 w-3.5 text-snacky-orange" />}
                                        {a.name}
                                    </span>
                                    <span className="text-xs">
                                        <span className="font-black">{a.count}</span> طلب · {Number(a.cash || 0).toFixed(0)} د
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </Box>
            </div>

            {/* Orders list */}
            <div className="bg-white rounded-2xl border border-orange-100">
                <div className="px-4 py-2 bg-orange-50/60 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-snacky-orange-dark border-b border-orange-100">
                    <Receipt className="h-3.5 w-3.5" />
                    قائمة الطلبات ({orders.length})
                </div>
                <div className="max-h-96 overflow-y-auto divide-y divide-orange-100">
                    {orders.length === 0 ? (
                        <Empty>ما كاينش طلبات</Empty>
                    ) : orders.map((o) => (
                        <div key={o.id} data-testid={`archive-order-${o.id}`} className="p-3 text-sm">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-black" dir="ltr">#{o.id.slice(0, 8).toUpperCase()}</span>
                                    <span className="text-xs bg-orange-100 text-orange-700 font-bold rounded-full px-2 py-0.5">
                                        {STATUS_LABEL[o.status] || o.status}
                                    </span>
                                </div>
                                <div className="font-black text-snacky-red">
                                    {Number(o.total || 0).toFixed(0)} درهم
                                </div>
                            </div>
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs text-muted-foreground mt-1">
                                <Inline icon={<User className="h-3 w-3" />}>{o.user_name || "—"}</Inline>
                                <Inline icon={<Phone className="h-3 w-3" />}>{o.user_phone || "—"}</Inline>
                                <Inline icon={<MapPin className="h-3 w-3" />}>{o.pickup_location}</Inline>
                                <Inline icon={<Clock className="h-3 w-3" />}>{o.pickup_time}</Inline>
                                {o.agent_name && (
                                    <Inline icon={<Bike className="h-3 w-3" />}>المندوب: {o.agent_name}</Inline>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            <div className="flex justify-end">
                <Button
                    data-testid={`archive-delete-${snapshot.id}`}
                    onClick={onDelete}
                    variant="outline"
                    className="rounded-full border-2 border-red-200 text-red-600 hover:bg-red-50 font-bold h-9 px-4 text-xs"
                >
                    <Trash2 className="h-3.5 w-3.5 ml-1" />
                    حذف هذا الأرشيف نهائياً
                </Button>
            </div>
        </div>
    );
}

function Kpi({ icon, label, value, color }) {
    return (
        <div className="bg-white rounded-2xl border border-orange-100 p-4 shadow-sm">
            <div className={`h-9 w-9 rounded-xl bg-gradient-to-br ${color} text-white flex items-center justify-center mb-2 shadow`}>
                <span className="h-5 w-5 inline-flex items-center justify-center">{icon}</span>
            </div>
            <div className="text-xl font-black leading-none">{value}</div>
            <div className="text-[10px] font-bold text-muted-foreground mt-1">{label}</div>
        </div>
    );
}

function Box({ title, children }) {
    return (
        <div className="bg-white rounded-2xl border border-orange-100 p-4">
            <div className="text-xs font-black uppercase tracking-wide text-snacky-orange-dark mb-3">
                {title}
            </div>
            {children}
        </div>
    );
}

function Empty({ children }) {
    return (
        <div className="text-center py-4 text-xs text-muted-foreground italic">
            {children}
        </div>
    );
}

function Inline({ icon, children }) {
    return (
        <span className="flex items-center gap-1 truncate">
            <span className="text-snacky-orange">{icon}</span>
            {children}
        </span>
    );
}


function AgentEarningsArchiveTab() {
    const [records, setRecords] = useState([]);
    const [loading, setLoading] = useState(true);
    const [deleteTarget, setDeleteTarget] = useState(null);

    const load = async () => {
        setLoading(true);
        try {
            const { data } = await api.get("/admin/agents/earnings/archive");
            setRecords(data || []);
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { load(); }, []);

    const confirmDelete = async () => {
        if (!deleteTarget) return;
        try {
            await api.delete(`/admin/agents/earnings/archive/${deleteTarget.id}`);
            toast.success("تم حذف السجل");
            setDeleteTarget(null);
            load();
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        }
    };

    // Group by agent for a clean summary
    const totalDue = records.reduce((s, r) => s + (r.commission_due || 0), 0);
    const byAgent = records.reduce((m, r) => {
        const k = r.agent_id;
        if (!m[k]) m[k] = { name: r.agent_name, count: 0, sum: 0 };
        m[k].count += 1;
        m[k].sum += (r.commission_due || 0);
        return m;
    }, {});

    return (
        <div>
            <div className="px-5 pt-4 pb-3 border-b border-amber-100 bg-amber-50/40">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <div className="text-xs text-amber-700 font-bold">إجمالي المستحقات المؤرشفة</div>
                        <div
                            className="text-2xl font-black text-amber-800"
                            dir="ltr"
                            data-testid="archive-earnings-total"
                        >
                            {totalDue.toFixed(2)} د
                        </div>
                    </div>
                    {records.length > 0 && (
                        <Button
                            data-testid="archive-earnings-export-pdf"
                            onClick={() => window.open("/admin/earnings/print", "_blank", "noopener,noreferrer")}
                            className="rounded-full bg-amber-600 hover:bg-amber-700 text-white font-bold"
                        >
                            <Printer className="h-4 w-4 ml-2" />
                            تصدير PDF
                        </Button>
                    )}
                    {Object.keys(byAgent).length > 0 && (
                        <div className="flex flex-wrap gap-2">
                            {Object.entries(byAgent).map(([id, info]) => (
                                <div
                                    key={id}
                                    className="bg-white border border-amber-200 rounded-2xl px-3 py-1.5 text-xs"
                                    data-testid={`archive-earnings-summary-${id}`}
                                >
                                    <div className="font-bold flex items-center gap-1">
                                        <Bike className="h-3 w-3 text-blue-600" />
                                        {info.name}
                                    </div>
                                    <div className="text-amber-800 font-black" dir="ltr">
                                        {info.sum.toFixed(2)} د · {info.count} سجل
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {loading && records.length === 0 ? (
                <div className="flex justify-center py-16">
                    <Loader2 className="h-8 w-8 animate-spin text-amber-600" />
                </div>
            ) : records.length === 0 ? (
                <div className="text-center py-20">
                    <Wallet className="h-12 w-12 text-amber-200 mx-auto mb-3" />
                    <div className="text-muted-foreground">ما كاينش سجلات مؤرشفة بعد.</div>
                    <div className="text-xs text-muted-foreground mt-1">
                        من صفحة "إدارة المندوبين" → "مستحقات المندوب" → "أرشفة"، تظهر هنا.
                    </div>
                </div>
            ) : (
                <div className="divide-y divide-amber-100" data-testid="archive-earnings-list">
                    {records.map((r) => (
                        <div
                            key={r.id}
                            data-testid={`archive-earnings-row-${r.id}`}
                            className="p-4 sm:p-5 flex flex-wrap items-center gap-3 hover:bg-amber-50/40 transition-colors"
                        >
                            <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center text-white shadow flex-shrink-0">
                                <Bike className="h-5 w-5" />
                            </div>
                            <div className="flex-1 min-w-[180px]">
                                <div className="font-bold flex items-center gap-2 flex-wrap">
                                    {r.agent_name}
                                    <span className="text-[10px] font-bold rounded-full px-2 py-0.5 bg-amber-100 text-amber-700 border border-amber-200 inline-flex items-center gap-1">
                                        <Percent className="h-2.5 w-2.5" />
                                        {Number(r.commission_rate || 0).toFixed(0)}%
                                    </span>
                                </div>
                                <div className="text-xs text-muted-foreground mt-0.5" dir="ltr">{r.agent_phone}</div>
                                <div className="text-[10px] text-muted-foreground mt-0.5">
                                    أرشفة: {formatDateTime(r.archived_at)}
                                </div>
                            </div>
                            <div className="text-center min-w-[70px]">
                                <div className="text-[10px] font-bold text-muted-foreground">طلبات</div>
                                <div className="text-lg font-black text-blue-700">{r.orders_count}</div>
                            </div>
                            <div className="text-center min-w-[90px]">
                                <div className="text-[10px] font-bold text-muted-foreground">مبيعات</div>
                                <div className="text-base font-black" dir="ltr">{Number(r.total_sales).toFixed(0)} د</div>
                            </div>
                            <div className="text-center min-w-[110px] bg-green-50 border border-green-200 rounded-xl px-3 py-1">
                                <div className="text-[10px] font-bold text-green-700">المستحقات</div>
                                <div className="text-xl font-black text-green-800" dir="ltr">{Number(r.commission_due).toFixed(2)} د</div>
                            </div>
                            <button
                                data-testid={`archive-earnings-delete-${r.id}`}
                                onClick={() => setDeleteTarget(r)}
                                className="h-10 w-10 rounded-full hover:bg-red-50 text-snacky-red flex items-center justify-center transition-colors border border-transparent hover:border-red-200"
                                aria-label="حذف"
                                title="حذف هذا السجل"
                            >
                                <Trash2 className="h-4 w-4" />
                            </button>
                        </div>
                    ))}
                </div>
            )}

            <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
                <AlertDialogContent dir="rtl" className="rounded-3xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-right flex items-center gap-2">
                            <Trash2 className="h-5 w-5 text-snacky-red" />
                            حذف سجل المستحقات
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-right leading-relaxed">
                            واش متأكد بغيتي تمسح سجل مستحقات <b className="inline-block mx-1">{deleteTarget?.agent_name}</b>
                            بمبلغ <b dir="ltr" className="inline-block mx-1">{Number(deleteTarget?.commission_due || 0).toFixed(2)} د</b>؟
                            <br />
                            <span className="text-snacky-red font-bold">هاد العملية ما كترجعش.</span>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="gap-2">
                        <AlertDialogCancel className="rounded-full font-bold">إلغاء</AlertDialogCancel>
                        <AlertDialogAction
                            data-testid="archive-earnings-delete-confirm"
                            onClick={confirmDelete}
                            className="rounded-full bg-snacky-red hover:bg-red-700 font-bold"
                        >
                            مسح نهائي
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
