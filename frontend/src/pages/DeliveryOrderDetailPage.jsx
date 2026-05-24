import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api, { formatApiErrorDetail } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import {
    Loader2, ChevronLeft, MapPin, Phone, User, Navigation,
    CheckCircle2, XCircle, Banknote, Receipt,
} from "lucide-react";
import { toast } from "sonner";

export default function DeliveryOrderDetailPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { user, loading: authLoading } = useAuth();
    const [order, setOrder] = useState(null);
    const [loading, setLoading] = useState(true);
    const [paidAmount, setPaidAmount] = useState("");
    const [failReason, setFailReason] = useState("");
    const [showFailForm, setShowFailForm] = useState(false);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (authLoading) return;
        if (!user || user.role !== "delivery") {
            navigate("/delivery/login", { replace: true });
            return;
        }
        (async () => {
            try {
                const { data } = await api.get("/delivery/my-orders");
                const o = data.find((x) => x.id === id);
                if (!o) {
                    toast.error("الطلب غير موجود في طلباتك");
                    navigate("/delivery");
                    return;
                }
                setOrder(o);
                setPaidAmount(String(Number(o.total).toFixed(0)));
            } catch (e) {
                toast.error(formatApiErrorDetail(e.response?.data?.detail));
                navigate("/delivery");
            } finally {
                setLoading(false);
            }
        })();
    }, [id, user, authLoading, navigate]);

    const openMaps = () => {
        if (!order) return;
        const query = encodeURIComponent(
            `${order.pickup_location}, جامعة السلطان مولاي سليمان, بني ملال`
        );
        window.open(`https://www.google.com/maps/search/?api=1&query=${query}`, "_blank");
    };

    const callCustomer = () => {
        if (!order?.user_phone) return;
        window.location.href = `tel:${order.user_phone}`;
    };

    const deliver = async () => {
        setBusy(true);
        try {
            const payload = {};
            if (paidAmount) payload.paid_amount = parseFloat(paidAmount);
            await api.post(`/delivery/orders/${id}/deliver`, payload);
            toast.success("تم تسجيل تسليم الطلب 🎉");
            navigate("/delivery");
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        } finally {
            setBusy(false);
        }
    };

    const fail = async () => {
        setBusy(true);
        try {
            await api.post(`/delivery/orders/${id}/fail`, { reason: failReason });
            toast.success("تم تسجيل فشل التسليم");
            navigate("/delivery");
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        } finally {
            setBusy(false);
        }
    };

    if (loading || authLoading || !order) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <Loader2 className="h-10 w-10 animate-spin text-snacky-orange" />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gradient-to-b from-orange-50/40 to-white pb-10">
            <header className="bg-white border-b border-orange-100 sticky top-0 z-20">
                <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
                    <button
                        onClick={() => navigate("/delivery")}
                        className="h-10 w-10 rounded-full bg-orange-50 hover:bg-orange-100 flex items-center justify-center"
                        aria-label="رجوع"
                    >
                        <ChevronLeft className="h-5 w-5 rotate-180 text-snacky-orange" />
                    </button>
                    <div>
                        <div className="font-black text-base" dir="ltr">
                            #{order.id.slice(0, 8).toUpperCase()}
                        </div>
                        <div className="text-[11px] text-muted-foreground">تفاصيل التسليم</div>
                    </div>
                </div>
            </header>

            <div className="max-w-2xl mx-auto px-4 py-4 space-y-4">
                {/* Customer card */}
                <div className="bg-white rounded-2xl border border-orange-100 p-4 space-y-3">
                    <h3 className="font-black text-sm text-snacky-orange-dark uppercase tracking-wider">
                        معلومات الزبون
                    </h3>
                    <div className="space-y-2 text-sm">
                        <div className="flex items-center gap-2">
                            <User className="h-4 w-4 text-snacky-orange flex-shrink-0" />
                            <span className="font-bold text-lg">{order.user_name}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <MapPin className="h-4 w-4 text-snacky-orange flex-shrink-0" />
                            <span className="font-bold flex-1">{order.pickup_location}</span>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        <Button
                            data-testid="delivery-call-btn"
                            onClick={callCustomer}
                            className="rounded-full h-12 bg-green-600 hover:bg-green-700 text-white font-bold shadow"
                        >
                            <Phone className="h-4 w-4 ml-2" />
                            اتصل بالزبون
                        </Button>
                        <Button
                            data-testid="delivery-maps-btn"
                            onClick={openMaps}
                            className="rounded-full h-12 bg-blue-600 hover:bg-blue-700 text-white font-bold shadow"
                        >
                            <Navigation className="h-4 w-4 ml-2" />
                            افتح الخريطة
                        </Button>
                    </div>
                </div>

                {/* Items */}
                <div className="bg-white rounded-2xl border border-orange-100 overflow-hidden">
                    <div className="bg-orange-50 px-4 py-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-snacky-orange-dark">
                        <Receipt className="h-3.5 w-3.5" />
                        المنتجات ({order.items.length})
                    </div>
                    <div className="divide-y divide-orange-50">
                        {order.items.map((it, i) => (
                            <div key={i} className="px-4 py-2.5 flex justify-between text-sm">
                                <span>
                                    <span className="font-bold">{it.name}</span>
                                    {it.sauce && (
                                        <span className="text-xs text-snacky-orange font-bold mr-1">({it.sauce})</span>
                                    )}
                                    <span className="text-muted-foreground mr-1">× {it.quantity}</span>
                                </span>
                                <span className="font-bold whitespace-nowrap">
                                    {(it.price * it.quantity).toFixed(0)} درهم
                                </span>
                            </div>
                        ))}
                    </div>
                    {order.notes && (
                        <div className="px-4 py-2 bg-yellow-50 text-xs border-t border-orange-100">
                            <span className="font-bold">📝 ملاحظة:</span> {order.notes}
                        </div>
                    )}
                    <div className="px-4 py-3 bg-gray-50 flex justify-between items-baseline border-t-2 border-dashed border-gray-200">
                        <span className="font-black">المبلغ الواجب تحصيله</span>
                        <span className="font-black text-2xl text-snacky-red">
                            {Number(order.total).toFixed(0)} درهم
                        </span>
                    </div>
                </div>

                {/* Cash collected */}
                <div className="bg-white rounded-2xl border border-orange-100 p-4 space-y-3">
                    <Label className="font-bold text-sm flex items-center gap-1.5">
                        <Banknote className="h-4 w-4 text-snacky-orange" />
                        المبلغ المُحصّل (اختياري)
                    </Label>
                    <Input
                        data-testid="delivery-paid-amount"
                        type="number"
                        min="0"
                        step="0.5"
                        value={paidAmount}
                        onChange={(e) => setPaidAmount(e.target.value)}
                        placeholder={String(Number(order.total).toFixed(0))}
                        dir="ltr"
                        className="rounded-xl h-12 text-base border-2 text-right font-bold"
                    />
                    <p className="text-[11px] text-muted-foreground">
                        خلي الرقم كما هو إذا الزبون أدى نفس المبلغ، أو عدله إذا أدى أكثر/أقل
                    </p>
                </div>

                {/* Actions */}
                {!showFailForm ? (
                    <div className="grid grid-cols-1 gap-2">
                        <Button
                            data-testid="delivery-delivered-btn"
                            onClick={deliver}
                            disabled={busy}
                            className="rounded-full h-14 bg-green-600 hover:bg-green-700 text-white font-black text-base shadow-lg"
                        >
                            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : (
                                <><CheckCircle2 className="h-5 w-5 ml-2" /> تم التسليم</>
                            )}
                        </Button>
                        <Button
                            data-testid="delivery-fail-btn"
                            onClick={() => setShowFailForm(true)}
                            variant="outline"
                            className="rounded-full h-12 border-2 border-snacky-red text-snacky-red hover:bg-red-50 font-bold"
                        >
                            <XCircle className="h-4 w-4 ml-2" />
                            تعذر التسليم
                        </Button>
                    </div>
                ) : (
                    <div className="bg-red-50 border-2 border-red-200 rounded-2xl p-4 space-y-3">
                        <Label className="font-bold text-sm">سبب فشل التسليم</Label>
                        <Textarea
                            data-testid="delivery-fail-reason"
                            value={failReason}
                            onChange={(e) => setFailReason(e.target.value)}
                            placeholder="مثلاً: الزبون ما رد على الهاتف..."
                            className="rounded-xl border-2 min-h-[80px] resize-none bg-white"
                        />
                        <div className="grid grid-cols-2 gap-2">
                            <Button
                                onClick={() => setShowFailForm(false)}
                                variant="outline"
                                className="rounded-full font-bold"
                            >
                                إلغاء
                            </Button>
                            <Button
                                data-testid="delivery-fail-confirm"
                                onClick={fail}
                                disabled={busy}
                                className="rounded-full bg-snacky-red hover:bg-red-700 text-white font-bold"
                            >
                                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "تأكيد"}
                            </Button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
