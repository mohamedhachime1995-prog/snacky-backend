import { useEffect, useState } from "react";
import api, { formatApiErrorDetail } from "../lib/api";
import { Loader2, Printer, ArrowRight, Wallet, UtensilsCrossed } from "lucide-react";
import { Button } from "../components/ui/button";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";
import { useAppSettings, AppLogoMark } from "../context/AppSettingsContext";

function fmt(iso) {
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

export default function AgentEarningsPrintPage() {
    const navigate = useNavigate();
    const { user, loading: authLoading } = useAuth();
    const { app_name } = useAppSettings();
    const [records, setRecords] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        if (authLoading) return;
        if (!user || user.role !== "admin") {
            navigate("/admin/login", { replace: true });
            return;
        }
        (async () => {
            try {
                const { data } = await api.get("/admin/agents/earnings/archive");
                setRecords(data || []);
                // Auto-trigger print dialog after data renders
                setTimeout(() => window.print(), 600);
            } catch (e) {
                setError(formatApiErrorDetail(e.response?.data?.detail) || "فشل تحميل الأرشيف");
            } finally {
                setLoading(false);
            }
        })();
    }, [user, authLoading, navigate]);

    if (loading || authLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <Loader2 className="h-10 w-10 animate-spin text-amber-600" />
            </div>
        );
    }

    if (error) {
        return (
            <div className="min-h-screen flex items-center justify-center p-4">
                <p className="text-snacky-red font-bold">{error}</p>
            </div>
        );
    }

    // Group records by agent
    const byAgent = records.reduce((m, r) => {
        const k = r.agent_id;
        if (!m[k]) m[k] = {
            agent_id: k,
            agent_name: r.agent_name,
            agent_phone: r.agent_phone,
            commission_rate: r.commission_rate,
            records: [],
            sum_due: 0,
            sum_sales: 0,
            sum_orders: 0,
        };
        m[k].records.push(r);
        m[k].sum_due += (r.commission_due || 0);
        m[k].sum_sales += (r.total_sales || 0);
        m[k].sum_orders += (r.orders_count || 0);
        return m;
    }, {});
    const agents = Object.values(byAgent).sort((a, b) => b.sum_due - a.sum_due);
    const grandTotal = records.reduce((s, r) => s + (r.commission_due || 0), 0);
    const grandSales = records.reduce((s, r) => s + (r.total_sales || 0), 0);
    const grandOrders = records.reduce((s, r) => s + (r.orders_count || 0), 0);
    const today = new Date().toLocaleDateString("ar-MA", {
        weekday: "long", year: "numeric", month: "long", day: "numeric",
    });

    return (
        <div className="print-root min-h-screen bg-gray-100 print:bg-white" dir="rtl">
            {/* Toolbar (hidden when printing) */}
            <div className="no-print sticky top-0 z-10 bg-white border-b border-gray-200 shadow-sm">
                <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
                    <Button
                        onClick={() => window.close()}
                        variant="outline"
                        className="rounded-full font-bold border-2"
                        data-testid="earnings-print-close"
                    >
                        <ArrowRight className="h-4 w-4 ml-1 rotate-180" />
                        إغلاق
                    </Button>
                    <Button
                        onClick={() => window.print()}
                        className="rounded-full bg-amber-600 hover:bg-amber-700 text-white font-bold"
                        data-testid="earnings-print-trigger"
                    >
                        <Printer className="h-4 w-4 ml-2" />
                        طباعة / حفظ PDF
                    </Button>
                </div>
                <div className="max-w-4xl mx-auto px-4 pb-3 text-center text-xs text-muted-foreground">
                    💡 فـ نافذة الطباعة، اختار <b>"Save as PDF"</b> كـ destination باش تحفظ التقرير كـ ملف PDF
                </div>
            </div>

            {/* Report */}
            <div className="max-w-4xl mx-auto p-6 print:p-0">
                <div className="bg-white print:shadow-none shadow-lg rounded-xl print:rounded-none p-8 print:p-0">
                    {/* Header */}
                    <header className="flex items-center justify-between border-b-2 border-amber-300 pb-4 mb-6">
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <AppLogoMark
                                    sizeClass="h-12 w-12"
                                    roundedClass="rounded-2xl"
                                    fallback={
                                        <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-snacky-orange to-snacky-red flex items-center justify-center">
                                            <UtensilsCrossed className="h-6 w-6 text-white" />
                                        </div>
                                    }
                                />
                                <div>
                                    <h1 className="text-2xl font-black text-snacky-orange">{app_name || "Snacky"}</h1>
                                    <p className="text-xs text-gray-600">طاكوس · ساندويتش · باستيشيو</p>
                                </div>
                            </div>
                        </div>
                        <div className="text-left">
                            <h2 className="text-xl font-black flex items-center gap-2 justify-end">
                                <Wallet className="h-5 w-5 text-amber-600" />
                                كشف مستحقات المندوبين
                            </h2>
                            <p className="text-xs text-gray-600 mt-1">تاريخ الطباعة: {today}</p>
                            <p className="text-xs text-gray-600">عدد السجلات: {records.length}</p>
                        </div>
                    </header>

                    {/* Grand summary */}
                    <section className="grid grid-cols-3 gap-3 mb-6">
                        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-3 text-center">
                            <div className="text-xs font-bold text-blue-700">عدد الطلبات</div>
                            <div className="text-2xl font-black text-blue-800">{grandOrders}</div>
                        </div>
                        <div className="bg-gray-50 border border-gray-200 rounded-2xl p-3 text-center">
                            <div className="text-xs font-bold text-gray-700">إجمالي المبيعات</div>
                            <div className="text-2xl font-black text-gray-800" dir="ltr">{grandSales.toFixed(0)} د</div>
                        </div>
                        <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-3 text-center">
                            <div className="text-xs font-bold text-amber-700">إجمالي المستحقات</div>
                            <div className="text-2xl font-black text-amber-800" dir="ltr">{grandTotal.toFixed(2)} د</div>
                        </div>
                    </section>

                    {/* Per agent */}
                    {agents.length === 0 ? (
                        <div className="text-center py-12 text-gray-500">ما كاينش سجلات مؤرشفة.</div>
                    ) : (
                        agents.map((ag) => (
                            <section key={ag.agent_id} className="mb-6 border border-amber-200 rounded-2xl overflow-hidden print:break-inside-avoid">
                                <div className="bg-amber-50 px-4 py-3 border-b border-amber-200 flex items-center justify-between">
                                    <div>
                                        <div className="font-black text-base">{ag.agent_name}</div>
                                        <div className="text-xs text-gray-600" dir="ltr">{ag.agent_phone}</div>
                                    </div>
                                    <div className="text-left">
                                        <div className="text-xs text-amber-700 font-bold">المجموع</div>
                                        <div className="text-lg font-black text-amber-800" dir="ltr">{ag.sum_due.toFixed(2)} د</div>
                                    </div>
                                </div>
                                <table className="w-full text-sm">
                                    <thead className="bg-gray-50">
                                        <tr className="text-xs text-gray-600">
                                            <th className="text-right px-3 py-2 font-bold">تاريخ الأرشفة</th>
                                            <th className="text-center px-3 py-2 font-bold">طلبات</th>
                                            <th className="text-center px-3 py-2 font-bold">مبيعات</th>
                                            <th className="text-center px-3 py-2 font-bold">نسبة %</th>
                                            <th className="text-left px-3 py-2 font-bold">المستحقات</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {ag.records.map((r) => (
                                            <tr key={r.id} className="border-t border-gray-100">
                                                <td className="px-3 py-2">{fmt(r.archived_at)}</td>
                                                <td className="text-center px-3 py-2 font-bold">{r.orders_count}</td>
                                                <td className="text-center px-3 py-2 font-bold" dir="ltr">{Number(r.total_sales).toFixed(0)} د</td>
                                                <td className="text-center px-3 py-2 font-bold">{Number(r.commission_rate || 0).toFixed(0)}%</td>
                                                <td className="text-left px-3 py-2 font-black text-amber-800" dir="ltr">{Number(r.commission_due).toFixed(2)} د</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                    <tfoot className="bg-amber-50 border-t-2 border-amber-300">
                                        <tr>
                                            <td className="px-3 py-2 font-black">المجموع ({ag.records.length} سجل)</td>
                                            <td className="text-center px-3 py-2 font-black text-blue-700">{ag.sum_orders}</td>
                                            <td className="text-center px-3 py-2 font-black" dir="ltr">{ag.sum_sales.toFixed(0)} د</td>
                                            <td></td>
                                            <td className="text-left px-3 py-2 font-black text-amber-800" dir="ltr">{ag.sum_due.toFixed(2)} د</td>
                                        </tr>
                                    </tfoot>
                                </table>
                            </section>
                        ))
                    )}

                    {/* Footer */}
                    <footer className="text-center text-xs text-gray-500 mt-8 pt-4 border-t border-gray-200">
                        <p>هذا كشف رسمي صادر من نظام Snacky · {today}</p>
                        <p className="mt-1">www.snacky.ma</p>
                    </footer>
                </div>
            </div>

            <style>{`
                @media print {
                    @page { size: A4; margin: 12mm; }
                    html, body { background: white !important; }
                    .no-print { display: none !important; }
                    .print-root { background: white !important; padding: 0 !important; }
                    .print\\:break-inside-avoid { break-inside: avoid; page-break-inside: avoid; }
                    table { font-size: 11px !important; }
                }
            `}</style>
        </div>
    );
}
