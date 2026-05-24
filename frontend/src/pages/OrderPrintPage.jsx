import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api, { formatApiErrorDetail } from "../lib/api";
import { Loader2, Printer, ArrowRight, UtensilsCrossed } from "lucide-react";
import { Button } from "../components/ui/button";
import { useAuth } from "../context/AuthContext";
import { useAppSettings, AppLogoMark } from "../context/AppSettingsContext";

const STATUS_LABELS = {
    pending: "قيد التحضير",
    confirmed: "مؤكد",
    ready: "جاهز للتسليم",
    completed: "تم التوصيل",
    cancelled: "ملغي",
};

function fmtDate(iso) {
    try {
        const d = new Date(iso);
        return {
            date: d.toLocaleDateString("ar-MA", { year: "numeric", month: "2-digit", day: "2-digit" }),
            time: d.toLocaleTimeString("ar-MA", { hour: "2-digit", minute: "2-digit" }),
        };
    } catch {
        return { date: iso, time: "" };
    }
}

export default function OrderPrintPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { user, loading: authLoading } = useAuth();
    const { app_name } = useAppSettings();
    const [order, setOrder] = useState(null);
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
                const { data } = await api.get(`/admin/orders/${id}`);
                setOrder(data);
                // Auto-trigger print dialog after content renders
                setTimeout(() => window.print(), 500);
            } catch (e) {
                setError(formatApiErrorDetail(e.response?.data?.detail) || "فشل تحميل الطلب");
            } finally {
                setLoading(false);
            }
        })();
    }, [id, user, authLoading, navigate]);

    if (loading || authLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <Loader2 className="h-10 w-10 animate-spin text-snacky-orange" />
            </div>
        );
    }

    if (error || !order) {
        return (
            <div className="min-h-screen flex items-center justify-center p-4">
                <div className="text-center">
                    <p className="text-snacky-red font-bold mb-4">{error || "الطلب غير موجود"}</p>
                    <Button onClick={() => window.close()} className="rounded-full bg-snacky-orange text-white">
                        إغلاق
                    </Button>
                </div>
            </div>
        );
    }

    const { date, time } = fmtDate(order.created_at);
    const orderNo = order.daily_number ?? order.id.slice(0, 6).toUpperCase();
    // Show "جاهز للتسليم" when printed (auto-set ready by backend) or already ready/completed
    const status = STATUS_LABELS[order.status] || order.status;

    return (
        <div className="print-root min-h-screen bg-gray-100 print:bg-white">
            {/* Toolbar (hidden when printing) */}
            <div className="no-print sticky top-0 z-10 bg-white border-b border-gray-200 shadow-sm">
                <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between">
                    <Button
                        onClick={() => window.close()}
                        variant="outline"
                        className="rounded-full font-bold border-2"
                        data-testid="ticket-close-btn"
                    >
                        <ArrowRight className="h-4 w-4 ml-1 rotate-180" />
                        إغلاق
                    </Button>
                    <Button
                        onClick={() => window.print()}
                        className="rounded-full bg-snacky-orange hover:bg-snacky-orange-dark text-white font-bold"
                        data-testid="ticket-print-btn"
                    >
                        <Printer className="h-4 w-4 ml-2" />
                        طباعة
                    </Button>
                </div>
            </div>

            {/* Receipt */}
            <div className="max-w-2xl mx-auto p-6 print:p-0">
                <div
                    className="receipt bg-white print:shadow-none shadow-lg rounded-xl print:rounded-none overflow-hidden"
                    data-testid="order-ticket"
                >
                    {/* Header — restaurant identity */}
                    <header className="text-center px-6 py-5 border-b-2 border-dashed border-gray-300">
                        <div className="flex items-center justify-center gap-2 mb-2">
                            <AppLogoMark
                                sizeClass="h-10 w-10"
                                roundedClass="rounded-2xl"
                                fallback={
                                    <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-snacky-orange to-snacky-red flex items-center justify-center">
                                        <UtensilsCrossed className="h-5 w-5 text-white" />
                                    </div>
                                }
                            />
                            <h1 className="text-3xl font-black text-snacky-orange" data-testid="ticket-brand">
                                {app_name || "Snacky"}
                            </h1>
                        </div>
                        <p className="text-xs text-gray-700 font-bold">طاكوس · ساندويتش · باستيشيو · مشروبات</p>
                        <p className="text-[10px] text-gray-500 mt-1">جامعة السلطان مولاي سليمان · بني ملال</p>
                    </header>

                    {/* Order # + date + status */}
                    <section className="text-center px-6 py-3 border-b border-dashed border-gray-300">
                        <div className="text-xs text-gray-600 font-bold">رقم الطلب</div>
                        <div
                            className="text-4xl font-black tracking-wider"
                            dir="ltr"
                            data-testid="ticket-order-number"
                        >
                            #{orderNo}
                        </div>
                        <div className="flex justify-between text-xs mt-2 text-gray-700">
                            <span>{date}</span>
                            <span dir="ltr">{time}</span>
                        </div>
                        <div
                            className="mt-2 inline-block bg-green-100 text-green-700 font-bold rounded-full px-3 py-0.5 text-xs"
                            data-testid="ticket-status"
                        >
                            {status}
                        </div>
                    </section>

                    {/* Customer info */}
                    <section className="px-6 py-3 border-b border-dashed border-gray-300 text-sm space-y-1">
                        <Row label="الاسم" value={order.user_name || "—"} testid="ticket-customer-name" />
                        <Row label="الهاتف" value={order.user_phone || "—"} ltr testid="ticket-customer-phone" />
                        <Row label="نقطة الاستلام" value={order.pickup_location || "—"} testid="ticket-pickup-location" />
                        <Row label="وقت الاستلام" value={order.pickup_time || "—"} ltr testid="ticket-pickup-time" />
                    </section>

                    {/* Items */}
                    <section className="px-6 py-3 border-b border-dashed border-gray-300" data-testid="ticket-items">
                        <div className="text-xs font-bold text-gray-500 mb-2 uppercase tracking-wider">
                            تفاصيل الطلب
                        </div>
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="text-xs text-gray-500 border-b border-gray-200">
                                    <th className="text-right pb-1 font-bold">المنتج</th>
                                    <th className="text-center pb-1 font-bold w-12">الكمية</th>
                                    <th className="text-left pb-1 font-bold w-20">المبلغ</th>
                                </tr>
                            </thead>
                            <tbody>
                                {(order.items || []).map((it, i) => (
                                    <tr
                                        key={i}
                                        className="border-b border-gray-100 last:border-0"
                                        data-testid={`ticket-item-${i}`}
                                    >
                                        <td className="py-1.5 align-top">
                                            <div className="font-bold">{it.name}</div>
                                            {it.sauce && (
                                                <div className="text-[10px] text-gray-500">+ {it.sauce}</div>
                                            )}
                                            <div className="text-[10px] text-gray-500">
                                                {it.price} د/وحدة
                                            </div>
                                        </td>
                                        <td className="text-center font-bold align-top py-1.5">
                                            {it.quantity}
                                        </td>
                                        <td className="text-left font-bold align-top py-1.5" dir="ltr">
                                            {(it.price * it.quantity).toFixed(0)} د
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </section>

                    {/* Total + payment */}
                    <section className="px-6 py-4 border-b-2 border-dashed border-gray-400 bg-gray-50">
                        <div className="flex justify-between items-baseline">
                            <span className="text-lg font-black">المجموع</span>
                            <div
                                className="text-2xl font-black text-snacky-red"
                                dir="ltr"
                                data-testid="ticket-total"
                            >
                                {Number(order.total).toFixed(0)} درهم
                            </div>
                        </div>
                        <div className="mt-2 text-xs text-center font-bold text-gray-700">
                            💵 الدفع عند الاستلام
                        </div>
                    </section>

                    {/* Footer */}
                    <footer className="text-center px-6 py-4 text-[10px] text-gray-500 space-y-1">
                        <p className="font-bold text-gray-700">شكراً لطلبك من Snacky 🧡</p>
                        <p>يرجى الاحتفاظ بهذا الإيصال</p>
                        <p className="pt-1">www.snacky.ma</p>
                    </footer>
                </div>
            </div>

            {/* Print styles */}
            <style>{`
                @media screen {
                    .receipt { max-width: 480px; margin: 0 auto; }
                }
                @media print {
                    @page {
                        size: 80mm auto;
                        margin: 0;
                    }
                    html, body {
                        background: white !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        height: auto !important;
                        min-height: 0 !important;
                    }
                    .no-print { display: none !important; }
                    .print-root {
                        background: white !important;
                        padding: 0 !important;
                        margin: 0 !important;
                        min-height: 0 !important;
                        height: auto !important;
                    }
                    .print-root > div {
                        padding: 0 !important;
                        margin: 0 !important;
                    }
                    .receipt {
                        max-width: 74mm !important;
                        box-shadow: none !important;
                        border-radius: 0 !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        page-break-after: avoid !important;
                        break-after: avoid !important;
                    }
                    .receipt section, .receipt header, .receipt footer {
                        padding-left: 3mm !important;
                        padding-right: 3mm !important;
                    }
                    .receipt footer {
                        padding-top: 2mm !important;
                        padding-bottom: 1mm !important;
                    }
                    .receipt > *:last-child {
                        margin-bottom: 0 !important;
                        padding-bottom: 1mm !important;
                    }
                    .receipt * { color: #000 !important; }
                    .receipt .text-snacky-orange,
                    .receipt .text-snacky-orange-dark,
                    .receipt .text-snacky-red { color: #000 !important; }
                    .receipt h1 { font-size: 22px !important; }
                }
                /* A4 fallback when user picks A4 in print dialog */
                @media print and (min-width: 150mm) {
                    @page { size: A4; margin: 15mm; }
                    .receipt { max-width: 100mm !important; margin: 0 auto !important; }
                }
            `}</style>
        </div>
    );
}

function Row({ label, value, ltr, testid }) {
    return (
        <div className="flex justify-between gap-2">
            <span className="text-gray-600 text-xs font-bold flex-shrink-0">{label}:</span>
            <span
                className="font-bold text-left flex-1"
                dir={ltr ? "ltr" : "rtl"}
                style={{ textAlign: ltr ? "left" : "right" }}
                data-testid={testid}
            >
                {value}
            </span>
        </div>
    );
}
