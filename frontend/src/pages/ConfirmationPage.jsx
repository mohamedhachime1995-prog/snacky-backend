import { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { Button } from "../components/ui/button";
import { CheckCircle2, MapPin, Clock, Receipt, Home, ScrollText, Loader2 } from "lucide-react";
import api from "../lib/api";

export default function ConfirmationPage() {
    const { id } = useParams();
    const location = useLocation();
    const navigate = useNavigate();
    const [order, setOrder] = useState(location.state?.order || null);
    const [loading, setLoading] = useState(!location.state?.order);

    useEffect(() => {
        if (order) return;
        (async () => {
            try {
                const { data } = await api.get("/orders");
                const found = data.find((o) => o.id === id);
                setOrder(found || null);
            } finally {
                setLoading(false);
            }
        })();
    }, [id, order]);

    if (loading) {
        return (
            <div className="min-h-[60vh] flex items-center justify-center">
                <Loader2 className="h-10 w-10 animate-spin text-snacky-orange" />
            </div>
        );
    }

    if (!order) {
        return (
            <div className="container mx-auto px-4 py-16 text-center">
                <p className="text-muted-foreground">لم نتمكن من العثور على الطلب</p>
                <Button onClick={() => navigate("/")} className="mt-4 rounded-full bg-snacky-orange text-white">
                    العودة للرئيسية
                </Button>
            </div>
        );
    }

    return (
        <div className="container mx-auto px-4 md:px-8 py-12 max-w-2xl">
            <div
                data-testid="order-confirmation"
                className="bg-white rounded-3xl p-8 border-2 border-orange-100 snacky-card-shadow snacky-fade-up"
            >
                <div className="flex flex-col items-center text-center mb-8">
                    <div className="relative">
                        <div className="h-24 w-24 rounded-full bg-gradient-to-br from-green-100 to-green-50 flex items-center justify-center">
                            <CheckCircle2 className="h-14 w-14 text-green-600" strokeWidth={2} />
                        </div>
                        <div className="absolute inset-0 rounded-full bg-green-400/20 animate-ping" />
                    </div>
                    <h1 className="text-3xl sm:text-4xl font-black mt-6 mb-2">تم تأكيد طلبك!</h1>
                    <p className="text-muted-foreground">
                        رقم الطلب:{" "}
                        <span data-testid="order-id" className="font-bold text-foreground" dir="ltr">
                            #{order.id.slice(0, 8).toUpperCase()}
                        </span>
                    </p>
                </div>

                <div className="space-y-3 mb-6">
                    <div className="flex items-center gap-3 bg-orange-50 rounded-2xl p-4">
                        <div className="h-10 w-10 rounded-xl bg-white flex items-center justify-center flex-shrink-0">
                            <MapPin className="h-5 w-5 text-snacky-orange" />
                        </div>
                        <div className="flex-1">
                            <div className="text-xs text-muted-foreground">نقطة الاستلام</div>
                            <div className="font-bold">{order.pickup_location}</div>
                        </div>
                    </div>
                    <div className="flex items-center gap-3 bg-orange-50 rounded-2xl p-4">
                        <div className="h-10 w-10 rounded-xl bg-white flex items-center justify-center flex-shrink-0">
                            <Clock className="h-5 w-5 text-snacky-orange" />
                        </div>
                        <div className="flex-1">
                            <div className="text-xs text-muted-foreground">وقت الاستلام</div>
                            <div className="font-bold" dir="ltr">{order.pickup_time}</div>
                        </div>
                    </div>
                </div>

                <div className="border-t border-orange-100 pt-5 mb-6">
                    <h3 className="font-black text-lg mb-3 flex items-center gap-2">
                        <Receipt className="h-5 w-5 text-snacky-orange" />
                        تفاصيل الطلب
                    </h3>
                    <div className="space-y-2">
                        {order.items.map((it, i) => (
                            <div key={i} className="flex justify-between text-sm">
                                <span className="font-medium">
                                    {it.name}
                                    {it.sauce && (
                                        <span className="text-xs text-snacky-orange font-bold mr-1">
                                            ({it.sauce})
                                        </span>
                                    )}{" "}
                                    <span className="text-muted-foreground">× {it.quantity}</span>
                                </span>
                                <span className="font-bold">{(it.price * it.quantity).toFixed(0)} درهم</span>
                            </div>
                        ))}
                    </div>
                    <div className="flex justify-between items-baseline border-t border-orange-100 pt-4 mt-4">
                        <span className="font-black text-lg">المجموع</span>
                        <div className="font-black text-2xl text-snacky-red">
                            {order.total.toFixed(0)} <span className="text-base">درهم</span>
                        </div>
                    </div>
                </div>

                <div className="bg-yellow-50 border border-yellow-200 rounded-2xl p-4 mb-6 text-sm">
                    <p className="font-bold text-yellow-900 mb-1">💡 ملاحظة</p>
                    <p className="text-yellow-800 leading-relaxed">
                        غادي يتصاوب طلبك حالاً. تأكد من التواجد فنقطة الاستلام في الوقت اللي ختاريت.
                    </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                    <Button
                        data-testid="back-home-btn"
                        onClick={() => navigate("/")}
                        variant="outline"
                        className="flex-1 rounded-full h-12 font-bold border-2 border-snacky-orange/40 text-snacky-orange hover:bg-orange-50"
                    >
                        <Home className="h-4 w-4 ml-1" />
                        الرئيسية
                    </Button>
                    <Button
                        data-testid="view-orders-btn"
                        onClick={() => navigate("/orders")}
                        className="flex-1 rounded-full h-12 font-bold bg-snacky-orange hover:bg-snacky-orange-dark text-white"
                    >
                        <ScrollText className="h-4 w-4 ml-1" />
                        طلباتي
                    </Button>
                </div>
            </div>
        </div>
    );
}
